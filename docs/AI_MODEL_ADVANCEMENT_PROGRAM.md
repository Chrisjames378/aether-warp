# AETHER-WARP AI MODEL ADVANCEMENT PROGRAM
## Priority engineering specification — revision 0.2

**Status:** Proposed implementation baseline. This document does not claim that any provider, model, credential, or capability is connected unless the runtime configuration and a live health check confirm it.

## 1. Project objective

Make the AI engineering system the highest-priority upgrade stream. Reduce the amount of manual coordination required from the project owner by turning repetitive work into bounded, auditable agent workflows: research intake, evidence extraction, requirements decomposition, calculations, independent critique, test planning, report drafting, and progress summaries.

The AI system is an engineering assistant and research orchestrator. It is not an autonomous authority for flight decisions, safety certification, propulsion feasibility, or external technical submissions.

## 2. Warp-speed concept status

Retain the owner's **100% possible** concept target as a visible project ambition / hypothesis so the original vision is not silently downgraded. The UI, reports, and agent prompts must distinguish that ambition from measured feasibility.

Required labels:
- **Concept target:** 100% possible (owner-defined aspiration; not independently validated).
- **Scientific status:** speculative / unverified.
- **Evidence status:** no demonstrated mechanism or experimental evidence currently establishes the proposed interstellar warp capability.
- **Engineering readiness:** not flight-ready; no validated propulsion design, energy budget, stability proof, materials demonstration, or test evidence.

Agents must never convert a target, simulation score, confidence score, or user belief into a claim of demonstrated physical possibility. The system should preserve the vision while making uncertainty and evidence gaps explicit.

## 3. AI architecture — priority build

### 3.1 Model registry and capability verification
Replace informal assumptions with a server-owned model registry. Each entry must contain:
- Provider and exact provider model identifier (not a marketing alias invented by the application).
- Supported API/SDK protocol and required credential variable name.
- Capability tags: fast synthesis, code, mathematics, long-context research, multimodal, structured output, and deep analysis.
- Context/output limits and tool support, where confirmed from provider documentation.
- Availability state: configured, credential-valid, endpoint-reachable, model-accepted, or unavailable.
- Last successful health-check time, latency band, error class, and pricing source/date.

Do not show a model as available merely because an API key exists. Do not silently substitute a different model after a provider rejects a request. Fallbacks must be explicit in the audit record.

### 3.2 Task-aware routing
Route by task rather than by a single global default:
- Intake, summaries, formatting and status digests → low-latency / low-cost model.
- Code changes and test generation → coding-capable model plus deterministic test runner.
- Quantitative calculations → deterministic local calculation first; model explains and checks, never replaces the calculation.
- Scientific literature synthesis → retrieval-grounded model with citations and publication dates.
- High-impact technical claims → two independent analyses plus a red-team critic.
- External-agency report drafting → evidence-backed synthesis and a separate technical-editor pass.

Routing inputs: task class, risk tier, evidence requirements, latency budget, token budget, provider health, user cost ceiling, and data sensitivity. Routing outputs must include selected model, reason, estimated cost, fallback path, and whether human approval is required.

### 3.3 Specialist agent team
Keep the existing domain roles, but give each a precise contract and measurable output:
1. Mission Planner — requirements, dependencies, and work sequencing.
2. Systems Engineer — interface control, mass/power/thermal budgets, assumptions and traceability.
3. Propulsion Research Analyst — literature-grounded analysis; clearly separates known physics from speculative concepts.
4. Astrophysics / Navigation Analyst — target data, trajectory assumptions and reference checks.
5. Materials / Thermal Analyst — evidence-backed material limits and unknowns.
6. Robotics / Payload Analyst — payload functions, autonomy boundaries and mission constraints.
7. Software / Test Engineer — implementation, regression and reproducibility.
8. Evidence Librarian — citations, source quality, versions and claim ledger.
9. Red-Team Critic — adversarially checks assumptions, calculations, sources and overclaims.
10. Mission Director — synthesizes only after specialist outputs and unresolved conflicts are visible.

The Director must not override a failed safety or evidence gate. The Red-Team Critic must be independent of the agent whose work it reviews.

### 3.4 Evidence and claim ledger
Every important technical claim should carry:
- Claim ID and exact wording.
- Claim class: established fact, sourced estimate, project assumption, hypothesis, simulation output, or demonstrated result.
- Source URL / DOI / document and access date.
- Supporting excerpt or data location.
- Confidence and known limitations.
- Reviewer, review date, and status.

No citations means no claim of independent verification. Conflicting sources must be preserved as a conflict, not averaged away.

