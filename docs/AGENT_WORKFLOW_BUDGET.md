# Agent Workflow Budget Enforcement

## Aggregate admission and fail-closed behaviour

`AgentWorkflowBudget` is a process-local admission ledger for one workflow. It accounts for token estimates, tool-call ceilings and estimated USD cost across sequential and concurrent stages.

- Reservations are admitted only when committed usage plus all outstanding reservations fit every configured aggregate limit.
- Settlements use the usage supplied by the caller. Estimates are not relabelled as provider-reported consumption.
- Budgeted ensemble stages currently make at most one provider attempt. Intermediate fallback failures do not expose trustworthy partial usage in the current adapters, so silently retrying would make the stage's eventual successful settlement undercount possible billable work. Failed stages are conservatively charged at the full reservation. Direct, non-budgeted calls retain the normal bounded provider fallback chain.
- When a provider stage fails before trustworthy usage is available, the ensemble conservatively settles the full reservation instead of releasing it. This may overstate actual consumption, but prevents failed/partially billed requests from reopening budget headroom. If accounting itself cannot be completed safely, the reservation remains active and blocks further admission.
- If a stage exceeds its reservation, or its settlement plus other active reservations breaches any aggregate limit, the workflow latches a breach.
- Once latched, the workflow rejects every new reservation, even if later settlements or releases would make the arithmetic appear to fit again. A breached workflow must be stopped and reviewed rather than silently resumed.
- Existing reservations may still be settled or released for accurate reconciliation.
- Snapshots expose `breachDetected`; `exhausted` is also true after a breach.

This is an application-level fail-closed control, not a provider-enforced spend cap. It is process-local and does not coordinate separate server instances or survive restarts. Provider-reported usage and confirmed billing may be unavailable; do not substitute estimates for either.

## Validation

The unit tests cover concurrent over-reservation, a breach latch that remains active after the other concurrent stage settles, overflow protection, reservation limits, strict usage validation and release behaviour.


## Autonomous cycle checkpoint journal

The autonomous 13-role cycle records a bounded lifecycle journal in the existing mission state file. Each record stores a cycle ID, timestamps, completed stage names, the currently active stage and a terminal status. It does not store prompts, model outputs, tool arguments, credentials or provider responses.

- The server writes a checkpoint before a stage starts and after it completes.
- In local mode, on process restart any checkpoint still marked `running` is converted to `interrupted`. In shared Cloudflare mode, startup refuses an existing `running` record because the journal alone cannot distinguish a crashed owner from another live server instance.
- Interrupted stages are never automatically replayed. Operators must inspect the cycle record and Director log before manually starting another cycle, avoiding accidental duplicate provider calls or side effects.
- `GET /api/agent-cycles` returns the bounded latest 20 records with `Cache-Control: no-store`. It explicitly reports that automatic replay is disabled.
- Persisted records are schema-checked and malformed entries are discarded. Error text is sanitized and bounded.

**Important storage limitation:** this journal uses the same local JSON state file as the existing mission state. Writes are best-effort and may be unavailable or ephemeral on serverless hosting such as Vercel. It is not yet a durable cross-instance journal, transactional database, distributed lock or crash-proof source of truth. A dedicated approved database or durable Cloudflare storage backend is still required before claiming reliable restart recovery across deployments or instances.

Unit tests cover ordered stage transitions, mismatched completions, restart interruption, no automatic replay and bounded/sanitized persisted history.


## Autonomous cycle journal transition integrity

The journal enforces a strict single-active-stage state machine:

- A cycle ID cannot be reused to overwrite an existing retained cycle.
- A second stage cannot start while another stage is active, and a completed stage cannot run again in the same cycle.
- Stage completion must match the active stage; a cycle cannot finish while a stage remains active.
- Timestamps must be valid UTC ISO values and cannot move backwards relative to the preceding checkpoint.
- Persisted checkpoints with duplicate completed stages, impossible active/terminal combinations, malformed stage names or inconsistent timestamps are discarded during recovery. Duplicate cycle IDs in persisted input are de-duplicated.

These checks prevent accidental journal state regression and misleading lifecycle records. They do not provide cross-instance locking or durable storage; those remain separate release requirements.

Regression tests cover overlapping and repeated stages, duplicate cycle IDs, finishing with an active stage, timestamp regression, invalid recovery timestamps and impossible persisted records.


## Versioned journal storage contract

`server/agentCycleJournalStore.ts` defines the persistence boundary for moving the journal to a shared durable backend:

