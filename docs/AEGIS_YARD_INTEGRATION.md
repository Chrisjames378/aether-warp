# Aegis Yard → Aether Warp integration

Updated: 27 December 2026

## Integration decision

Aegis Yard is added as a linked engineering companion workspace. Its public source repository is https://github.com/Chrisjames378/Aegis-Yard and its existing application URL is https://aegis-yard.vercel.app.

This first increment deliberately links the applications and records a typed capability contract. It does not copy the full Aegis application into Aether Warp, deploy either application, or establish authenticated runtime data exchange.

## Capabilities identified in Aegis Yard

- Three.js spacecraft viewport with PBR studio lighting, orbit controls, component selection, inspection and analysis overlays.
- 4D build sequence and 5D cost/risk modelling.
- CAD import and validation, plus generated FreeCAD scripts.
- Orthographic and multi-panel blueprint workflows.
- Fleet data, hardpoints and engineering analysis utilities.
- Gemini SDK dependency in the Aegis application.

## Target engineering pipeline

1. **FreeCAD is authoritative** for parametric geometry, constraints, units, STEP/IGES exchange and source dimensions.
2. Export a GLB visual derivative for the browser viewer; retain the source CAD file and provenance.
3. Generate a versioned JSON sidecar containing SI units, dimensions, coordinate frame, source document identifier, export tool/version and SHA-256 digest of the exact GLB bytes.
4. Validate the GLB header, sidecar schema, digest and measured bounding box before presenting imported geometry as verified.
5. Use Three.js for 360-degree viewing, interior/cutaway inspection, exploded assemblies and selectable component metadata.
6. Keep Aegis Yard's 4D/5D schedules and analysis overlays as specialist modules behind normalized interfaces; never silently treat simulated FEA/thermal values as certified engineering results.

## AI advancement plan

- CAD specialist: convert reviewed natural-language requirements into constrained FreeCAD operations and explain the resulting feature tree.
- Geometry reviewer: compare source dimensions, sidecar values and imported GLB bounds; flag unit/frame mismatches.
- Systems engineer: reason over propulsion, power, thermal, structures, life support and interfaces using cited source data.
- 4D/5D planner: produce schedule/cost/risk scenarios with assumptions, uncertainty ranges and change-impact traces.
- Visual inspection agent: identify components from model metadata and guide users through exterior/interior inspection.
- Independent red-team reviewer: challenge unsupported physics, impossible assumptions, missing evidence and unsafe export operations.

All AI roles must use task-aware model routing, bounded context/tool budgets, structured outputs, offline regression benchmarks, source citations and human approval before modifying source CAD or promoting engineering claims. Do not route sensitive CAD or credentials to a provider without an explicit data policy and configured secret.

## Security and trust boundaries

- Do not copy Aegis Yard Firebase credentials, environment values, tokens or private user data into Aether Warp.
- Do not trust imported GLB/JSON content; enforce size limits, schema allowlists, digest verification and safe parser limits.
- Keep external workspace links read-only until a separately approved authenticated adapter exists.
- Preserve human review for CAD changes, engineering verification, external submissions and deployment.
- Distinguish concept geometry, analysis estimates and validated source-CAD measurements in the UI.

## Current implementation status

- Aegis Yard companion card added to the Aether Warp Integrations Hub with links to its app and source repository.
- Typed integration capability descriptor added.
- The Aether Warp Design Studio had a TypeScript failure because its nominal drawing constants were referenced but not declared. This increment defines the explicit 142 m × 36 m × 24 m concept envelope so the compiler can proceed. These values remain nominal concept dimensions, not Aegis-derived or certified dimensions.
- The integration card reports a linked companion, not a live data connector. Shared schemas, authenticated asset exchange, source-CAD import and automated parity tests remain future work.
