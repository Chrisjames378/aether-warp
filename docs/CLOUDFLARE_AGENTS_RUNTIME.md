# Cloudflare Agents Runtime — Aether Warp

## Target architecture

Keep the current Vercel application as the product UI and control plane. Add a separate Cloudflare Workers service using the Cloudflare Agents SDK only when its account bindings, deployment configuration and secrets are deliberately provisioned.

- **Vercel / Aether Warp:** React console, existing Express APIs, model catalogue, provider adapters, Integration Hub and human-facing controls.
- **Cloudflare Agent Coordinator:** one durable coordinator, not one Worker per connected provider. It owns task state, run identity, dispatch policy and approval checkpoints.
- **Durable Objects:** per-workflow or per-project durable state, coordination and live client synchronization.
- **Workflows:** long-running, restart-safe multi-step jobs, retry boundaries and approval pauses.
- **Queues:** bounded asynchronous fan-out for independent read-only tasks where queue semantics are needed.
- **AI Gateway:** model transport and policy/observability layer. It is not the agent orchestrator and does not replace application-level authorization.
- **Provider adapters:** the 15 registered provider roles remain capability adapters behind the coordinator. ChatGPT connector sessions are not credentials for the deployed Aether Warp service.

## Required execution contract

Every dispatched job must carry:
- Opaque workflow and request IDs; idempotency key for every externally retryable operation.
- Explicit role, allowed capabilities, evidence policy and approval boundary.
- Deadline, bounded attempt count, concurrency ceiling and token/tool/cost budget.
- A structured result envelope with evidence references, provider/model identity, usage provenance and safe error classification.
- An append-only audit event for admission, start, retry, approval request, approval decision, completion, failure and cancellation.

Default to read-only provider actions. The coordinator must reject unknown roles, capabilities, tool arguments and state transitions. Model output is untrusted input. No agent may grant itself permissions, approve its own high-impact action, change budget limits, merge code, deploy production, alter DNS, provision paid resources or activate credentials.

## Deployment and security gates

Do not deploy or activate this runtime until all gates are satisfied:

1. Select the exact Cloudflare account and Worker name; confirm the intended free-plan resource limits.
2. Create a dedicated Worker and Durable Object namespace only after explicit approval. Add additive SQLite migration tags; never edit an already deployed migration.
3. Configure only the required Durable Object bindings and Workflow bindings. Do not reuse credentials or databases from other projects.
4. Use a dedicated, minimum-scope service credential between Vercel and the Worker. Keep it server-side; never expose it through `VITE_*`, browser storage or logs.
5. Authenticate and authorize every HTTP/RPC/WebSocket entry point. Validate origin, session or service identity, role, capability and workflow ownership.
6. Enforce idempotency, bounded payloads, request deadlines, retries with jitter, queue limits and per-run budget admission before model calls.
7. Add durable audit history, retention limits, redaction and operational metrics before enabling autonomous background work.
8. Test replay, duplicate delivery, worker restart, Durable Object eviction, timeout, cancellation, malformed state, credential rotation and approval expiry.
9. Run read-only health checks and a disposable test workflow first. Confirm the exact deployed version and route before enabling any application traffic.
10. Keep the runtime disabled until a separate approval explicitly authorizes the cutover.

## Current verified state — 26 Dec 2026

- Aether Warp remains hosted on Vercel; PR #3 targets `integration/aether-space-systems` and is still draft/open/unmerged.
- The Cloudflare AI Gateway `aether-warp-core` exists. Its current API configuration reports authentication enabled, request logging disabled, cache TTL 0, and no rate-limit settings.
- The gateway API reports `byok_only: false` and Workers AI billing mode `postpaid`. No inference was run. Do not infer that this is a zero-spend configuration; keep the application gateway flag disabled and do not switch traffic until billing mode and account policy are reviewed.
- The Aether Warp application gateway token is not configured. The OpenAI Gateway adapter remains disabled by default.
- No Cloudflare Agents SDK Worker, Durable Object namespace, Workflow binding, queue, custom domain or runtime service credential has been created for Aether Warp.
- The latest streaming-route verification change, commit `20372df233140d73e47318492005f58b136f6893`, passed both its push and pull-request GitHub Actions runs. This validates repository checks, not a Cloudflare deployment or live model inference.

## Explicit non-goals for this stage

No Worker deployment, DNS change, domain registration, provider secret creation, Unified Billing activation, paid inference, database provisioning, production routing change or autonomous external action is authorized by this design document.
