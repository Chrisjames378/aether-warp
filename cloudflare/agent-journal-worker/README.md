# Aether Warp Agent Journal Worker

This is a separately deployable Cloudflare Worker control-plane adapter. It is not imported into the Vercel/Express runtime.

## Contract

- `GET /v1/agent-cycle-journal`: authenticated read of the versioned snapshot.
- `POST /v1/agent-cycle-journal`: authenticated compare-and-swap write with JSON `{ "expectedRevision": 0, "journal": [] }`.
- A stale revision returns HTTP 409 and the current snapshot.
- The Worker routes every request to one fixed Durable Object identity; its SQLite-backed storage transaction commits journal and revision together.
- Authentication uses a server-side `JOURNAL_AUTH_TOKEN` secret (minimum 32 characters). Never expose it to browser code.
- Request size is capped at 64 KiB. No wildcard CORS, no browser-origin access, no prompt or provider payload storage.

## Deploy gate

1. Verify the intended Cloudflare account and Worker permissions.
2. Install Wrangler in a controlled deployment environment.
3. Configure a high-entropy `JOURNAL_AUTH_TOKEN` secret using the secret manager; never commit it.
4. Review the SQLite Durable Object migration and deploy to a non-production environment first.
5. Test auth rejection, CAS conflicts, persistence after object restart, backup/recovery and request limits.
6. Only then add a server-side Vercel secret and a backend adapter. Do not place the token in React/Vite variables.
7. Obtain explicit approval before production deployment or provisioning.

No Worker or namespace is deployed by this repository change. The runtime remains on local JSON persistence until a separately reviewed server-side integration is completed.
