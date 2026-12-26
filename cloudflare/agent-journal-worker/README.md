# Aether Warp Agent Journal Worker

This is a separately deployable Cloudflare Worker control-plane adapter. It is not imported into the Vercel/Express runtime.

## Contract

- `GET /v1/agent-cycle-journal`: authenticated read of the versioned snapshot.
- `POST /v1/agent-cycle-journal`: authenticated, lease-fenced compare-and-swap write with JSON `{ "expectedRevision": 0, "journal": [], "ownerId": "backend-instance-id", "fencingToken": 1 }`. The Durable Object validates lease owner, fencing token and expiry inside the same transaction as the revision check and journal write; unfenced and stale-owner writes are rejected.
- A stale revision returns HTTP 409 and the current snapshot.
- `GET /v1/agent-cycle-journal/lease`: authenticated read of the current unexpired lease.
- `POST /v1/agent-cycle-journal/recover`: explicit, authenticated operator recovery. Requires the current lease owner and fencing token plus `confirm: "RECOVER_ABANDONED_CYCLES"`; atomically marks all `running` checkpoints as `interrupted`, preserves completed stages, records recovery time and advances the journal revision. It never replays provider calls.
- `POST /v1/agent-cycle-journal/lease`: authenticated lease action using `{ "action": "acquire", "ownerId": "backend-instance-id", "ttlMs": 30000 }`, `{ "action": "heartbeat", "ownerId": "...", "fencingToken": 1, "ttlMs": 30000 }`, or `{ "action": "release", "ownerId": "...", "fencingToken": 1 }`.
- Lease TTL is bounded to 5–300 seconds. A competing owner receives HTTP 409. Expired leases can be acquired by a new owner with a strictly increasing fencing token; stale heartbeat/release calls are rejected.
- The Worker routes every request to one fixed Durable Object identity; its SQLite-backed storage transaction commits journal and revision together.
- Authentication uses a server-side `JOURNAL_AUTH_TOKEN` secret (minimum 32 characters). Never expose it to browser code.
- Request size is capped at 64 KiB. No wildcard CORS, no browser-origin access, no prompt or provider payload storage.

## Vercel-side client

`server/cloudflareWorkerAgentCycleJournalStore.ts` is a server-only client implementing the versioned journal store contract. It:
- exposes an explicit `recoverAbandonedCycles()` operation that requires the active lease and exact confirmation token; it is never invoked automatically during startup;
- accepts only a bare HTTPS Worker origin and a 32-character minimum secret;
- sends the bearer token only from server-side code;
- disables caching, rejects redirects, applies a bounded request timeout and response-size limit;
- validates every returned checkpoint and compare-and-swap receipt;
- maps HTTP 409 to a normal stale-write result; and
- fails closed on network, authentication, schema or service errors. It never silently falls back to local JSON.

The lease is now enforced by the journal CAS endpoint. The Node runtime acquires a unique process lease before remote bootstrap, heartbeats every 10 seconds with a 30-second TTL, disables further updates after heartbeat loss, and releases on graceful shutdown or failed startup validation. The Cloudflare backend remains opt-in (`AGENT_JOURNAL_BACKEND=local` by default). Do not enable it until a staging Worker and server-side secret have been configured and restart/takeover/recovery tests have passed. Do not put the token in `VITE_*` variables.

## Deploy gate

1. Verify the intended Cloudflare account and Worker permissions.
2. Install Wrangler in a controlled deployment environment.
3. Configure a high-entropy `JOURNAL_AUTH_TOKEN` secret using the secret manager; never commit it.
4. Review the SQLite Durable Object migration and deploy to a non-production environment first.
5. Test auth rejection, CAS conflicts, persistence after object restart, backup/recovery and request limits.
6. Configure the matching Vercel server-side secrets only after staging is approved.
7. Obtain explicit approval before production deployment or provisioning.

No Worker or namespace is deployed by this repository change. No secrets, provider calls, paid resources or production settings are changed.
