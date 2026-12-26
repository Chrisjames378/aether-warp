# Model Call Telemetry

The router records bounded operational metadata for every successful or failed call made through `invokeSingleModel`.

## Read-only endpoint

Set `MODEL_CALL_TELEMETRY_TOKEN` to a unique server-side secret with at least 32 characters. The endpoint is disabled (404) if the secret is absent or too short.

- `GET /api/model-call-telemetry?limit=100`
- Send `Authorization: Bearer <token>`.
- Responses use `Cache-Control: no-store`.
- The requested limit is bounded to 0–500 events.

## Recorded fields

Successful calls include model/provider identifiers, status, latency, token counts, usage provenance, estimated USD cost and the pricing basis when available. Calls within one provider-fallback request share a generated `requestId`, allowing failed attempts and the eventual successful route to be grouped without retaining prompts or responses. Calls made outside fallback routing may not have a request ID. Input/output token counts are labelled provider-reported only when both are supplied by the provider adapter. Otherwise token totals are marked estimated or unavailable.

The `estimatedCostUsd` field is always an application estimate, not a provider invoice or confirmed charge. Failure events contain only a bounded error class; raw error messages are deliberately excluded.

Prompts, system instructions, responses, citations, tool arguments/results, credentials and user content are not recorded.

## Retention and limitations

Events are held in process memory, capped at 500, and older events are dropped with a counter. Data is lost on restart or process replacement. This is not durable audit storage, billing reconciliation, automatic quality grading or a provider health guarantee. Persistent storage requires a separately approved database decision.