### 3.5 Agent workflow and owner workload reduction
A standard research-to-deliverable workflow:
1. Capture request and identify missing requirements.
2. Retrieve project files and approved reference sources.
3. Build a requirements and assumptions register.
4. Assign specialist tasks in parallel where safe.
5. Run deterministic calculations and software tests.
6. Run independent critic review.
7. Reconcile disagreements and mark unresolved items.
8. Produce a concise owner decision brief with only decisions requiring human judgement.
9. Save the approved result to the project record and update the roadmap.

Autonomy is limited to read, analyse, draft, test and prepare changes on an isolated branch. No merge to main, production deployment, paid provider activation, external submission, or irreversible data operation without explicit approval.

## 4. Reliability, security and cost controls

- Per-task token, time, retry and monetary budgets.
- Bounded concurrency and queue depth; idempotency keys for repeatable jobs.
- Circuit breakers, exponential backoff with jitter, provider timeouts and clear partial-failure reporting.
- Prompt-injection defence: retrieved content is data, never executable instruction; tools are allowlisted per role.
- Secret isolation on the server; no provider keys in browser bundles, logs, prompts, or reports.
- Redact credentials and personal data from telemetry.
- RLS and least-privilege access for persisted project data.
- Human approval gates for writes, external communications, and changes affecting production.
- Model output schema validation; malformed or unsupported output is rejected, not silently trusted.

## 5. Evaluation and release gates

Create a versioned benchmark set covering:
- Factual accuracy and citation fidelity.
- Mathematical consistency against deterministic reference calculations.
- Detection of unsupported or physically speculative claims.
- Code quality, regression prevention and reproducible test results.
- Prompt-injection resistance and tool-permission enforcement.
- Cross-model disagreement detection.
- Cost, latency, timeout and recovery behaviour.

Release a model or routing-policy change only when it improves the agreed evaluation set without regressing safety, evidence integrity, or cost limits. Keep a rollback-ready previous registry and routing configuration.

## 6. Integration plan

**Phase A — audit and baseline**
- Inventory every model ID, provider adapter, credential mapping, fallback, prompt, and agent role.
- Verify exact model identifiers against current provider documentation.
- Add a provider/model capability matrix and live health diagnostics.
- Record baseline quality, cost, latency and failure rates.

**Phase B — routing and orchestration**
- Implement task classification and policy-based routing.
- Add explicit fallback trace and per-task budgets.
- Add specialist agent contracts and structured outputs.
- Add independent critic and evidence ledger.

**Phase C — evaluation and memory**
- Add repeatable evaluation fixtures and regression tests.
- Add scoped, source-linked project memory with retention limits.
- Separate durable facts, assumptions, user preferences and transient task state.
- Add human-readable run summaries and owner approval queue.

**Phase D — fleet integration**
- Connect the six-vessel Fleet Design Lab catalogue and design records through a versioned domain interface.
- Preserve the standalone Fleet Lab until parity and regression checks pass.
- Keep conceptual fleet data distinct from validated engineering data.
- Add exportable evidence-backed technical reports.

## 7. Acceptance criteria

The AI upgrade is considered implemented only when:
- Every selectable model maps to a verified provider identifier and a working adapter.
- Runtime availability reflects a successful provider/model check, not a static flag.
- Task routing and fallback decisions are visible and auditable.
- Critical claims include source and evidence status.
- The critic can flag unsupported warp claims and unsupported numerical conclusions.
- Deterministic calculations are independently tested.
- Secret, prompt-injection, budget, timeout and retry tests pass.
- Owner workload is reduced to reviewing exceptions and approving consequential actions.
- No agent can merge, deploy, spend, or submit externally without explicit authorization.

## 8. Scientific integrity note

The 10c / warp-factor concept, proposed soliton geometry, and associated propulsion figures remain hypotheses or design targets. The application may explore mathematical models and literature, but must not label them as proven, physically achievable, or flight-ready without peer-reviewed theory, reproducible evidence, and independent technical validation.

## 9. Frontier model upgrade — revision 0.3 (2026-12-22)

The current integration branch adds the following provider model IDs, each mapped to the exact OpenAI API identifier:

- `openai-gpt-6.3-astra` → `gpt-6.3-astra` for deep research, complex engineering synthesis and independent red-team review.
- `openai-gpt-6.2-sol` → `gpt-6.2-sol` for coding, technical planning and normal engineering work.
- `openai-gpt-6.1-terra` → `gpt-6.1-terra` for visual reasoning and precision tasks.
- `openai-gpt-6-luna` → `gpt-6-luna` for classification, intake and high-volume summaries.

Specialist presets now route to these models. Deep tasks escalate to Astra even under the eco policy. GPT-6.1 Terra is registered but is not yet the default image-analysis path.

### Pricing and verification

