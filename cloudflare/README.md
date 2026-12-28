# AETHER-WARP free Cloudflare edge hostname

**Live hostname:** https://app.aether-warp.workers.dev

- Worker name: `app`
- Account subdomain: `aether-warp`
- Fixed upstream: `https://aether-warp.vercel.app`
- Health check: `/.well-known/aether-warp-edge`
- Deployment: active on Cloudflare Workers (100% traffic to the current version)
- Observability: logs and traces enabled; query strings redacted in Worker observability.

## Verify the deployment

Open:

    https://app.aether-warp.workers.dev/.well-known/aether-warp-edge

Expected JSON:

    {"status":"ok","service":"AETHER-WARP edge","mode":"fixed-origin reverse proxy","upstream":"https://aether-warp.vercel.app"}

The homepage is served through the Worker and has been fetched successfully. See [DEPLOYMENT.md](./DEPLOYMENT.md) for the deployment record and checks.

## Security properties

- The upstream is a fixed HTTPS origin; requests cannot choose an arbitrary destination.
- The health route is local to the Worker and does not call the upstream.
- Client-supplied forwarding headers are stripped and trusted edge host/protocol values are set.
- Hop-by-hop headers, including headers nominated by `Connection`, are removed.
- Same-origin redirects back to Vercel are rewritten to the public Worker hostname.
- Responses receive HSTS, nosniff, referrer-policy, frame and permissions-policy headers.
- Upstream failures return a generic 502; internal exception details are not sent to visitors.
- Request and response bodies are streamed rather than buffered.
- Application error logs contain only method and path. Cloudflare observability is configured to redact query strings.
- No API keys or credentials are required for this frontend-only proxy.

## Important limitation

The Vercel hostname currently serves the web frontend. The AETHER-WARP Express API, autonomous agent scheduler, and WebSocket server are not automatically hosted by this frontend deployment. This Worker does not pretend those services are available. A separate backend origin and explicit routing/authentication review are required before the Worker can proxy API or WebSocket traffic.

## Deployment management

The Worker was deployed after explicit user approval on 27 December 2026. The deployment is managed in the connected Cloudflare account. For repeatable updates, keep `cloudflare/worker.ts` and the deployed module in sync, run the Cloudflare proxy tests, then deploy through the reviewed Cloudflare workflow. Never place provider keys or database secrets in the Worker source.
