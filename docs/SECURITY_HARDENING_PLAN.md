# AETHER-WARP Security Hardening Plan

**Status:** assessment and implementation plan; not a security certification.
**Scope:** application HTTP API, WebSocket telemetry, AI provider calls, persistence and deployment configuration.

## Verified source observations

- The HTTP API has a process-local rate limiter of 60 requests per minute per IP under `/api/*`.
- A few operational endpoints use dedicated bearer-token checks (native tool audit, model evaluations and model-call telemetry); tokens shorter than 32 characters are rejected.
- The `/ws/telemetry` upgrade path currently accepts a connection based on pathname only. It sends an initial mission snapshot and recent logs to the connected client. No authentication check is visible in that upgrade handler.
- The main mission status and several mission-configuration / operator routes are registered separately from those dedicated token-protected endpoints. Do not assume the dedicated token gates protect the whole API.
- JSON request bodies are limited to 1 MB and malformed JSON is rejected.
- The app has server-side provider integrations and must keep provider credentials out of browser bundles and client-visible responses.

These are source-code observations, not proof that a particular public deployment is exposed. Deployment access controls, reverse proxies and environment configuration must be verified independently.

## Required hardening work

### P0 — establish an operator identity boundary

1. Define the supported authentication mode (for example, an identity-aware reverse proxy or a first-party session mechanism) and document trusted proxy behavior.
2. Classify every `/api/*` route as public read-only, authenticated read, authenticated operator write, or privileged administration.
3. Require authenticated operator identity for all state-changing mission, agent, model-routing, budget, scheduling, connector and export operations.
4. Apply the same identity boundary to WebSocket upgrades. Reject unauthenticated upgrades before calling `handleUpgrade`.
5. Do not use a static token embedded in frontend JavaScript as a substitute for user authentication.

### P1 — constrain sessions and abuse

- Secure, HttpOnly, SameSite cookies where cookie sessions are selected; CSRF protection for cookie-authenticated writes.
- Origin allowlist for browser WebSocket connections, while recognizing that Origin alone is not authentication.
- Per-identity and per-IP rate limits, bounded in-memory buckets, cleanup/eviction and explicit 429 responses.
- Validate request schemas, numeric ranges, string lengths and allowed enum values at every write boundary.
- Restrict CORS to explicitly configured origins; avoid wildcard credentialed access.
- Add security headers, no-store on sensitive API responses, and consistent error responses that do not leak stack traces or provider secrets.

### P1 — AI and tool execution boundaries

- Keep provider API keys server-side and redact credentials from logs, errors and telemetry.
- Enforce per-user and global spend budgets before provider dispatch; add timeouts, cancellation, concurrency caps and retry ceilings.
- Require explicit consent before managed background research that stores interactions with an external provider.
- Treat retrieved pages, files and model output as untrusted data; tool allowlists and human approval gates remain mandatory for external actions.
- Record metadata-only audit events with retention limits; do not persist prompts or sensitive content by default.

### P2 — persistence and deployment

- Use least-privilege service credentials and separate development/staging/production resources.
- Encrypt backups and sensitive persisted data; define retention and restore tests.
- Add dependency and secret scanning, lockfile verification, build provenance and deployment rollback procedures.
- Verify Vercel access policy, environment-variable scope, domain ownership and production route behavior before release.

## Acceptance tests

- Anonymous HTTP writes return 401/403 and leave persisted state unchanged.
- Authenticated read/write permissions match the route classification matrix.
- Anonymous WebSocket upgrade is rejected; authenticated upgrade receives only the authorized operator's data.
- Cross-origin WebSocket and CSRF attempts are rejected.
- Rate-limit buckets are bounded and evict expired identities.
- Invalid/oversized payloads are rejected without state mutation.
- Provider credentials never appear in client bundles, API responses, logs or audit records.
- CI runs route authorization, WebSocket authorization, input-validation and secret-leak tests.

## Release rule

Do not enable a new global authentication requirement until the selected identity provider, operator bootstrap/recovery path and frontend session flow are implemented and tested together. Keep the current integration PR unmerged until these gates and the Fleet Lab production-route checks are satisfied. No production promotion is authorized by this document.