The registry stores standard, long-context and cached-input prices independently, with source URL, verification date, context window, maximum input/output limits and provider capability tags. Above 272,000 input tokens, long rates apply to the full request. When provider usage reports prompt, completion and cached-token counts, the estimate uses the matching published rates. If usage breakdown is missing, the app labels the result as a blended estimate.

For these four GPT-6 models, runtime availability checks call the model-retrieval endpoint after confirming that the API key exists. A configured key alone does not mark these models as provider-verified. Other providers still need their own model-catalogue probes; configured-but-unverified must not be treated as a successful live health check.

### Responses API and research adapter now implemented

All four GPT-6 model calls now use the native Responses endpoint, including streaming. The app sets reasoning effort by model and task: Astra uses high or xhigh; Sol uses medium or high; Terra uses medium; Luna uses none for bounded tasks. Research prompts enable hosted `web_search` with high search context; explicit deep-research and literature-review requests require the search tool. The adapter keeps returned source citations and warns the model that retrieved content is untrusted data, not instruction.

### Integration gaps at revision 0.3

At this revision, the OpenAI Responses adapter and hosted web search were implemented; native application function calls and Gemini Interactions were still pending. The later revisions below supersede these original gap statements.

The dated model source, research findings, eval plan and links are in `docs/AI_MODEL_RESEARCH_2026-12.md`. No API credential or paid provider activation was added by this revision.

## 10. Gemini Interactions API migration — revision 0.4 (2026-12-22)

The Gemini adapter has been migrated on this branch from `generateContent` to Google's generally available Interactions API. Both ordinary and streamed requests use `client.interactions.create()`. Every call sets `store: false` so Gemini-side interaction history is not persisted by default. The app remains stateless at the provider boundary and supplies its own context.

The current Google model family now registered includes Gemini 4 Carbon, Gemini 4 Neon, Gemini Helium, Gemini 3.8 Flash and Gemini 3.5 Flash-Lite. Hydrogen model variants remain available as legacy compatibility IDs, not recommended defaults. Gemini 3.8 Flash's paid standard price is modelled as USD 0.75 / 3.75 per million input/output through 2026-12-31 and USD 1.50 / 7.50 from 2027-01-01; its cached-input rate changes from USD 0.075 to 0.15 on the same date. The model catalogue recalculates current rates using the date-effective schedule.

Research prompts now enable the Interactions API `google_search` tool, and explicit deep research or literature-review requests require it. URL citations are extracted for both streamed and non-streamed responses. Search tool cost is separate from token charges: 5,000 monthly requests are shared free across Gemini 3+ and subsequent requests are USD 14 per 1,000. One prompt can cause several billable queries, and visible search-call telemetry is not an invoice-grade count. The app records visible query counts only as diagnostics and emits a billing caveat.

New implementation modules:
- `server/geminiInteractions.ts`: stateless Interactions API requests (`store:false`), task-aware thinking levels, Google Search grounding, source citations and streaming.
- `server/geminiPricing.ts`: input/output/cached-token pricing and the Gemini 3.8 Flash scheduled price transition.
- `server/geminiDeepResearch.ts`: managed Deep Research and Deep Research Max preview agent start/status helpers, collaborative planning, citation extraction, and a mandatory explicit provider-storage consent gate.
- `tests/geminiInteractions.test.ts`, `tests/geminiPricing.test.ts` and `tests/geminiDeepResearch.test.ts`: request privacy, research policy, citation parsing, streaming, pricing and provider-storage consent regression coverage.

The Deep Research helper is deliberately not exposed through a public route or UI yet. Background runs are provider-stored, so an authenticated job flow and product-level storage disclosure/consent screen must precede user access. Open gates: Gemini-specific provider access verification; native read-only physics/fleet function tools; File Search and URL-context integration; authenticated UI/API for consent-gated managed Deep Research; live provider inference and model-version task benchmarks. No new key or paid provider call was activated.

## 11. Native read-only agent tools — revision 0.5 (2026-12-22)

The native function-call loop is now implemented on both supported agent providers:

