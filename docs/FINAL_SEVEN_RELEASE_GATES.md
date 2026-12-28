# Final seven release gates — 27 December 2026

This is the release checklist for turning Aether Warp, Fleet Design Lab and Aegis-Yard into one engineering workspace. A gate is complete only when its acceptance evidence exists; a committed foundation is not the same as a completed end-to-end capability.

## 1. Geometry-based interior and spatial validation

**Status: integrated foundation; real-assembly validation and complete obstacle coverage remain open.**

- Added a SHA-256 model-bound spatial preflight manifest and resolver in `src/utils/spacecraftSpatialPreflight.ts`.
- Wired template export, manifest import, exact model-binding verification and results into `SpacecraftDesignStudio`.
- Exact component hierarchy paths are matched against the imported inventory; authored portal width/height is compared with a user-supplied required envelope.
- The result is blocked or ready for human review. Portal aperture measurements are derived from supported imported triangle boundaries; authored walkable envelopes are screened against obstacle triangles.
- Added a model-bound swept-corridor manifest workflow to `SpacecraftDesignStudio`: exact SHA-256 binding, deterministic hierarchy-path lookup, world-metre triangle extraction, straight-line spherical-body checks and explicit missing-obstacle reporting.
- Corridor outcomes are blocked, incomplete or clear-for-human-review. A clear result is not a navigation authorization and depends on a complete, correctly authored obstacle inventory.
- First-person navigation on imported assemblies remains disabled.

**Acceptance still open:** prove inventory completeness against source CAD/drawings; test on real spacecraft assemblies; add route orientation/turning and articulated-body swept-volume checks; independently review coordinate frames, geometry transformations and false-positive/false-negative behaviour.

## 2. Real spacecraft models and interior geometry

**Status: partial; source models and provenance required.**

- Six Aegis-Yard vessels are available as source-traceable records and envelope selections.
- The design studio explicitly states that selecting a vessel does not load a real 3D model.
- CAD import accepts GLB, STL and OBJ; STL/OBJ are normalized to GLB. Units remain unverified until matching FreeCAD metadata is verified.

**Acceptance:** import actual vessel assemblies, verify coordinate frame and SI units, bind FreeCAD source and GLB digest, and test deck/room geometry against source drawings.

## 3. Aegis-Yard runtime integration

**Status: partial; reusable fleet and planning capabilities are in the host.**

- Shared vessel schema, six-vessel adapter/catalogue, Aegis fleet selector and 4D/5D planning workbench are integrated.
- Full Aegis-Yard 3D, blueprint, 4D/5D and review workflows have not all been ported. Source repository remains preserved.

**Acceptance:** migrate modules individually, remove duplicate data contracts, prove feature parity and run cross-module create/open/edit/export tests.

## 4. Secure persistent workspace backend

**Status: database foundation exists; application authentication and data sync remain open.**

- Dedicated Supabase project is active and contains six engineering tables: projects, spacecraft models, blueprint sheets, annotations, engineering reviews and project activity.
- Added same-origin Supabase password sign-in, refresh, session inspection and sign-out endpoints. Tokens are validated server-side and stored only in `HttpOnly; SameSite=Strict` cookies, with `Secure` set for HTTPS. Passwords are never persisted or returned; sign-in errors are generic; login attempts are rate-limited.
- Added a browser sign-in gate behind `VITE_WORKSPACE_AUTH_ENABLED=true`. It restores/refreshes the session, submits sign-in, and signs out without exposing access/refresh tokens to page JavaScript.
- A server-side route/role authorization decision layer is wired into Express as opt-in middleware. Set `WORKSPACE_AUTH_ENFORCEMENT=true`, `AETHER_SUPABASE_URL`, `AETHER_SUPABASE_PUBLISHABLE_KEY` and `AETHER_PUBLIC_ORIGIN` to enforce the reviewed route matrix. With enforcement enabled, protected API routes require a fresh Supabase Auth bearer or HttpOnly session cookie; unknown routes fail closed; service-token routes retain their dedicated verifier.
- The `/ws/telemetry` upgrade is also protected under the same server flag and checks exact origin plus a fresh identity. Session cookies are automatically sent by same-origin browser connections.
- Both client and server flags remain disabled by default; the user must configure the preview environment and test an existing confirmed Supabase Auth account before activation. Authenticated project-owner row scoping and data sync remain open.
- All six tables have RLS enabled with authenticated-owner policies.
- Manual audit found redundant project-link predicates in annotation/review policies; corrected them to require the child row, sheet/model and parent project to share the same project ID.
- Manual privilege audit found anonymous `TRUNCATE`, `REFERENCES` and `TRIGGER` grants. Revoked all anonymous table privileges; restricted authenticated/service roles to SELECT/INSERT/UPDATE/DELETE; adjusted future public-schema table defaults.
- Remote migrations applied:
  - `20261227105220_enforce_same_project_links_for_child_records`
  - `20261227105309_revoke_excess_workspace_table_privileges`
