# Aether Warp Integration Agent Roster

**Status:** Provider-agent registry and Integration Hub visibility implemented. External application-server adapters are not yet active, except for the separately gated Cloudflare AI Gateway OpenAI adapter.

## Agent architecture

Aether Warp keeps two distinct agent groups:

- **13 engineering specialists** perform mission research, design, deterministic engineering analysis, safety review and independent challenge.
- **15 integration agents** own provider-specific workflows across design, infrastructure, hosting, data, analytics, research, documentation, DNS and source control.

The integration agents are registered in `server/integrationAgents.ts` and exposed through `GET /api/integrations/status`. The Integration Hub displays each role, its capabilities, connection scope, health state and approval boundary.

The registry is a scoped agent catalogue, not a claim that all 15 services are already running as autonomous workers inside the app. ChatGPT connector availability does not transfer OAuth tokens or account permissions to the Aether Warp server. Each service requires its own approved runtime adapter and server-side credential flow before the app can call it directly.

## Registered integration agents

| Provider | Agent role | Primary responsibility |
| --- | --- | --- |
| Canva | Creative Production Agent | Brand-safe visual assets and creative exports |
| Figma | Product Design Agent | UI inspection, component mapping and design handoff |
| Railway | Runtime Infrastructure Agent | Services, workers and deployment diagnostics |
| Netlify | Static Hosting Agent | Site and build diagnostics |
| Vercel | Release Engineering Agent | Preview, build and release diagnostics |
| Render | Compute Operations Agent | Web services and background compute |
| Neon | PostgreSQL Data Agent | Isolated branches, schema and query planning |
| PostHog | Product Observability Agent | Product analytics and error triage |
| TinyFish | Web Research Agent | Public research and source extraction |
| Notion | Knowledge Management Agent | Roadmaps, decisions and documentation |
| Cloudflare | Edge and AI Gateway Agent | AI Gateway, Workers and edge security |
| DNS Inspector | Domain Verification Agent | Public DNS and hostname checks |
| Supabase | Application Data Agent | Postgres, Auth, Storage and RLS |
| GitHub | Build and Code Review Agent | Branches, pull requests and CI |
| Supermetrics Marketing Agent | Marketing Intelligence Agent | GA4 and marketing-channel analysis |

## Permission model

Until an adapter is implemented and verified, every integration agent is limited to assisted development through the connected ChatGPT tool session and to proposing work in the Aether Warp build. It does not receive credentials from the app server.

The catalogue records a provider-specific approval boundary. At minimum, approval is required before:

- production deployments, rollbacks, aliases, domain changes or environment-variable changes;
- database creation, migrations, data writes, authentication changes or credential rotation;
- DNS changes or domain registration;
- publishing, sharing, external form submissions, campaign changes or audience syncs;
- GitHub merges, releases or changes to repository protections;
- Cloudflare Worker deployment, Gateway credential activation, billing or production routing.

The 13 engineering specialists retain their existing role-scoped, read-only native tools, budget controls, independent critique and Fleet Safety Officer hold gate. Integration agents do not bypass those controls.

## Current account and project discovery — 25 December 2026

Read-only checks produced the following picture:

- **Vercel:** two Aether Warp-named projects are present. Vercel remains the existing application host; no new deployment was initiated.
- **Cloudflare:** the `aether-warp-core` AI Gateway exists. The `app` Worker is now deployed and enabled at https://app.aether-warp.workers.dev as a fixed-origin Vercel frontend proxy. AI Gateway app routing remains disabled and no Gateway token was activated.
- **Notion:** the existing combined Aether Warp / Fleet Engineering Roadmap page is available.
- **Figma:** the connected seat is View. Design inspection is possible; write access is not assumed.
- **Canva:** no Aether Warp design was found in the connected account search.
- **Netlify:** connected account, but no Aether Warp site was found.
- **Railway:** one existing project was found, but it was not identified as Aether Warp; it was not modified.
- **Render:** a workspace is visible, but no workspace was selected for changes and no Aether Warp service was verified.
- **Neon:** no Aether Warp project was found in the searched personal organization.
- **Supabase:** existing projects are present, but none was identified as an Aether Warp database. All were left untouched; no existing project was reused.
- **DNS Inspector:** `aether-warp.nz` returned “domain does not exist”; no DNS records or registration were changed.
- **Supermetrics:** Google Analytics 4 source authentication is present. This is not an Aether Warp server-side adapter.
- **PostHog:** target project identity has not been verified for Aether Warp; no analytics data or project settings were changed.
- **TinyFish:** connector is available for assisted research; no Aether Warp runtime key or browser worker is configured.
- **GitHub:** Aether Warp changes remain on `integration/aether-space-systems` in draft PR #3.