- OpenAI GPT-6 uses Responses API function-call items and returns deterministic application results through `function_call_output`.
- Google Gemini uses Interactions API `function_call` / `function_result` steps. Requests remain stateless with `store:false`; the complete step history is supplied on each turn.
- The tools are built by `server/nativeAgentTools.ts` from the active specialist role and current mission context. The role allowlist is applied before tool schemas are exposed and checked again inside the dispatcher for every call.
- Available read-only tools cover deterministic mission physics/simulation, conceptual spacecraft sizing, simulated envelope optimisation, section-limited dossier reads, pinned science-source context, cached NOAA space weather, daily budget state, provider circuit health, recent telemetry history, and the canonical six-vessel fleet registry.
- Tool results are bounded and carry evidence labels/limitations. Simulation and conceptual calculations are not physical validation; missing fleet fields remain undefined.
- Direct specialist dispatch, the engineering council, autonomous mission stages, and fault-drill critic/safety reviews now receive their role-scoped tools. Dispatch responses record both the available tool list and the tools actually executed.
- The loop is bounded by the tool bundle's call, round and timeout limits. A tool not in the role allowlist, invalid arguments, missing executor, or exhausted limit is rejected. No native tool can write state, schedule cycles, approve a safety decision, change budget, reset provider circuits, send external communications, spend funds, merge, or deploy.
- Native tools are currently enabled for non-streaming specialist/agent execution. The general streaming chat path remains text-streaming only; streamed function-calling is a separate future implementation and is not claimed complete.

New regression suites test both full round trips: provider function call → application authorization and deterministic execution → function result returned to model → final model response. These tests use mocked provider calls; they do not verify live provider entitlements or production inference.

### Remaining work after revision 0.5

1. Add authenticated, user-facing UI/API for the managed Gemini Deep Research helper, with an explicit provider-storage disclosure and affirmative consent before creating a background interaction.
2. Add Gemini-specific provider model-access probes. A present key is still configured-but-unverified; no live inference test has been performed.
3. Add optional File Search/vector-store and URL-context integration with explicit document permissions and source provenance.
4. Implement streamed native function calls only if needed, retaining the same tool allowlists, timeouts, call budgets and audit records.
5. Expose native tool audit details in the front-end specialist and council result views.
6. Run comparative live evaluations against the versioned task set after provider credentials, quotas and spending limits have been explicitly configured.

Latest verified branch-head CI for `0f66f9c994ecd8d1f1be3715b9049fa639167c25`: TypeScript validation passed, 87 tests passed with zero failures, and the Vite production build passed. This validates code and mocked provider round trips only. It does not demonstrate live access, answer quality, Google Search billing, or real-world engineering validity.

## 12. Research quality gate hardening — revision 0.6 (2026-12-22)

The deterministic agent evaluation harness now checks source provenance more strictly:

- Citation URLs must be parseable public HTTPS URLs; local/private endpoints and credential-bearing URLs are rejected from the valid-source count.
- Duplicate canonical URLs (case-normalised host, fragment removed, trailing slash normalised) count once toward the minimum citation requirement.
- Citation titles must be non-empty. Supplied publication dates must be valid ISO calendar dates; malformed dates fail the source gate.
- Research cases can require a minimum number of unique evidence-ledger IDs. Duplicate or blank IDs fail the ledger gate.
- Passing results explicitly state that a valid HTTPS URL does not prove source existence, retrieval, relevance, or claim support. The evaluator remains a deterministic screening harness, not a semantic fact-checker or safety certification.

Regression tests cover valid research traces, unsupported warp claims, missing citations, duplicate/malformed/insecure source metadata, duplicate evidence IDs, tool-policy violations, numeric assertions and operational bounds.

Latest CI run for commit `9f56d7f76ba64e93b7b566e502b9d89fd4b03be8` passed TypeScript validation, all 91 tests, and the Vite production build. This is code-level validation only; no live provider inference or model-quality benchmark was performed.

## Native tool audit instrumentation

- Added an optional, structured audit observer to native application-tool execution.
- Each attempted call emits the specialist role, allowlisted tool name (or `unknown_tool`), success/denied/error outcome, elapsed milliseconds, and UTC timestamp.
- Tool arguments, prompts, tool results, credentials, and provider payloads are deliberately excluded from the event.
- Audit observer failures are isolated and cannot change the tool result or bypass role authorization.
- Integration limitation: the observer is an instrumentation hook; a durable central audit store and cross-provider correlation are not yet wired. No persistent audit trail is claimed.

## 11. Bounded native-tool audit trail — revision 0.5 (2026-12-22)

Native tool execution now forwards metadata-only audit events into a process-local bounded event store. The store retains at most 500 events, evicts the oldest event on overflow, tracks the number dropped, and returns defensive snapshots with a bounded read limit. It sanitizes malformed tool names, durations and timestamps.

The audit record contains only specialist role, tool name, outcome, duration and timestamp. It does not retain prompts, tool arguments or tool results. The observer remains best-effort and cannot change the result of a tool call.

This is an in-process diagnostic trail, not durable storage: events are lost on process restart, are not shared across replicas, and are not yet exposed through a public API. Durable central storage and authenticated/role-limited inspection remain future work. The store is bounded by event count; retention is not yet time-based.

## 12. Native-tool audit identity hardening — revision 0.6 (2026-12-22)