- Post-migration SQL inspection confirmed no anonymous grants on the six tables and only CRUD privileges for authenticated/service roles. Supabase security/health checks report complete with no security findings.

**Acceptance:** add reproducible migration files to the repository, connect Supabase Auth in the app, test sign-in/session refresh/sign-out, owner isolation and cross-project denial, add private CAD storage with owner-scoped policies, and run authenticated browser tests. Do not put a secret/service-role key in browser code.

## 5. AI models, research and agent workflows

**Status: substantial framework exists; live model verification and full engineering-context workflow remain open.**

- Existing multi-provider model router, specialist agents, budgets, telemetry and evidence boundaries are retained.
- Catalogue entries are not treated as available solely because a key exists. Provider/model identity and live health need exact verification.
- AI must not replace deterministic calculations or claim warp/FTL feasibility.

**Acceptance:** verify each configured provider/model identifier, credential mapping, endpoint and structured-output capability; test bounded failover, budgets, citations, red-team review and AI access to shared project/vessel/CAD context.

## 6. Deployment and end-to-end device verification

**Status: not release-ready.**

- Integration branch and draft PR #3 contain the current work.
- Exact-head CI passed on `7b757be6d36b5aef57c54048da61dd2bf607f070` (run `52207725655`): TypeScript passed; 570 tests passed, 0 failed; Vite production build and Fleet Lab route smoke check passed. The build still emits a chunk-size advisory for the main JavaScript bundle. This verifies committed code, not production runtime or device acceptance. Production has not been changed.
- A fresh preview and mobile/device acceptance run have not been confirmed for this head.

**Acceptance:** successful Vercel preview for the exact branch head, route smoke tests, browser workflows, Android/Oppo A6x testing, desktop and responsive checks, runtime error review, then explicit approval before merge/deploy.

## 7. Security, performance and full regression

**Status: CI and database hardening improved; application-wide security gate remains open.**

- GitHub CI includes TypeScript validation, full test suite and Vite production build.
- Added conservative HTTP response headers (`nosniff`, frame denial, strict referrer policy, restrictive browser permissions), per-request trace IDs, API `no-store` caching and disabled Express fingerprinting. These are defence-in-depth only; they do not replace identity-backed API/WebSocket authorization.
- Corrected the realtime readiness probe so it checks whether the HTTP listener is actually listening rather than relying on the always-true `WebSocketServer.clients.size >= 0` expression.
- Latest exact-head CI: `7b757be6d36b5aef57c54048da61dd2bf607f070` (run `52207725655`), with TypeScript passing, 570/570 tests passing, and Vite production build plus Fleet Lab smoke check passing.
- Vite reports a main bundle chunk-size advisory; code splitting/performance optimization remains open.
- `server/workspaceAuthorization.ts` now resolves exact and parameterized API routes against the reviewed inventory and makes fail-closed Supabase Auth/role decisions. Tests cover unknown routes, missing configuration, invalid tokens, authenticated reads, operator/admin separation and service-token delegation.
- API and WebSocket enforcement is wired but opt-in and currently disabled. The browser login/session UI and HttpOnly cookie lifecycle are implemented but have not yet been configured against a live preview or verified with an actual Supabase user. Handlers do not yet apply project-owner scoping from the verified identity. This is not a completed identity-backed release gate.
- Supabase currently reports 13 informational unused-index notices; the six workspace tables are empty, so these are expected at this stage and are not a reason to drop indexes.

**Acceptance:** configure the preview-only Supabase Auth environment, verify login/refresh/logout and WebSocket flows with real test users, enable and test the Express/API/WebSocket middleware, bind project ownership to verified identities, add CORS/origin and rate-limit policy, upload validation, secret handling, dependency/security scans, cross-user and cross-project tests, accessibility/performance checks, and end-to-end regression.

## Current governance

- Work continues on `integration/aether-space-systems`; draft PR #3 remains open and unmerged.
- No production deployment, external submission or paid service change was performed.
- PayPal and OrbitForge remain out of scope.
- No Supabase service-role secret or other private credential is stored in the repository.
