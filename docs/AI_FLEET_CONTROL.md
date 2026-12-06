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

A provider circuit opens after four consecutive failed model attempts. While open, subsequent routing attempts skip that provider for 60 seconds. A successful call resets the failure streak and closes the circuit. The router continues to try other configured providers in its existing fallback order. If every configured route is temporarily circuit-open, the router returns HTTP 503 with a retry/diagnostic message.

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
