# AETHER WARP — Combined Space Systems Architecture

## Purpose

Unify the Aether Warp research platform and Aether Fleet Design Lab into one evidence-led conceptual spacecraft and mission engineering workspace. Preserve the two source projects and their provenance; integrate by modules rather than flattening or silently replacing either project.

## Current baseline observed

- `aether-warp`: TypeScript, React 19, Vite 8, Express, Three.js, WebSocket, Recharts and Google GenAI SDK. Existing app source includes a large `src/App.tsx` and a substantial `server.ts`.
- `Aether-Fleet-Design-Lab-`: standalone responsive static design lab with six-vessel catalogue, engineering reference register, local custom-design storage, a simplified mission-time calculator, vessel comparison and downloadable technical register.
- Fleet Lab explicitly labels AETHER-WARP propulsion/performance as theoretical/speculative and states that its current calculator is constant-speed arithmetic, not validated orbital mechanics or propulsion simulation.

## Integration strategy

Use `aether-warp` as the primary application shell and preserve Fleet Design Lab as a separately versioned module during migration. Keep the original Fleet Lab repository intact as the reference/rollback source.

### Product workspaces

1. **Mission Control** — mission briefs, objectives, constraints, assumptions, milestones and review status.
2. **Fleet & Vehicle Design** — six-vessel catalogue, custom concepts, configuration comparisons and versioned design records.
3. **Engineering Reference** — sourced values, units, confidence, owner, date, applicability and evidence links.
4. **Warp Research** — theoretical propulsion concepts isolated from demonstrated engineering; no unsupported performance claims.
5. **Mission Analysis** — transparent calculators with explicit assumptions, input validation, unit handling and reproducible outputs.
6. **AI Engineering Desk** — delegated research, document drafting, requirements traceability, test generation and review queues.
7. **Evidence & Export** — versioned technical registers, proposal packs, citations, change logs and PDF/CSV/JSON exports.

## AI model and workload architecture

Build a provider-neutral model gateway rather than hard-wiring a single model.

- **Coordinator**: decomposes user requests into bounded tasks and routes them to specialist agents.
- **Research agent**: gathers primary-source references and records citations, publication dates and confidence.
- **Systems engineering agent**: drafts requirements, interfaces, assumptions and verification matrices.
- **Fleet design agent**: compares vessel configurations and flags missing parameters.
- **Mission analysis agent**: runs deterministic calculations and reports equations, units and limitations.
- **Code/test agent**: proposes changes, writes tests and summarizes CI failures; changes remain reviewable.
- **Technical editor**: assembles audience-specific, source-linked documents.
- **Independent critic**: checks contradictions, unsupported claims, unit mismatches and evidence gaps.

Routing policy: use fast/low-cost models for classification, extraction and formatting; stronger reasoning models for systems trade studies and technical synthesis; deterministic code for calculations; human approval for external publication, deployment, spending, and irreversible changes. Record model/provider, prompt version, task budget, latency, token/cost estimates, outputs and review state. Add timeouts, retries with caps, idempotency, queue limits, fallback providers and redaction of secrets.

## Data and backend plan

Supabase is a proposed persistence layer, not yet provisioned or connected by this change. Start with a disposable development project or branch after confirming the intended project. Proposed entities:

- projects, missions, vehicles, vehicle_versions
- requirements, interfaces, assumptions, parameters
- sources, evidence_items, claims, claim_evidence
- analysis_runs, analysis_inputs, analysis_outputs
- agent_tasks, agent_runs, model_routes, review_decisions
- documents, document_versions, approvals, audit_events

Apply Row Level Security to every exposed table. Keep provider keys server-side. Use least-privilege policies, private storage buckets, signed downloads, audit trails and retention controls. Never expose service-role credentials to the browser.

## Verification and engineering quality gates

- Type-check, lint, unit tests, production build and dependency/security checks.
- Test deterministic calculations against known cases, dimensional consistency and boundary conditions.
- Validate import/export round trips and document provenance.
- Test authentication, authorization, RLS, storage access and audit events before real user data.
- Add end-to-end workflows for create design → compare → review → export.
- Treat browser rendering and synthetic data as UI tests, not proof of physical engineering performance.
- Do not claim flight readiness, propulsion validation, certification or operational capability without independent evidence.

## Deployment and governance

Use GitHub PRs and CI as the change-control system. Use Vercel preview deployments for review; production deployment requires an explicit release decision. Supabase schema changes require reviewed migrations and security-advisor checks. Notion holds the roadmap, decision log, evidence register and review actions. Keep secrets out of Git and documents.

## Immediate milestones

1. Baseline audit and safe integration branch.
2. Fleet module migration with source attribution and regression tests.
3. Unified navigation, data model and versioned design records.
4. AI orchestration, provider routing and bounded background jobs.
5. Supabase development persistence and RLS verification.
6. Mission analysis validation and evidence-linked technical exports.
7. Independent technical review and external proposal pack.

## Non-goals until validated

No claim of faster-than-light travel, warp-field feasibility, fusion performance, flight-ready propulsion, autonomous spacecraft safety, or mission feasibility. The current warp figures are hypotheses/concept targets only. Any numerical engineering claim must identify its source, assumptions, uncertainty and verification status.
