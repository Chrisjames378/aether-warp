# Cloudflare Workers deployment record

## Live deployment

- Public hostname: https://app.aether-warp.workers.dev
- Health endpoint: https://app.aether-warp.workers.dev/.well-known/aether-warp-edge
- Worker: `app`
- Account Workers namespace: `aether-warp`
- Origin: `https://aether-warp.vercel.app`
- Deployment version: `fd985c69-238f-43aa-8fa0-4473c17fc402`
- Deployment ID: `2be423ec-4900-4746-a8d8-aa9e60dfdc38`
- Traffic allocation: 100%
- Deployment date: 27 December 2026 (UTC)
- User approved deployment in the project conversation.

## Verification performed

- Cloudflare API confirms the Worker is deployed and assigned 100% of traffic.
- Cloudflare API confirms the `workers.dev` hostname is enabled for this Worker.
- Live fetch of the health endpoint returned HTTP-success content:
  `{"status":"ok","service":"AETHER-WARP edge","mode":"fixed-origin reverse proxy","upstream":"https://aether-warp.vercel.app"}`
- Live fetch of the root URL returned the AETHER-WARP Interstellar R&D Control homepage.
- Cloudflare Worker logs and traces are enabled. Query strings are redacted in observability settings.
- Response headers include HSTS, nosniff, referrer-policy, frame policy and permissions policy.

## Scope and known limitations

This is a fixed-origin reverse proxy for the existing Vercel frontend. It is not a migration of the Express API, autonomous scheduler, WebSocket service or model providers to Cloudflare. Those services require separate reachable origins, authentication design, and end-to-end verification.

The Vercel project is still not marked live/production in the account metadata; its newest deployment is a READY preview. The Worker successfully fetches the existing Vercel frontend origin, but this does not mean the branch has been merged or the Vercel production target has been promoted.

No Supabase project was identified as belonging to Aether Warp. Existing Supabase projects belong to other workloads and were left unchanged. Do not connect or modify them as a substitute for a dedicated Aether Warp data project.

## Follow-up

1. Add a dedicated Aether Warp Supabase project only after the intended organization and any quoted costs are confirmed.
2. Build and test a real backend origin for the Express API, scheduler and WebSocket services before routing those paths through this Worker.
3. Keep Cloudflare AI Gateway and provider inference separately disabled until credential scopes, spend limits and adapter tests are approved.
4. Add live synthetic checks for the health route, homepage, redirect behavior and response security headers.
