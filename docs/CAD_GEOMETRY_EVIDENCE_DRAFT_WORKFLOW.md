# CAD geometry evidence draft export

## Workflow

After importing a supported GLB/STL/OBJ model, selecting its Aegis vessel and validating a completed provenance sidecar, the Spacecraft Design Studio can export a local JSON geometry-evidence draft.

The draft is bound to:
- canonical Aegis vessel ID and name;
- exact normalized GLB filename, byte count and SHA-256;
- CAD revision identifier;
- explicitly declared units and coordinate-frame metadata;
- geometry screening counts and findings from the current imported model;
- component inventory IDs, names, hierarchy paths, vertex counts and triangle counts.

The draft proposes two traceability destinations only: the vessel's `geometry` and `cad-revision` requirement shells. Each candidate is explicitly marked `awaiting-human-review`. The existing requirement register remains unchanged: all 84 requirements stay `needs-evidence`, with zero verified.

## Fail-closed checks

Export is blocked unless the vessel association is provenance-matched, the artifact digest/name/byte count still match the imported model, units are explicit (not `unknown`), the declared coordinate frame has known handedness, and geometry metrics/component inventory are structurally valid.

## Interpretation limits

This is a local draft export, not persistent evidence storage, a signed record or an authenticated engineering review. It does not verify the native FreeCAD solid, export fidelity, physical interpretation of declared units, datum correctness, topology suitability, exact solid collisions, mass properties, material properties, functional component identity, manufacturability, structural strength or flight readiness.

The geometry screen reports mesh topology and envelope-overlap heuristics only. Surface centroid is not centre of mass. Enclosed mesh volume is not spacecraft mass. No mass requirement candidate is generated because no verified material density or component mass data are available.

No evidence is written to Supabase and no requirement status is changed. Independent human review and the authenticated, durable evidence workflow remain future release gates.