- `read()` returns a journal snapshot and monotonically increasing revision.
- `compareAndSwap(expectedRevision, nextJournal)` must commit atomically only when the stored revision still matches. A stale writer receives the latest snapshot and must not overwrite another instance's update.
- Snapshots are copied defensively; duplicate cycle IDs and invalid revisions are rejected; the in-memory reference adapter caps records at the journal retention limit.
- `InMemoryAgentCycleJournalStore` is a test/development reference adapter only. It is not durable, shared between processes or wired as a production store.

A production Cloudflare Durable Object or database adapter must implement the same atomic compare-and-swap contract, authenticate server-side access, apply schema validation, and prove concurrent-writer and restart tests before the server switches away from its current local JSON file. This interface alone does not improve deployment durability and must not be described as persistent storage.

Tests cover revision increments, stale-writer rejection, defensive snapshots, duplicate IDs and invalid revisions.


## Cloudflare Durable Object journal adapter

`server/cloudflareDurableObjectAgentCycleJournalStore.ts` implements the journal store port against one Cloudflare Durable Object storage instance. It reads the revision and journal inside a storage transaction and commits the next journal plus revision together using the transaction object. A stale revision returns the current snapshot without writing. Persisted records are validated strictly; corrupt state, partial key pairs, duplicate IDs and revision exhaustion fail closed rather than being silently reset.

The adapter is tested with a serialized fake storage implementation for restart across adapter instances, competing compare-and-swap writers and corruption rejection. These are contract tests, not a live Cloudflare integration test.

