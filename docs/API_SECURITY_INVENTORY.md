# API and WebSocket Security Inventory

Source inspected: `server.ts` on `integration/aether-space-systems` at commit `9ef7e927dde9bb34036d9626e4396a341871410d`.

This is a source-level inventory of Express route handlers. It does not establish whether every route is reachable through a particular deployment, proxy, or access policy. No penetration test or authenticated browser test is implied.

## Existing common controls

- JSON body parser is limited to 1 MB and malformed JSON is rejected.
- `/api/*` has a process-local limit of 60 requests per minute per IP. The in-memory buckets are not shared across instances and are not identity-aware.
- Selected operational endpoints check dedicated bearer tokens: native tool audit, model evaluation intake/read, and model-call telemetry.
- The WebSocket upgrade handler accepts `/ws/telemetry` by pathname only. It does not authenticate the upgrade before sending an initial mission snapshot and recent logs.
- The server has no general session/identity middleware in the inspected setup.

## Rate-limit hardening update

The API's in-process IP limiter now uses `server/boundedRateLimiter.ts`:
- sliding-window request accounting is bounded to 10,000 client keys;
- expired inactive keys are periodically swept and the oldest key is evicted at capacity;
- rejected requests receive HTTP 429 with a `Retry-After` header;
- deterministic unit tests cover the window, retry delay, memory cap, expiry sweep and invalid inputs.

This removes the unbounded per-process map growth risk. It does **not** provide a shared quota across multiple instances or authenticated identities. A shared/edge limiter remains a release requirement for multi-instance deployment.

## Route inventory

### Public/read or diagnostics candidates — still require an explicit data classification review

- `GET /health`
- `GET /api/agent-cycles`
- `GET /api/system/readiness`
- `GET /api/mission/status`
- `GET /api/science/papers`
- `GET /api/science/exoplanets/search`
- `GET /api/mission/export`
- `GET /api/hybrid-models`
- `GET /api/fleet/deploy`
- `GET /api/agents/roster`
- `GET /api/integrations/status`
- `GET /api/space-weather`

Before retaining any as public, confirm that mission logs, provider configuration, integration diagnostics, agent prompts, model availability, and exported dossiers contain no private or sensitive information. Prefer minimal public status DTOs over returning internal snapshots.

### Token-guarded endpoints (dedicated server tokens, not user sessions)

- `GET /api/agents/tools/audit` — `NATIVE_TOOL_AUDIT_TOKEN`
- `GET /api/model-evaluations` and `POST /api/model-evaluations` — `MODEL_EVALUATION_TOKEN`
- `GET /api/model-call-telemetry` — dedicated model telemetry token

Keep these tokens server-side only, require strong values, use timing-safe comparison, and ensure errors/logs never echo credentials. These controls do not establish per-user ownership or replace session authorization.

### State-changing, provider-spend, outbound, or operator-action endpoints

These handlers currently have no general session/identity middleware visible at the route level. They must be treated as protected until an explicit route policy and authorization layer is implemented:

- `POST /api/system/probe`
- `POST /api/mission/config`
- `POST /api/mission/cycle-schedule`
- `POST /api/mission/optimize`
- `POST /api/science/refresh`
- `POST /api/science/pin-paper`
- `POST /api/mission/add-star`
- `POST /api/mission/add-custom-star`
- `POST /api/dossier/update`
- `POST /api/dossier/audit`
- `POST /api/mission/reset`
- `POST /api/mission/import`
- `POST /api/config`
- `POST /api/hybrid-models/auto-route`
- `POST /api/hybrid-models/consensus`
- `POST /api/mission/trigger-cycle`
- `POST /api/agents/dispatch`
- `POST /api/agents/council`
- `POST /api/fleet/reset-circuits`
- `POST /api/fleet/ensemble`
- `POST /api/sync/notion`
- `POST /api/webhook/test/:milestone`
- `POST /api/outreach/dispatch`
- `POST /api/hybrid-models/stream`
- `POST /api/space-weather/refresh`
- `POST /api/flight/control`
- `POST /api/flight/fault`
- `POST /api/alerts/ack`
- `POST /api/alerts/clear`
- `POST /api/webhook/outbound`
- `POST /api/mission/route-plan`

### PayPal webhook verification

- `POST /api/billing/paypal-webhook` now calls PayPal's official `/v1/notifications/verify-webhook-signature` endpoint using an OAuth client-credentials token before processing any subscription event.
- Required server-only configuration: `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID`; `PAYPAL_ENVIRONMENT` selects `sandbox` or `live` (defaults to `live`). The webhook ID must be the registered webhook ID, not the app/client ID.
- The handler fails closed: missing configuration returns 503, missing/invalid signature metadata returns 401, and PayPal API failures return 502. Subscription state is not updated unless PayPal responds with `verification_status: SUCCESS`.
- The verifier uses fixed PayPal API hosts, bounded request timeouts, and validates required header values before making outbound calls. Unit tests use mocked responses; they do not prove live PayPal credentials, webhook registration, or end-to-end delivery.
- A bounded 2,000-entry PayPal event-ID ledger is now stored alongside subscription state; duplicate event IDs are acknowledged without reapplying a subscription mutation. State write failure rolls back the in-memory change and returns 500 so PayPal can retry. This is local state-file persistence only: it is not a shared atomic ledger across serverless/multiple instances, and entries age out when the bounded history rolls. A shared durable idempotency store and sandbox end-to-end delivery tests remain required before production billing.

## Required route policy before implementation

1. **Public** — health and deliberately minimized public status only.
2. **Authenticated read** — private mission state, logs, exports, provider/integration details.
3. **Operator write** — mission configuration, agent dispatch, model routing, schedules, flight controls, alert actions, imports/resets.
4. **Admin/billing** — credentials, spend budgets, billing events, webhook configuration and administrative settings.
5. **Webhook** — provider-specific signature verification, replay/idempotency handling, bounded payloads and audit.

Every route must be assigned one policy and tested. Default unknown routes to deny once the session architecture is ready.

## Implementation order

1. Choose identity provider/session model and operator recovery/bootstrap path; define user and role claims.
2. Add secure session cookies, CSRF/origin protection for cookie-authenticated writes, and server-side authorization helpers.
3. Protect the WebSocket handshake using the same authenticated session and authorize subscriptions before sending any state.
4. Protect all state-changing, provider-spend, outbound and private-read routes; keep explicit allowlist for public endpoints only.
5. Replace per-process-only rate limiting with bounded shared or edge-enforced limits keyed by identity and IP; define behavior under store outage.
6. Add durable webhook event-ID idempotency/replay protection and validate the full sandbox delivery lifecycle before accepting production billing events.
7. Add tests for anonymous denial, role denial, cross-user isolation, CSRF, origin mismatch, WebSocket denial, replay, rate-limit exhaustion, and secret leakage.

## Safety boundary

Do not add a static bearer token to browser code. Do not enable a global auth gate until login, session renewal, logout, operator recovery, and the frontend's authenticated API/WebSocket flow are implemented together. Keep the work on the integration branch and preview-only pending explicit production approval.
