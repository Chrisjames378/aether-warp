# Cloudflare AI Gateway — Aether Warp

## Provisioned resource

- Gateway ID: `aether-warp-core`
- Cloudflare AI Gateway core tier: Free
- Gateway authentication: enabled
- Gateway request logging: disabled at creation
- Cache: disabled at creation
- Rate limits: not configured yet
- Read-only Cloudflare API audit on 2026-12-26: authentication remains enabled, `collect_logs=false`, `cache_ttl=0`, rate-limit fields are null, `byok_only=false`, and `workers_ai_billing_mode=postpaid`. No settings were changed and no inference request was made.
- Important: `byok_only=false` plus a `postpaid` Workers AI billing mode is not evidence of a zero-spend guard. Keep application routing disabled; review account billing semantics and explicitly set an approved billing/usage policy before enabling any traffic.
- Provider credentials / BYOK secrets: not stored in Cloudflare
- Custom domain: not attached

The gateway was created in the connected Cloudflare account on 2026-12-25. The account currently has no Cloudflare DNS zones, so a custom hostname cannot yet be attached. Do not invent a hostname or create DNS records until a domain/zone controlled by the project owner is available.

## Free-domain position

Cloudflare AI Gateway core features are free, but a custom hostname must be a domain or subdomain the account controls and has available in a Cloudflare zone. Cloudflare's free DNS service does not include free registration of a new root domain.

Until a suitable zone exists, use the standard Cloudflare AI Gateway endpoint. A free `pages.dev` or `workers.dev` hostname is not automatically a custom domain for AI Gateway; do not assume it can be attached to the custom-domain API.

When an eligible zone is available:
1. Create the custom hostname on `aether-warp-core`.
2. Use the returned `cname_target` to create the required proxied CNAME in that zone.
3. Wait for domain control validation and certificate activation.
4. Verify the hostname with a real, authenticated, non-billable health/configuration check before switching application traffic.

The API custom-domain create operation does not create the DNS record itself. Keep this as a separate, reviewed step.

## Application integration plan

The current application already has:
- OpenAI Responses API calls, including web search and role-scoped native function tools.
- Gemini Interactions API calls, including Google Search grounding and role-scoped native function tools.
- 13 specialist agent roles, role-scoped tool allowlists, bounded native tool loops and a metadata-only audit buffer.
- Existing provider fallback, circuit-breaker and token-cost accounting.

The gateway is now an optional, server-side transport for OpenAI Responses calls, not a replacement for agent orchestration or safety controls. Its feature flag remains off by default.

Implementation order:
1. Add a server-only Cloudflare gateway adapter and configuration validation.
2. Route supported OpenAI-compatible and Responses API calls through the gateway when explicitly enabled; preserve direct-provider routing as a controlled fallback.
3. Keep Gemini, Anthropic and other provider routes disabled until their Cloudflare route compatibility and provider credential handling are verified independently.
4. Preserve model IDs, specialist role allowlists, native tool authorization, bounded call/round/output/time limits, source citations and cost attribution.
5. Add gateway health and routing state to the Integration Hub without exposing account IDs, gateway tokens, provider keys, prompts, arguments or raw tool results.
6. Add deterministic tests for missing configuration, malformed URLs, authentication header handling, model mapping, timeout/error handling, failover and secret redaction.
7. Run comparative live evaluations only after explicit provider credential and spend-limit approval.

## Required server-only configuration

```dotenv
CLOUDFLARE_ACCOUNT_ID=
CF_AIG_GATEWAY_ID=aether-warp-core
CF_AIG_TOKEN=
CF_AIG_BASE_URL=
AI_GATEWAY_ENABLED=false
CF_AIG_BILLING_MODE_CONFIRMED=
```

- `CF_AIG_TOKEN` must be a dedicated gateway access token, not a Cloudflare Global API key.
- Never put these variables in a `VITE_*` variable, browser bundle, checked-in secret, client storage or public logs.
- Keep `AI_GATEWAY_ENABLED=false` until the adapter and tests are merged, a real token is configured, and the gateway is verified as BYOK-only. The app additionally requires `CF_AIG_BILLING_MODE_CONFIRMED=byok-only` as an explicit owner attestation; this flag is not an API probe and must never be set while Cloudflare reports `byok_only=false`.
- The gateway was created with authentication enabled. Do not disable authentication.
- Do not enable Cloudflare Unified Billing or purchase credits as part of this free-first setup. BYOK/provider billing and any inference spend must remain explicit and budgeted.

## Agent and continuous-improvement policy

The gateway is transport and governance infrastructure. Specialist agents remain separately permissioned:
- Mission Planner / Director: task decomposition and coordination.
- Propulsion Physicist, Astrophysics Navigator, Quantum Metrologist and Materials Scientist: technical analysis with source and uncertainty requirements.
- Naval CAD, Colony Robotics and Exo-Suit BioMed: design proposals and simulation-only outputs.
- Red-Team Critic: independent challenge and adversarial review.
- Fleet Safety Officer: evidence-based risk review; cannot self-approve a mission or override human approval.
- Flight Ops Surgeon and Interstellar Diplomat: bounded specialist support.

All agent work remains subject to role-scoped tools, explicit budgets, bounded retries and timeouts, source provenance, independent challenge and human approval for consequential actions. A model response, benchmark pass or simulated warp result is not proof of physical feasibility or flight readiness.

## Current boundary

Creating the gateway did not connect live inference, add provider credentials, configure a custom domain, enable paid billing, change production deployment, or modify a database. The application adapter is implemented and covered by deterministic tests. It now fails closed unless the dedicated gateway token is configured and an explicit BYOK-only billing attestation is supplied. The live route remains disabled and unverified; the latest Cloudflare API audit reports `byok_only=false`, so the attestation must remain blank until that account setting is corrected and re-verified. No live provider request has been made through this integration.
