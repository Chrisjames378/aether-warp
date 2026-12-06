# PayPal Subscription Creation Module

The server-side PayPal subscription creator is implemented in `server/paypalSubscriptions.ts`.

It:
- accepts only the fixed plan keys `explorer`, `commander`, and `enterprise`;
- resolves the actual PayPal plan ID exclusively from server-side environment configuration;
- requires an opaque internal account reference and a bounded PayPal idempotency request ID;
- sends `PayPal-Request-Id` to protect retries from creating duplicate subscriptions;
- pins return/cancel URLs to the configured HTTPS application origin;
- validates that the returned approval link is on the official live or sandbox PayPal host;
- caches OAuth tokens in process and uses a bounded request timeout.

## Required configuration

Set the plan IDs after creating the matching products/plans in PayPal:

- `PAYPAL_PLAN_EXPLORER`
- `PAYPAL_PLAN_COMMANDER`
- `PAYPAL_PLAN_ENTERPRISE`

Use sandbox plan IDs with `PAYPAL_API_BASE_URL=https://api-m.sandbox.paypal.com` and live plan IDs only with the live API host.

## Integration gate

This module deliberately does not expose a public checkout route yet. The current server does not have a verified authenticated-account identity/session layer. A route that accepts an account ID from an unauthenticated browser would allow one customer to create or associate subscriptions against another account. Before wiring checkout into HTTP/UI, implement and verify authentication, derive the opaque account reference from the server-validated session, persist the pending subscription against that account, and only then return the approval URL.

A successful subscription-creation response is not proof of payment or active entitlement. Grant access only after the verified webhook lifecycle and durable reconciliation confirm the subscription state. Sandbox end-to-end testing remains required.
