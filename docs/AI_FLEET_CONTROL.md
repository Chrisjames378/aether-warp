# AI Fleet Control Centre

AETHER-WARP records runtime outcomes for each hybrid model provider and exposes a non-secret operational snapshot.

## Endpoint

`GET /api/ai-fleet/health`

Returns:
- model configuration availability (credential/local-node presence only);
- runtime request totals and provider success rates;
- rolling average and most recent latency;
- last success/failure timestamps and upstream status code;
- recent request attempts (bounded to 20 in the response and 100 in memory);
- circuit-breaker state and retry timestamp.

The endpoint never returns API keys or credential values. A provider shown as configured has not necessarily passed a live request. Runtime health is established only after a real model call.

## Circuit breaker

A provider circuit opens after four eligible transient upstream failures (HTTP 408, 429, or 5xx) across routing calls. Request-specific 4xx errors are recorded in telemetry but do not count toward the circuit. Within one routing call, at most one failure per provider counts toward its circuit, even if multiple model aliases are attempted. While open, subsequent routing attempts skip that provider for 60 seconds. A successful call resets the failure streak and closes the circuit. The router continues to try other configured providers in its existing fallback order. If every configured route is temporarily circuit-open, the router returns HTTP 503 with a retry/diagnostic message.

This is process-local telemetry: counters and circuit state reset when the server restarts or the process is replaced. It is not a durable billing ledger or a distributed circuit breaker.

## Operational checks

1. Configure provider credentials as server-side secrets; never commit them.
2. Make one successful request per provider to populate live telemetry.
3. Exercise a controlled provider outage in a non-production environment.
4. Confirm that other providers receive fallback traffic and that the failed provider is skipped during cooldown.
5. Check `GET /api/ai-fleet/health` for status, latency, error codes and circuit recovery.
6. Validate spend limits independently; this telemetry does not replace the existing budget circuit breaker.

## Safety boundaries

- No live provider calls are made by the health endpoint.
- No secrets are included in health output.
- No automatic production deployment or branch merge is performed by this change.
- Provider credentials, model access, billing, and external rate limits still require real staging smoke tests.


## Protected operations diagnostics

The fleet and evidence-chain endpoints require the server-side `AI_FLEET_HEALTH_TOKEN` secret. Set a randomly generated token of at least 24 characters in the staging environment and send it only as an HTTP bearer token:

```http
Authorization: Bearer <AI_FLEET_HEALTH_TOKEN>
```

- Without a valid configured token, these endpoints remain hidden (404).
- A missing or invalid bearer token receives 401.
- Token comparison uses constant-time byte comparison after checking equal lengths.
- Never place this token in browser code, public environment variables, source control, URLs, or client logs.

Protected endpoints:
- `GET /api/ai-fleet/health` — provider configuration and runtime telemetry.
- `GET /api/evidence/chain` — bounded evidence provenance ledger and hash-chain verification.

## Evidence provenance ledger

Successful specialist model responses are recorded with agent, provider/model identifier, timestamp, source kind, claim text, and SHA-256 chain linkage. Model-generated content is explicitly labelled `unverified`; the ledger does not turn model output into scientific evidence or independently corroborate a claim. The in-memory ledger retains the newest 500 records and maintains a rolling anchor hash so the retained segment can still be verified.

External papers, measurements, calculations, and human reviews must be recorded with their actual source and reviewed before changing a record's status to corroborated. This first implementation is process-local and resets on restart; durable storage, reviewer identity, and signed external-source capture remain staging follow-up work.


## PayPal webhook verification

The subscription webhook now fails closed unless the PayPal REST API client ID, client secret, and webhook ID are configured. It obtains a short-lived OAuth access token and submits the PayPal transmission headers plus the event payload to PayPal's `/v1/notifications/verify-webhook-signature` endpoint. Only a PayPal `verification_status: SUCCESS` response is accepted before subscription state is changed. Verified deliveries are deduplicated by PayPal event ID for up to seven days in a bounded process-local cache; repeated deliveries to the same process are acknowledged without applying state changes again. This is not cross-instance or restart-safe idempotency: production multi-instance deployments still require a shared durable event table with a unique constraint on provider and event ID.

Use `PAYPAL_API_BASE_URL=https://api-m.sandbox.paypal.com` for sandbox testing; the default is the live API host. The verifier only permits PayPal's official live and sandbox API hosts. OAuth access tokens are cached in-process until shortly before expiry, and the webhook route applies a bounded per-client request rate limit (30 requests per minute). These controls reduce unnecessary OAuth calls and basic request floods, but the rate-limit cache is process-local and does not replace edge/WAF limits or shared rate limiting in a multi-instance deployment. Do not expose client credentials in frontend/public environment variables. A missing configuration, timeout, non-success response, or invalid signature returns HTTP 401 and does not mutate subscription state. End-to-end sandbox delivery and subscription lifecycle testing are still required before enabling production billing.

## Multi-model disagreement review

The dual-model consensus endpoint now returns a `consensusReview` object alongside both model outputs. It looks for explicit opposing language in selected safety, feasibility, stability, and evidence-strength phrases, and highlights numeric values that appear in only one output. It also reports a simple lexical-overlap score.

This is a triage aid, not a semantic contradiction detector. It can miss subtle conflicts, flag harmless differences in context or units, and cannot establish agreement, factual accuracy, or scientific validity. A result of `no_obvious_conflict_detected` must never be interpreted as model consensus or independent verification. Both outputs are stored as `unverified` evidence records.


## Consensus budget guard

The dual-model workbench checks the daily spend circuit breaker again after the primary model returns and its cost is recorded. If the remaining budget is exhausted, the verifier call is skipped and the response includes `verifierSkippedReason`. This prevents knowingly starting the second call after the configured cap has been reached. It does not reserve estimated token spend across concurrent requests; strict global budget enforcement under concurrent traffic remains a separate hardening task.


## Autonomous-cycle budget preflight

Each specialist-agent dispatch rechecks the daily spend circuit breaker immediately before making a provider request. Once the configured spend cap is reached, remaining agents are skipped without issuing additional provider calls, and the cycle is marked incomplete. This limits additional spend after the cap is observed, but cannot guarantee a hard dollar ceiling for an already-running request or concurrent API requests. A durable atomic budget reservation service is still required for strict enforcement across multiple server instances.


## Model alias and fallback accounting

Fallback depth is selected from the model catalogue tier, so unavailable reasoning-tier preferences retain a reasoning-capable fallback path instead of dropping into the lightweight list. Gemini catalogue IDs are aliases for the configured fast or reasoning model, not independent upstream models with distinct thinking-level controls. Cost estimates are aligned across aliases that resolve to the same configured model. The estimates remain approximate; provider billing can differ by input/output token mix, cached tokens, model version, and pricing changes.