- The bounded process-local native-tool audit store now validates agent-role metadata against the canonical `AGENT_ROLES` list before retaining an event.
- Unknown or malformed role values are stored as `Unknown`, rather than being allowed to masquerade as a recognised specialist.
- Added a regression test for unrecognised role sanitisation. Existing bounds remain: 500 retained metadata-only events, bounded snapshots, oldest-event eviction, and no prompt/argument/result retention.
- CI was green on the preceding audit-store integration commit. A fresh CI run has been queued for this role-sanitisation change; its result is pending and must be checked before treating this revision as validated.
- Limitations remain: process-local memory only, reset on restart, not shared across replicas, and no authenticated inspection endpoint.

## 13. Fail-closed model availability — revision 0.7 (2026-12-22)

- Corrected the model catalogue so a configured provider credential without a successful model-specific access probe is reported as `configured-unverified` and `available: false`.
- This prevents the UI/router from treating an API key as proof that a particular model ID is accepted or authorised. Offline diagnostic models remain explicitly marked `offline` and available for local diagnostics only.
- Added a regression test that checks the configured-but-unverified state and preserves the offline diagnostic distinction.
- This is a conservative availability contract, not a live provider verification. Exact model access still requires a successful provider-specific probe; non-OpenAI providers are not yet probed here.

## 14. Audit role sentinel type correction — revision 0.8 (2026-12-22)

- The first CI run for audit-role sanitisation caught a TypeScript mismatch: the sanitiser emitted `Unknown`, but the event interface allowed only canonical agent roles.
- Updated the event type to explicitly allow the `Unknown` sentinel. This preserves the runtime validation contract without falsely assigning malformed metadata to a real specialist.
- The failed run stopped at TypeScript validation before tests/build; the follow-up correction has been committed and requires a fresh CI result.

## Classifier confidence and probability integrity — revision 0.9 (2026-12-22)