**Not activated:** this repository still has no Aether Warp Durable Object class, Wrangler binding/migration, authenticated Worker endpoint or Vercel-to-Worker service credential. The adapter is not wired into the Express runtime. Before activation, create a dedicated SQLite-backed Durable Object namespace in the correct Cloudflare account, add a migration, deploy a Worker with a fixed singleton object identity, expose only authenticated server-to-server operations, and run a staging integration test. Cloudflare documents that Durable Object storage provides strongly consistent transactional storage and that transaction operations must be performed through the transaction object ([storage API](https://developers.cloudflare.com/durable-objects/api/storage-api/)). Billing/usage and deployment approval must be checked before provisioning.


## Worker-to-server end-to-end contract test

`tests/cloudflareAgentJournalEndToEnd.test.ts` connects the actual authenticated Worker handler, Durable Object class, and server-side journal client through an in-process Fetch bridge. It exercises initial read, successful atomic write, stale-writer HTTP 409 handling, and a subsequent read from the persisted Durable Object storage. This closes the gap between isolated Worker and client mocks.

The test remains an in-process contract test. It does not replace a deployed Cloudflare staging test, Vercel runtime integration, multi-instance restart verification, or operational monitoring. The application still uses local JSON persistence until those gates and explicit deployment approval are satisfied.


## Conflict-safe journal coordinator

`server/agentCycleJournalCoordinator.ts` adds the application-facing orchestration layer over the atomic journal-store interface. It supports one-time bootstrap from local history into an empty remote journal, treats an existing remote history as authoritative when the local copy is empty, refuses to overwrite divergent non-empty histories, and performs bounded compare-and-swap retries for updates. Invalid transformed journals and repeated conflicts fail closed. A configured remote-store error is propagated; it never silently falls back to local JSON.

Tests cover bootstrap, remote authority, divergent-history protection, committed update revisions, validation and unavailable-store behavior. The coordinator is now wired into the Express runtime through `AgentCycleJournalRuntime`. Startup validates the selected backend and awaits journal initialization/recovery before opening the HTTP listener. In Cloudflare mode, the authenticated Worker client and CAS coordinator become the sole journal authority; every cycle start, stage-start, stage-completion and terminal transition awaits a remote commit. A failed pre-stage checkpoint prevents the next provider call. Local mission-state writes deliberately store an empty journal in Cloudflare mode to avoid maintaining a second stale authority. The backend remains `local` by default; Cloudflare activation requires explicit `AGENT_JOURNAL_BACKEND=cloudflare`, a bare HTTPS `AGENT_JOURNAL_WORKER_URL`, and a 32+ character server-only `AGENT_JOURNAL_AUTH_TOKEN`.

The runtime blocks startup when the shared remote journal contains a `running` entry: without a durable ownership lease/heartbeat it cannot safely tell a crashed process from another live instance. It never marks another instance's work interrupted or automatically replays it. Atomic compare-and-swap cycle admission also rejects a second active cycle across concurrent server instances. An operator recovery/lease workflow remains a release requirement for unattended multi-instance operation. Runtime tests cover local write rollback, remote CAS commits, ambiguous-active-cycle startup blocking, unavailable-store startup failure, and remote write failure without snapshot advancement.

 The journal and the rest of mission state are still separate stores: terminal remote journal commits are followed by a best-effort local mission-state flush, not a cross-store atomic transaction. Progress/dossier durability therefore still needs a single transactional persistence boundary before claiming full mission-state crash consistency.

**Still required before production activation:** deploy the Worker and Durable Object namespace in the correct Cloudflare account, set secrets through the hosting platform (never source control), run a live staging restart/concurrency test, and verify request authentication, latency, availability and operational alerts. The repository change does not deploy Cloudflare resources or switch the production environment; local mode remains the safe default.


## Local mission-state file integrity

`server/atomicJsonFile.ts` writes the complete JSON document to a unique temporary file in the target directory, opens it with owner-only permissions (`0600`), flushes the file, atomically renames it over the prior state, and attempts to flush the parent directory where supported. Failed serialization or pre-rename writes leave the previous file intact and clean up the temporary file. `persistState()` now reports write failures instead of silently swallowing them.

Startup parses persisted state through `parsePersistedJson()` and fails closed on malformed JSON or a non-object root. It no longer silently starts from defaults when an existing state file is corrupt or a migration throws, avoiding accidental overwrite of recoverable mission history. Restore should be performed from a separately verified backup; the application does not automatically repair or replace corrupt state.

Regression tests cover complete replacement, preservation after serialization failure, invalid paths/values, malformed JSON, and owner-only file permissions. These local filesystem guarantees do not make the journal shared across serverless instances or replace the planned Cloudflare Durable Object backend. A persistence error is logged, but current callers are not yet uniformly gated on a confirmed write; that remains a critical integration requirement before relying on autonomous cycles in production.


## Fail-closed autonomous-cycle checkpoints

`server/agentCycleCheckpoint.ts` wraps required journal writes and converts filesystem failures into an explicit cycle-halting error. The autonomous cycle now requires a successful durable write when it creates the cycle record, marks each stage active before invoking its provider, marks each stage complete before advancing, and records the terminal completed status. If a required write fails, execution exits through the cycle error path rather than starting the next provider stage. The failure-stage journal update is also attempted strictly; if that write fails, the prior on-disk running checkpoint is left for startup recovery to mark interrupted.

The ordinary `persistState()` path remains best-effort for non-critical UI/telemetry mutations and logs failures. This change specifically closes the unsafe autonomous execution gap; it does not make the local JSON file multi-instance durable. The Cloudflare coordinator is still not wired into runtime, and production deployment/staging verification remain outstanding.

Tests verify that successful checkpoint callbacks allow progression and failed writes raise a clear error with the original storage failure retained as the cause.


Cycle completion is committed as one final local-state snapshot: the completed journal status, cycle counter, approved progress/milestones and telemetry are written together. This avoids recording a completed cycle in one write while leaving its associated progress counters for a later best-effort save. If the final atomic write fails, the on-disk journal remains at its prior running checkpoint and startup recovery will classify it as interrupted; the process does not claim a durable completion.


## Strict journal recovery validation

Startup recovery now distinguishes a legacy state file with no `agentCycleJournal` field (migrated as an empty journal) from a present but malformed journal. A present journal must be an array of no more than 20 valid checkpoints with unique cycle IDs. Invalid records, impossible stage states, duplicate IDs, and oversized histories now stop startup with an explicit error instead of being filtered out. This prevents a damaged checkpoint from being silently discarded and then overwritten by a fresh cycle. Regression tests cover the legacy-missing-field migration and malformed/duplicate-history refusal.


Terminal checkpoint rollback: when the final completed-cycle snapshot cannot be persisted, the application restores the prior in-memory running journal before entering the failure handler. This prevents a later best-effort state write (for example, one triggered by logging) from accidentally publishing a completion that did not pass its required checkpoint. The cycle remains failed/interrupted unless a subsequent explicit checkpoint succeeds. Regression tests cover both rollback on failure and retaining completion after a successful write.


## Explicit journal backend configuration

`server/agentCycleJournalRuntimeConfig.ts` validates the intended backend selection before the runtime migration:

- `AGENT_JOURNAL_BACKEND` accepts only `local` or `cloudflare`; it defaults to `local`.
- Cloudflare mode requires a bare HTTPS Worker origin and a server-only authentication token of at least 32 characters.
- Invalid or incomplete Cloudflare configuration throws instead of silently downgrading to local storage.
- The resolver is covered by tests for defaults, accepted configuration, unknown backends, insecure/non-origin URLs and invalid tokens.

**Not yet activated:** this is a configuration contract only. `server.ts` still uses the local JSON journal; selecting Cloudflare does not yet switch runtime persistence. The next integration step must wire this validated selection into awaited startup and every cycle checkpoint, then add runtime-level tests before deployment.
