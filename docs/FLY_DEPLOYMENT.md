# AETHER-WARP — Fly.io deployment

## Target

The isolated deployment target is the Fly.io app `aether-warp-staging-chrisjames378` in Sydney (`syd`), close to New Zealand. It runs the existing Express + WebSocket server as a persistent Node.js process.

The deployment is intentionally configured as a **single Machine with one attached volume**. The current application stores mission state in local JSON files; Fly Volumes are local to a Machine and are not a shared multi-writer database. Do not scale this configuration above one Machine or enable a second region until state has moved to a transactional shared database.

## Included configuration

- Multi-stage Node 22 Docker image.
- Container build runs TypeScript checks, unit tests and the Vite production build.
- Persistent state and dossier directory: `/data`.
- Fly Volume mount: `aether_warp_data:/data`.
- HTTPS enforced by Fly Proxy.
- HTTP health check: `GET /health`.
- Machine remains running because the app runs a WebSocket heartbeat and scheduled background research cycles.
- Secrets are supplied at runtime and are not baked into the image.

## First-time staging setup

Install `flyctl`, sign in, and run these commands from the repository root:

```sh
fly auth login
fly apps create aether-warp-staging-chrisjames378
fly volumes create aether_warp_data --region syd --size 1
```

If the app name is already taken, choose a unique Fly app name and update the `app` value in `fly.toml` before continuing.

Configure required secrets with Fly's secret manager. Never commit real values:

```sh
fly secrets set OPENAI_API_KEY="..." AI_FLEET_HEALTH_TOKEN="..."
```

Set optional integrations only when they are intentionally configured. Keep PayPal sandbox credentials and sandbox plan IDs separate from live credentials. Set `APP_URL` to the final HTTPS `.fly.dev` origin after the app has been created.

Inspect configuration and volume attachment before deploying:

```sh
fly config validate
fly volumes list
fly secrets list
```

After the security and staging gates below are satisfied:

```sh
fly deploy
fly status
fly checks list
fly logs
```

Verify both `https://<app-name>.fly.dev/health` and `https://<app-name>.fly.dev/api/system/readiness`. Then test WebSocket reconnect, state persistence across a Machine restart, and the configured provider integrations.

## Mandatory gates before public staging traffic

**Do not deploy this branch to a publicly reachable Fly app yet.** CI success and a valid container do not make the current API safe for untrusted public traffic.

The application still needs:
1. Authentication and authorization for mission configuration, science mutations, outreach dispatch, and all other state-changing endpoints.
2. Authenticated WebSocket access and origin validation.
3. Durable database-backed subscription ownership, webhook event idempotency, and entitlements before enabling checkout or paid access.
4. Security review of outbound integrations and request validation.
5. A tested backup and restore procedure for the mounted volume.

The Fly configuration is a staging foundation, not production approval. Do not put live PayPal credentials or customer data into this staging app. No Fly app, volume, secret, or deployment is created by committing these files.