These are discovery results, not a claim that the application has live runtime access to those services.

## Near-real-time status and future runtime

The Integration Hub now refreshes `GET /api/integrations/status` every 30 seconds while the panel is open, and skips refreshes while the browser tab is hidden. This keeps app-side configuration and registry state current. It is **not** a live health probe of all external accounts; a provider remains unverified until its server-side adapter performs an authenticated probe.

For actual persistent, real-time agent execution, the preferred next architecture is a separate Cloudflare Agents SDK control plane alongside the existing Vercel-hosted application:

- Durable Objects for per-agent identity, persistent state and live client synchronization.
- Agent Workflows for durable multi-step integration jobs and human approval pauses.
- Queues for bounded background work and retry handling.
- Cloudflare AI Gateway for model request control and telemetry, keeping provider credentials separate from Gateway authentication.
- A single Integration Coordinator with the 15 provider-specific adapters, rather than 15 separately deployed Worker services.

The current React/Express application remains the user-facing control panel. This is an architecture target only: the connected Cloudflare account currently has no Aether Warp Worker deployment, no Gateway token is activated for app routing, and no provider OAuth/API credentials have been copied into the application. A dedicated Worker project, secrets, provider scopes and deployment approval are required before agents can execute autonomously.

## Runtime integration sequence

1. Confirm the target account, project, workspace and environment for the provider.
2. Select the minimum required OAuth scopes or API permissions.
3. Store credentials only in the chosen server-side secret manager; never in source code, browser bundles or model prompts.
4. Implement a provider adapter with strict input/output schemas, timeouts, bounded retries, idempotency where needed and secret-safe errors.
5. Add a read-only health probe and integration tests before enabling any write operation.
6. Route agent requests through role allowlists, aggregate budgets, audit metadata and explicit human approval for consequential actions.
7. Verify the exact deployment and observe real runtime telemetry before calling the integration healthy.

## Platform and data decisions still open

- Keep Vercel as the current host until an explicit migration decision is made. Railway, Netlify and Render are not additional production targets by default.
- Cloudflare Gateway is a model-routing layer, not an application deployment. Its existing OpenAI adapter remains separately gated; other providers are not automatically routed through it.
- Choose one dedicated Aether Warp data environment before persistence work. Neon and Supabase are alternatives to evaluate, not databases to connect simultaneously. Do not reuse another application's projects.
- The requested `aether-warp.nz` hostname is not registered/resolving in the latest DNS check. Do not attach or purchase it without confirming ownership and approval.

## Validation

The integration-agent registry, status API and Integration Hub UI are covered by GitHub Actions run [51764875565](https://github.com/Chrisjames378/aether-warp/actions/runs/51764875565) on the integration branch:

- TypeScript validation passed.
- Full test suite: **214 passed, 0 failed**.
- Vite production build passed.

A follow-up build optimisation added Rolldown `maxSize: 400 * 1024` splitting for Three.js and chart vendor groups. Exact GitHub Actions run [51765090348](https://github.com/Chrisjames378/aether-warp/actions/runs/51765090348) passed TypeScript validation, **214 tests / 0 failures**, and Vite production build. The largest emitted JavaScript chunk is now approximately 374.5 kB (Three.js); the former >500 kB warning is gone. Fresh Vercel preview deployment remains constrained by the account's deployment-rate limit.

No merge, production deployment, external provider credential activation, database mutation, DNS change, paid inference or domain purchase was performed.


## Cloudflare frontend edge deployment (27 December 2026)

- Deployed and enabled the free `app.aether-warp.workers.dev` hostname after explicit user approval.
- Live health route and homepage were fetched successfully.
- Worker forwards only to the fixed HTTPS Vercel frontend origin, strips spoofed forwarding and hop-by-hop headers, rewrites same-origin redirects, and adds security response headers.
- Worker logs and traces are enabled; query strings are redacted.
- This is frontend edge delivery only. It does not host the Express API, agent scheduler, WebSocket backend or AI providers.
- Deployment record: [cloudflare/DEPLOYMENT.md](../cloudflare/DEPLOYMENT.md).