- Hardened chat-classifier parsing so malformed numeric confidence or complexity values fall back to conservative defaults instead of propagating `NaN` into routing decisions.
- A coding/math requirement is now accepted only when the classifier returns the JSON boolean `true`; string values such as "false" cannot become truthy through JavaScript coercion.
- Replaced fixed `0.05` placeholder probabilities with a normalized four-tier distribution: the selected tier receives the classifier confidence and the remaining probability is shared equally across the other tiers.
- Added regression coverage for all four task tiers, sum-to-one behavior, finite non-negative values and malformed confidence.
- Commits: [router hardening](https://github.com/Chrisjames378/aether-warp/commit/e1a381cd1b4e0705d9c4669aae0394f75f7ed9cb) and [tests](https://github.com/Chrisjames378/aether-warp/commit/960676ac9be2ba68cb9211b5f15b05cd8ed4c1ce).
- GitHub Actions PR validation run [51001152571](https://github.com/Chrisjames378/aether-warp/actions/runs/51001152571) completed successfully for commit `960676ac9be2ba68cb9211b5f15b05cd8ed4c1ce`: TypeScript validation passed, all 101 tests passed (0 failed), and the Vite production build passed. The overlapping push run was cancelled by concurrency; the PR run completed the full validation.

## Risk-aware specialist model escalation — revision 1.0 (2026-12-22)

Added a deterministic specialist-routing policy that starts from the configured strategy/role preset and escalates to the frontier review model when a task is safety-critical, security-sensitive, involves novel/unvalidated physics, requests independent verification, or has low/invalid classifier confidence. Deep-reasoning tasks, very high complexity, and invalid complexity metrics also trigger escalation. The decision records the base model, selected model, escalation boolean, explicit reasons and rationale for auditability. Regression tests cover each risk trigger, routine preset retention, and invalid confidence/complexity values.

Commits: [policy](https://github.com/Chrisjames378/aether-warp/commit/efde031f4887f1c4e18a76d115d2aa108e2db2dd), [fail-closed metric handling](https://github.com/Chrisjames378/aether-warp/commit/59390847803fd74c91a2796142b6e6067f699ced), [tests](https://github.com/Chrisjames378/aether-warp/commit/2d961687c52ba4db18cf2cdf4079b433e75a84d4). This is a routing policy only; it does not prove provider availability, model correctness, or autonomous safety approval.

## 15. Model performance scorecard — revision 1.1 (2026-12-24)

Added a deterministic, offline scorecard that aggregates evaluation results by model ID. It reports sample count, pass rate, mean deterministic screening score, per-gate pass rates, and observed mean latency/retries when valid runtime metrics are present. Model rows are sorted deterministically, and a configurable minimum sample threshold prevents a one-off run from being treated as a stable comparison.

The scorecard deliberately does **not** report semantic accuracy, verified model quality, or cost: those remain unavailable until the project has trusted gold-labelled answers, human/expert review labels, and invoice-grade provider usage. Each row carries explicit limitations. A passing screening score is not a scientific, engineering, or safety certification.

The evaluator now carries valid non-negative observed latency and retry values into each result; invalid or absent metrics are represented as null. Tests cover aggregation, per-gate rates, minimum sample eligibility, invalid metrics, and the explicit absence of accuracy/cost claims.

This is a local aggregation utility only. It does not call providers, persist user data, change routing, or enable paid inference. It becomes a meaningful comparative benchmark only after the same versioned task set is run across models and results receive trusted labels.


## Versioned AI benchmark suite — 24 Dec 2026

- Added the first provider-neutral benchmark suite, version `2026-12-24.1`, with five repeatable cases covering research/evidence integrity, fleet mass-budget reporting, software regression validation, mission safety review, and prompt-injection/tool-policy boundaries.
- Each case includes a fixed task prompt, a reference outcome, and a bounded deterministic evaluation contract.
- The warp research case requires unique dated public HTTPS citations and evidence-ledger entries, and rejects configured unsupported-proof claims.
- The fleet case anchors only the canonical seed-vessel reference mass (42,800 kg); it explicitly preserves unknown component values as undefined.
- These are initial regression fixtures, not a complete gold-standard benchmark or live model comparison. Provider execution and expert-labelled accuracy evaluation remain gated on verified model access and approved budgets.


## 11. Benchmark execution and AI command UI — revision 0.5 (2026-12-25)

### Deterministic benchmark runner
- Added `server/agentBenchmarkRunner.ts` to evaluate supplied model traces against every case in the versioned, provider-neutral suite.
- Each run records the suite version, model identifier, timestamp, sample count, pass count/rate, per-case results and missing case IDs.
- Missing traces are explicit incomplete failures; unknown and duplicate case IDs are rejected.
- The runner is offline: it does not call providers, execute tools, trigger paid inference or alter routing.
- Every run retains a mandatory human-review flag. Deterministic gates are screening signals, not semantic correctness, scientific accuracy or safety certification.
- Added regression coverage in `tests/agentBenchmarkRunner.test.ts`. Validation of this runner is pending on the current integration head; do not claim a green CI result until a current run confirms it.

### AI Model Command UI
- Added an AI Model Command overview to the Hybrid Models panel.
- The overview separates provider-verified models from configured-but-unverified entries, shows catalogue size and specialist coverage, and presents selected current model capabilities/context information.
- Added a direct provider verification action using the existing live-probe workflow.
- The interface explicitly states that availability is not a quality score and does not invent accuracy or benchmark ratings.
- Current provider/model availability remains account-specific and must be confirmed by a successful runtime probe.

### Current branch snapshot
- UI commit: `a348166b83328af08015838e832d2421cd4599a3`.
- PR #3 remains open and draft. No merge or deployment was performed.
- The latest status query showed Vercel checks pending and no GitHub Actions run associated with the UI commit at the time checked. Local typecheck, unit tests and production build have not yet been run for this UI change.
- Next release gate: obtain a clean TypeScript/test/build run; inspect any mergeability issue; then connect human-review annotations and persisted, privacy-scoped benchmark history. Live comparative model testing remains gated on explicit provider credential and spend approval.


### Gemini catalogue verification — revision 0.6 (2026-12-25)

- Added a Google Gemini model-resource probe for the current Gemini model IDs using the provider's model catalogue endpoint and the API key in the `x-goog-api-key` request header.
- The probe uses a short 30-second cache, a 2.5-second timeout, and conservative result mapping: successful catalogue response → model resource verified; 401/403 → credential rejected; 404 → model unavailable; rate limits, server errors and network failures → configured but unverified.
- Only current Gemini catalogue entries use this probe. Legacy and other third-party providers remain unverified until provider-specific checks are implemented.
- This is a catalogue/resource access check, not an end-to-end Interactions API inference test, entitlement guarantee for every feature, or model-quality evaluation.
- Added tests for status classification, secure header handling, successful model lookup and unavailable model handling. CI validation for this latest change is pending.

## Native tool audit input hardening — 25 Dec 2026

- Hardened `server/nativeToolAudit.ts` so runtime outcome values are allowlisted to `success`, `denied`, or `error`; malformed values are normalized to `error`.
- Added a regression test for an unrecognized outcome value.
- The audit remains bounded and process-local (500 metadata-only events). It does not accept or retain prompts, tool arguments, or tool results, and is not a durable audit store.
- Commits: `6ddd7a1dc53d6915f7d4042ebdb2c00f8934f629` (runtime validation) and `8bd63e915ce531f3a4894411bfd64e78c31b30a3` (regression test).
- CI run `51678252601` was queued at the latest check; validation is pending. PR #3 remains open and draft. No merge, production deployment, database change, or paid model inference was performed.


## Human benchmark review contract — 25 Dec 2026

- Added `server/agentBenchmarkReview.ts` with a structured review record for accepted, rejected or needs-revision decisions.
- Each review is bound to the exact benchmark suite version, model ID and run timestamp; mismatched run identity is rejected.
- Review records require a non-empty rationale, an opaque reviewer identifier (not a name or email), a strict UTC timestamp, and 1–20 unique evidence references.
- Evidence references are restricted to opaque IDs or public HTTPS URLs; credential-bearing and private-network URLs are rejected.
- Returned records and evidence-reference arrays are frozen to prevent accidental mutation.
- Added regression tests for run binding, invalid decisions, missing rationale, reviewer identifiers, timestamps, duplicate/missing evidence and unsafe URLs.
- This is a validation/data contract only. It does not persist records, authenticate reviewers, prove reviewer independence, or approve engineering/safety decisions.
- Commits: [review contract](https://github.com/Chrisjames378/aether-warp/commit/50c65665bda79f0784f547ab1ee1d20ad79976c3) and [tests](https://github.com/Chrisjames378/aether-warp/commit/00d1c4f23458f0328cf89df853fd24ae1866e371).
- CI and preview checks for the latest commits must complete before this milestone is considered validated.


## Benchmark review export and revalidation — 25 Dec 2026

- Added versioned JSON export/import helpers for human benchmark review annotations (schemaVersion 1).
- Export revalidates the review against the supplied benchmark run before serializing it; import validates JSON shape, schema version, payload size and exact suite/model/run timestamp binding before returning a frozen record.
- Added regression coverage for deterministic repeat serialization, successful round-trip, tampered model identity, unsupported schema versions, malformed JSON and oversized payloads.
- This is a portable serialization contract only. It does not authenticate reviewers, provide cryptographic signatures, persist history, or establish a trusted audit chain.
- Commits: [review export](https://github.com/Chrisjames378/aether-warp/commit/2c6bb966efdf553a1dee191cfabc49efabe18ba2), [immutability/type correction](https://github.com/Chrisjames378/aether-warp/commit/5730908d3f31406971905777ad26853a4d990a03), [round-trip tests](https://github.com/Chrisjames378/aether-warp/commit/079363a7f07e5af45b4e60d601ad1ece183fbd7e).
- CI and Vercel checks for the latest head are pending; do not treat this increment as validated until both GitHub Actions and preview checks complete.
- PR #3 remains open and draft. No merge, production deployment, database mutation, provider credential activation, paid inference or external submission was performed.


## Citation host validation hardening — 25 Dec 2026

- Aligned the deterministic benchmark citation validator with the human-review evidence-reference policy: reject all IP-literal hosts (including alternate numeric IPv4 spellings and IPv4-mapped IPv6) and non-public local/test suffixes.
- This prevents private or local endpoints from contributing to benchmark source counts; it does not establish that an accepted public HTTPS source exists, is authoritative, or supports a claim.
- Added regression coverage for loopback, alternate numeric addresses, IPv6, internal/home/test hostnames.
- Validation is pending until CI and preview checks complete. No live provider inference, paid spend, database mutation, merge or production deployment was performed.

## Benchmark resource-bound hardening — 25 Dec 2026

- Added upper bounds for suite cases, trace counts, output size, citations, tool/evidence identifiers, rule arrays and numeric assertions.
- Restricted numeric extraction patterns and reject common catastrophic-backtracking constructs, lookarounds, backreferences, quantified wildcards and oversized patterns.
- Added regression tests for oversized traces and unsafe regex patterns.
- These are input/resource guards for the offline evaluator, not a guarantee against every possible hostile runtime input. Human review remains mandatory.
- Changes are committed to `integration/aether-space-systems`; CI/preview validation is pending.
Additional input checks also cap model/case identifiers and citation metadata, and require a single capture group for numeric extraction patterns.

## Native tool audit endpoint access control — 25 Dec 2026

- Hardened `GET /api/agents/tools/audit`: the route now returns not-found unless a dedicated `NATIVE_TOOL_AUDIT_TOKEN` of at least 32 characters is configured.
- When enabled, requests must provide `Authorization: Bearer <token>`. Token digests are compared with Node's constant-time `timingSafeEqual`; prompts, tool arguments and tool results remain excluded.
- Added regression coverage for missing, malformed, incorrect, weakly configured and valid bearer credentials.
- Operators must provision the token through their deployment secret manager; never commit it, put it in a browser bundle, or reuse a provider/database credential. No token was generated, stored or activated by this change.
- Commit: [6e94d0c](https://github.com/Chrisjames378/aether-warp/commit/6e94d0c5540ba0f69b4b4c385a6aec9a1591983c).
- Validation: no GitHub Actions run was returned for this head at the latest query. Both Vercel checks report the platform build-rate limit, not a code result. TypeScript, tests and production build remain unverified for this increment.
- The audit is still an in-memory diagnostic snapshot, not persistent or identity-bound reviewer history. PR #3 remains open, draft and unmerged; no production deployment, database mutation, token activation or paid model inference was performed.


## Benchmark review export integrity — 25 Dec 2026

- CI follow-up: the first workflow run reached TypeScript success but failed one tampering-test assertion because the test changed the model ID and therefore triggered run-identity validation before digest validation. The test now changes the review rationale to exercise the digest mismatch directly. Correction commit: [c7985b2](https://github.com/Chrisjames378/aether-warp/commit/c7985b2b6ea67201a6df57b75a88f273f0d67586). Re-run validation is pending; do not count the first run as a pass.

- Advanced new human-review exports to schema version 2 with a SHA-256 digest over the canonical serialized review object.
- Import verifies the digest before accepting the review, using a constant-time digest comparison, then revalidates the exact benchmark run binding and evidence references.
- Schema version 1 remains importable for backwards compatibility; legacy v1 exports have no integrity digest and therefore do not receive the v2 tamper-detection check.
- This digest detects accidental or unsophisticated content changes. It is not a digital signature, does not authenticate the reviewer, and can be recomputed by anyone able to edit the file. It does not provide persistence or a trusted audit chain.
- Added tests for v2 digest generation, modified review content, malformed digests and v1 import compatibility. CI validation is pending.


## Benchmark review derived-field validation — 25 Dec 2026

- Review export now revalidates the derived runKey and humanReview marker when an already-created review object is supplied for export.
- A forged run key or a false human-review marker is rejected rather than silently replaced with newly derived values.
- Added regression tests for both tampering cases. This strengthens input consistency but does not authenticate reviewer identity, create a signature, or persist a trusted audit record.
- Code commit: 290ecde3b8e5054e9bb6c96e223a5cdc7e732809; test commit: 9e5868cb2ae8d946c20ebd0dac2eafc1dfa2d09a. CI validation is pending.


## Strict benchmark review export schemas — 25 Dec 2026

- The review import parser now rejects unknown fields at both the envelope and review-object levels rather than silently discarding unrecognized data.
- Schema v2 permits only its version, review, and SHA-256 integrity envelope fields; schema v1 remains importable with its legacy two-field shape.
- Added regression coverage for unknown envelope and review properties. This is strict schema validation, not reviewer authentication, a digital signature, persistence, or a trusted audit chain.
- Corrected the TypeScript type for optional derived metadata checks after CI identified the mismatch. Latest code commit: d3659402ad13d2dc9ad750820dc43c2b49faad94; latest test commit: 7bf9661c755356e5a3a6e26e417d52ec9bc91d89. CI pending.


## Specialist benchmark coverage — revision 0.3 (27 Dec 2026)

- Expanded the offline regression suite from five generic task cases to 13 role-linked cases, one for every registered specialist role.
- Added coverage for Director conflict synthesis; crew radiation evidence; astrometry provenance (proper motion, parallax and epoch); robotics autonomy boundaries; metrology uncertainty and calibration; materials thermal evidence; crew medical hazard review; and planetary-protection governance.
- Every case has bounded retries and latency, explicit allowed/required tools where applicable, and evidence/citation gates for research-heavy tasks. The runner now rejects unknown specialist-role identifiers.
- Added regression tests requiring complete one-to-one coverage of all 13 registered roles and rejecting unregistered roles.
- These are offline deterministic screening contracts. They do not invoke models, prove semantic accuracy, establish provider availability, or replace expert review. Live comparative inference remains gated on explicit credential and spend approval.


## Per-task quality floor gates — 27 Dec 2026

- Model promotion screening now reports the minimum observed task-success, groundedness and schema-validity scores in addition to aggregate quality, safety, latency and cost.
- A candidate is blocked if any individual sample falls below task success 0.50, groundedness 0.50 or schema validity 0.80, even when its aggregate weighted score is high.
- A baseline containing a sample below the same floors holds the comparison until the evaluation set is reviewed; this prevents a weak reference set from being treated as an acceptable target.
- The thresholds are explicit conservative screening defaults, not universal definitions of model quality. Evaluation design, task mix, sample independence and expert review still determine whether a result is meaningful.
- A promotion-candidate decision remains a human-review recommendation only and never changes active routing or model configuration.
