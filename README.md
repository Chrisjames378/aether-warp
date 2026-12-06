# AETHER-WARP

AETHER-WARP is an experimental interstellar research and mission-planning workstation. It combines a React/TypeScript control interface, an Express API, WebSocket telemetry, scientific-data discovery, configurable AI research agents, and explicitly hypothetical spacecraft/warp-drive models.

> **Scientific status:** Warp-drive concepts represented in this application are theoretical research topics. The application's propulsion, energy, thermal, transit, confidence, and engineering values are illustrative model outputs—not validated engineering predictions, experimental results, or evidence that faster-than-light travel is achievable.

## Capabilities

- Interactive 3D starship and mission-control interface
- Parametric spacecraft mass, thermal, radiator, shielding, and communications estimates
- Clearly labelled hypothetical warp-metric telemetry
- Seven role-based research agents with configurable hybrid model routing
- Cost/budget tracking and operator-controlled research cycles
- NASA Exoplanet Archive TAP and arXiv discovery integrations
- Mission dossier, telemetry history, reports, and optional integrations
- Express API and WebSocket live telemetry

## Architecture

- **Web client:** React 19, TypeScript, Vite, Tailwind CSS 4, Three.js
- **Application server:** Express 4, Node.js, ws
- **AI providers:** configured through server-side environment variables; provider availability depends on valid credentials and provider status
- **Scientific sources:** NASA Exoplanet Archive TAP and arXiv public API
- **State:** currently persisted to a local JSON file by the server

The Express process and WebSocket endpoint require a persistent Node.js process. A static-only hosting target or conventional serverless function runtime cannot host this architecture unchanged. Use a persistent Node web service for the combined app, or deliberately split the static client and API/WebSocket service before adopting serverless hosting.

## Local development

Requirements: Node.js 20 or newer and npm.

```bash
npm install
cp .env.example .env
npm run dev
```

Open the local URL printed by Vite. Keep provider credentials only in the server environment; never put secrets in VITE_* variables or client-side source.

## Quality checks

```bash
npm run lint
npm test
npm run build
```

## Configuration

See .env.example for supported environment variable names. Use placeholder values locally and configure real secrets in the hosting provider's secret manager. Do not commit .env files, API keys, webhook secrets, or user data.

## Production readiness

Before production use:

1. Configure a persistent Node.js web service and durable storage for mission state.
2. Set explicit authentication and authorization for every state-changing API and WebSocket session.
3. Restrict CORS/origins, add request validation and rate limits, and protect outbound integrations against SSRF.
4. Move JSON-file persistence to a transactional database with migrations and backups.
5. Add provider timeouts, retries with backoff, per-provider spend limits, and global kill switches.
6. Run CI, dependency/security scans, API integration tests, and a staging acceptance test.
7. Verify health endpoints, WebSocket reconnect behaviour, restart recovery, and data durability before enabling production traffic.

This repository branch is an isolated readiness upgrade. It does not deploy production or change production infrastructure.
