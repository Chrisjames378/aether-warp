# AETHER-WARP Billing Readiness

## Decision

Keep PayPal as the intended payment provider for paid AETHER-WARP plans. Do not remove the integration. Billing must remain optional: the core application and local development must still run when PayPal credentials are absent.

## Implemented on the production-readiness branch

- PayPal REST OAuth access-token retrieval and short-lived in-process token caching.
- Official PayPal webhook-signature verification through the PayPal verification API.
- Fail-closed behavior when credentials, transmission headers, or a successful verification response are missing.
- Bounded per-client webhook rate limiting.
- Bounded process-local duplicate-event detection.
- Verified subscription lifecycle events update the local active-subscription state.
- Unit tests cover verifier behavior, token reuse, event deduplication, and rate limiting.

## Not yet implemented or production-ready

- Hosted PayPal subscription checkout / subscription creation endpoint.
- Server-side mapping from authenticated application accounts to PayPal subscription IDs.
- Durable subscription and webhook-event storage with database uniqueness constraints.
- Authoritative entitlement checks on protected product/API operations.
- Handling and testing of the complete lifecycle, including payment failure, suspension, cancellation, expiry, and reactivation.
- Sandbox end-to-end checkout and webhook tests.
- Reconciliation for missed, delayed, or out-of-order webhook events.

A verified webhook receiver is not a checkout system. The current integration must not be described as accepting live payments or enforcing paid-plan access until the outstanding items above are implemented and tested.

## Safe rollout sequence

1. Define the commercial plans, currency, billing interval, trial policy, and entitlements.
2. Create matching PayPal products/plans in the PayPal sandbox and store their plan IDs as server-side configuration.
3. Implement authenticated subscription creation and account-to-subscription ownership checks.
4. Add durable storage and atomic event idempotency before multi-instance deployment.
5. Make entitlement changes only from verified, persisted PayPal events; support reconciliation and out-of-order events.
6. Run sandbox checkout, renewal, cancellation, suspension, failed-payment, replay, and signature-failure tests.
7. Configure live PayPal credentials and webhook only after explicit production approval.

## Safety constraints

- Never commit PayPal client secrets or expose them to browser code.
- Keep live and sandbox credentials and plan IDs separate.
- Do not grant entitlements from a browser redirect or unverified client payload.
- Do not treat process-local caches or JSON state as durable multi-instance billing storage.
- Do not merge this branch or deploy to production without explicit approval.
