# Deterministic CAD hierarchy identity

The component manifest and imported-geometry preflight must resolve the same mesh even though each GLTF parse creates new Three.js object UUIDs.

## Path format

Each hierarchy segment is encoded as a JSON string name followed by its zero-based index in the parent's complete `children` array. Segments are joined with ` / `.

Example:

```text
"Propulsion"#0 / "Engine Cluster"#2 / "Nozzle"#1
"unnamed"#3 / "unnamed"#0
```

Including the sibling index distinguishes repeated names and gives unnamed nodes an address. The index counts every sibling, not only meshes, so the path describes the actual imported scene graph. The same GLB hierarchy parsed again has the same child order and therefore the same path, while per-parse UUIDs may differ.

## Fail-closed behaviour

- The manifest and evidence parse use the same `getCadHierarchyPath` helper.
- Both sides exclude effectively hidden meshes and meshes with empty world-space bounds.
- Missing paths remain missing/incomplete; code does not guess a nearby component.
- The path is stable only for the exact imported hierarchy/revision. Re-exporting or reordering scene nodes can change paths; the model SHA-256 binding remains the revision identity.
- This is a scene-graph locator, not a globally persistent part number or engineering identity.

## Validation boundary

Unit tests cover duplicate sibling names, unnamed groups/meshes, path uniqueness and clone/parse-style hierarchy stability. The path does not prove geometry correctness, CAD-kernel validity, material properties, manufacturability, structural integrity, clearance safety or flight readiness. Exact-head CI must pass before this increment is considered validated.
