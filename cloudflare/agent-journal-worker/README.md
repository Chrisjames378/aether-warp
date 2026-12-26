# Aether Warp Agent Journal Worker

This is a separately deployable Cloudflare Worker control-plane adapter. It is not imported into the Vercel/Express runtime.

## Contract

- `GET /v1/agent-cycle-journal`: authenticated read of the versioned snapshot.
- `POST /v1/agent-cycle-journal`: authenticated compare-and-swap write with JSON `{ "expectedRevision": 0, "journal": [] }`.
- A stale revision returns HTTP 409 and the current snapshot.
- The Worker routes every request to one fixed Durable Object identity; its SQLite-backed storage transaction commits journal and revision together.
- Authentication uses a server-side `JOURNAL_AUTH_TOKEN` secret (minimum 32 characters). Never expose it to browser code.
- Request size is capped at 64 KiB. No wildcard CORS, no browser-origin access, no prompt or provider payload storage.

## Vercel-side client

`server/cloudflareWorkerAgentCycleJournalStore.ts` is a server-only client implementing the versioned journal store contract. It:
- accepts only a bare HTTPS Worker origin and a 32-character minimum secret;
- sends the bearer token only from server-side code;
- disables caching, rejects redirects, applies a bounded request timeout and response-size limit;
- validates every returned checkpoint and compare-and-swap receipt;
- maps HTTP 409 to a normal stale-write result; and
- fails closed on network, authentication, schema or service errors. It never silently falls back to local JSON.

The client is deliberately not wired into `server.ts` yet. The existing cycle journal still uses local JSON persistence. Wiring requires an asynchronous persistence migration and a staging Worker URL/secret; neither is available or activated here. Do not put the token in `VITE_*` variables.

## Deploy gate

1. Verify the intended Cloudflare account and Worker permissions.
2. Install Wrangler in a controlled deployment environment.
3. Configure a high-entropy `JOURNAL_AUTH_TOKEN` secret using the secret manager; never commit it.
4. Review the SQLite Durable Object migration and deploy to a non-production environment first.
5. Test auth rejection, CAS conflicts, persistence after object restart, backup/recovery and request limits.
6. Configure the matching Vercel server-side secrets only after staging is approved.
7. Obtain explicit approval before production deployment or provisioning.

No Worker or namespace is deployed by this repository change. No secrets, provider calls, paid resources or production settings are changed.
