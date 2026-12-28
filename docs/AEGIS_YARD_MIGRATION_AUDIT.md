# Aegis-Yard Migration Audit

Updated: 27 December 2026
Source inspected: `Chrisjames378/Aegis-Yard` default branch `main`.

## Verified source capabilities

Aegis-Yard contains 52 tracked files and is a React + TypeScript + Vite application with a Three.js spacecraft environment. Its primary workspaces are:

- `SpacecraftViewport`: interactive Three.js vessel viewport, orbit controls, component/deck inspection, simulation overlays and model export.
- `ImportCadView`: GLB/glTF, STL and OBJ import, geometry inspection, metadata sidecars, FreeCAD/Blender script generation and transform options.
- `BlueprintsView` and `BlueprintVesselSvg`: orthographic and multi-panel blueprint views, deck drawings and drawing verification.
- `Modeling4d5dView` and `utils/modeling4d5d.ts`: build sequence, schedule progress, cost, mass and risk estimates.
- `FlightSimView` and `utils/orbitalSim.ts`: flight/transit simulation.
- `VerificationView`: verification matrix and evidence records.
- `FleetView`, `DesignCanvasView`, `AiEngineerDrawer`, `CommandPalette` and `UserManualView`: fleet operations, design canvas, AI engineering support, navigation and documentation.
- `utils/cadValidator.ts`, `shipPhysics.ts`, `costEconomics.ts`, `hardpoints.ts`, `modeling4d5d.ts`, `exportGlb.ts`: reusable domain logic.

## Host overlap and reuse strategy

Aether-Warp already has:
- `SpacecraftDesignStudio` with Three.js orbit inspection, imported CAD, component isolation, cutaways, exploded/section views, interior metadata and route validation.
- `spacecraftCad.ts` and `spacecraftInterior.ts` with geometry validation, CAD evidence review, model digest, topology/overlap/clearance checks, orthographic projections and interior navigation safeguards.
- `StarshipViewport`, `SpacecraftSystemsModal`, a canonical six-vessel Fleet Lab registry, and a production build smoke gate.
- Existing AI model routing, specialist agents, mission/space-science context and evidence policy.

Do not copy duplicate viewport or CAD features blindly. Compare behavior and tests first; migrate missing capabilities and improve host implementations where they are stronger. Preserve provenance and avoid creating two competing vessel records.

## Dependency and security boundaries

Aegis-Yard package currently declares React 19, Three.js 0.188, Firebase 13.5.1 and `@google/genai` 2.4.0. Aether-Warp already has React 19, Three.js 0.187 and `@google/genai` 3.7.0. Resolve API compatibility against the host lockfile; do not copy Aegis package/lock files wholesale or downgrade host dependencies.

Aegis-Yard includes Firebase Authentication and Firestore persistence:
- `src/firebase.ts`
- `firebase-applet-config.json`
- `firestore.rules`

The Firestore rules include default-deny plus owner-scoped user data validation. Do not copy the Firebase app configuration, duplicate authentication flow, or Firestore rules into Aether-Warp as an assumed shared identity system. A unified login and data ownership model must be selected and tested first. Keep Aegis-specific cloud persistence disabled in the integrated host until that decision is implemented.

The Aegis server exposes bot, fleet and AI routes. Do not mount its Express server alongside the Aether-Warp server without route namespace, authentication, ownership, rate-limit and WebSocket review. Migrate reusable deterministic utilities and UI modules first; port AI endpoints only after the shared session and agent authorization model is ready.

## Migration sequence

1. Define the shared project/vessel/artifact/evidence contract and SI-unit/coordinate-frame rules.
2. Build a source adapter for Aegis vessel records; preserve source IDs and explicit evidence classification.
3. Compare Aegis CAD import/validation with the host CAD pipeline; merge only missing tested capabilities.
4. Bring 4D/5D schedule-cost-risk analysis into the host engineering workspace, clearly labelling estimates and assumptions.
5. Integrate verification/evidence records with the host evidence policy and traceability IDs.
6. Integrate flight simulation only after reconciling physics assumptions and units; keep simulated values visibly separate from measured/derived evidence.
7. Migrate AI engineer workflows into the host agent router with role allowlists, budgets, provenance and human approval. Do not copy a second provider-key system.
8. Add cross-module tests: Fleet Lab vessel -> Aegis adapter -> CAD asset -> blueprint -> 4D/5D analysis -> evidence export.
9. Remove companion links only after host functionality and regression parity are verified.

## Shared vessel contract added

- Added `src/shared/engineeringWorkspace.ts` with schema-v1 `EngineeringVesselRecord`, explicit source-module/source-ID provenance, SI dimensions, evidence classification, and an Aegis-Yard adapter.
- The adapter converts Aegis mass values from tonnes to kilograms deterministically, preserves the dry/propellant/payload breakdown, and requires an explicit evidence class rather than treating the Aegis design status as proof.
- Added `src/shared/aegisYardFleet.ts` with a compact source-traceable import of all six Aegis vessels (Kestrel, Meridian, Helios, Boreal, Valence and Vesper). Original design-maturity labels are preserved, but all six remain `hypothesis` until independent evidence is attached and reviewed. Detailed decks/components and full 3D models remain in the source repository pending their module migrations.
- Added `AegisFleetCatalogue` to the Aether-Warp console toolbar. The panel presents the six imported vessels, SI dimensions, mass breakdown, crew and explicit evidence boundary inside the host application.
- Runtime validation checks stable identifiers, positive dimensions, finite non-negative mass, consistent mass breakdown totals, crew counts, and evidence class. Regression tests live in `tests/engineeringWorkspace.test.ts`.

## Current integration status

- Aegis-Yard remains a separate source repository; its capabilities are inventoried but not yet runtime-merged.
- No Firebase project, Firestore database, auth provider, Aegis environment secret or external service was modified.
- No Aegis code has been copied into the production branch.
- Engineering outputs remain conceptual/simulated unless independently validated; AI-generated suggestions are advisory, not certification or sign-off.
