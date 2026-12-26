# AETHER-WARP free Cloudflare edge hostname

This Worker is designed to expose the existing Vercel-hosted web frontend through the account's free workers.dev namespace.

- Worker name: app
- Account subdomain: aether-warp
- Expected hostname after deployment: https://app.aether-warp.workers.dev
- Fixed upstream: https://aether-warp.vercel.app
- Health check: /.well-known/aether-warp-edge

## Safety and deployment boundaries

- The upstream is fixed in code; requests cannot choose an arbitrary destination.
- The health route is local to the Worker and does not call the upstream.
- Upstream redirects to the Vercel origin are rewritten to the public Worker hostname.
- Upstream failures return a generic 502; internal exception details are not sent to visitors.
- Request and response bodies are streamed rather than buffered.
- Logs contain only the HTTP method and path, not query strings, authorization headers, cookies, prompts, or request bodies.
- Logs and traces are enabled with bounded trace sampling.
- No API keys or credentials are required for this static frontend proxy.

## Important limitation

The Vercel hostname currently serves the web frontend. The AETHER-WARP Express API, autonomous agent scheduler, and WebSocket server are not automatically hosted by a static Vercel frontend deployment. This Worker does not pretend those services are available. A separate backend origin and explicit routing/authentication review are required before the Worker can proxy API or WebSocket traffic.

## Deploy only after approval

From this directory, after installing Wrangler and authenticating the intended Cloudflare account:

    npx wrangler deploy --config wrangler.jsonc

The deployment will create or update the Worker and expose the hostname above. Do not deploy until the frontend-only limitation and backend routing plan have been reviewed. Committing these files does not deploy anything.