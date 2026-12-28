# Triangle-mesh geometry diagnostics

`src/utils/spacecraftTriangleGeometry.ts` adds a bounded deterministic measurement primitive for imported mesh geometry.

## Inputs and outputs

- Accepts indexed or non-indexed triangle data.
- Input positions must be finite world-space coordinates already expressed in metres, after the caller applies the mesh world transform.
- Caps input at 2,000,000 vertices and 4,000,000 triangles.
- Measures vertex/triangle counts, axis-aligned bounds, total triangle surface area, degenerate triangle count, and the fraction of surface area whose triangle normals are within the configured horizontal threshold of the Y axis.
- Default horizontal threshold is `abs(normal.y) >= 0.95`; the metric is orientation-only and does not classify a floor.

## Safety and interpretation

This primitive is not yet wired as a spacecraft walkability or collision gate. The caller must establish correct units, scale, coordinate frame and world transforms. It does not perform connected-component analysis, manifold/watertightness checks, floor continuity, obstacle intersection, swept-volume clearance, structural/load assessment, egress or accessibility validation. A near-horizontal area fraction is not evidence that a deck is continuous, level, load-bearing or safe to walk on.

The existing spatial preflight remains a hierarchy-reference and authored-envelope check. This new utility provides measured triangle metrics as a separate foundation; it does not upgrade any vessel or requirement to verified status.

## Tests

`tests/spacecraftTriangleGeometry.test.ts` covers indexed/non-indexed geometry, horizontal/vertical orientation, area and bounds, degenerate triangles, configurable threshold, malformed data, non-finite coordinates and invalid indices.

## Spatial preflight completeness gate

The metadata preflight now fails closed when the manifest omits all walkable-surface references, all obstacle mesh paths, or all portal-clearance records. An empty inventory is unknown coverage, not evidence that the spacecraft has no floors, obstacles or portals. Each omission is surfaced as a coverage issue and blocks the human-review-ready status. Populated references still require geometric validation; this completeness gate does not measure actual floor, obstacle or aperture geometry.

## Explicit CAD unit and world-transform conversion

`transformCadPositionsToMetres` provides a bounded conversion step for local CAD vertices. It requires an explicit declared unit (`m`, `cm`, `mm`, `in` or `ft`) and a finite, non-singular affine 4×4 world transform in column-major layout. Both local vertex coordinates and the matrix translation must use the same declared source unit; the helper applies the full affine transform and then converts the resulting coordinates to metres. Rotation and scale are applied by the matrix before unit conversion.

This helper does not discover or verify the correct source unit, identify a trustworthy coordinate frame, or prove that the supplied matrix includes every parent transform. It is not automatically wired into imported-mesh preflight; callers must obtain the unit declaration and world matrix from controlled CAD provenance.


## Composed CAD-to-metric analysis

`analyzeCadTriangleGeometry` now composes the explicit source-unit conversion and supplied column-major world transform with the triangle diagnostics in one call. It preserves indexed triangle topology, returns the transformed world-space metre coordinates alongside the measurements, and fails closed if either transform conversion or mesh analysis rejects the input.

This closes the utility-level gap between the two primitives; it does not yet wire the result into the imported-mesh UI or spatial preflight. The CAD caller must still bind the unit and transform to trusted source provenance and prove that the matrix includes the complete parent-transform chain. The returned metrics remain geometric diagnostics, not floor, collision, walkability or safety findings.


## Geometry-backed spatial preflight

The imported-model spatial preflight now requires a checksum-verified FreeCAD metadata sidecar declaring metres and the supported glTF Y-up, right-handed frame before measuring walkable meshes. It extracts each referenced mesh's local position/index buffers, applies that mesh's complete supplied Three.js world matrix through `analyzeCadTriangleGeometry`, and compares the resulting world-space metre bounds with the authored walkable bounds.

A walkable reference is blocked unless measured geometry exists, its bounds fit inside the authored envelope (20 mm screening tolerance), and its measured surface has nonzero area with at least 95% near-horizontal triangle area. The UI reports the measured area and horizontal fraction. This is only a conservative geometry screen: it does not establish floor continuity, slope suitability, structural support, collision clearance, accessibility, or safe navigation. Obstacles remain inventory-only and portal dimensions remain authored values; neither has a triangle-level collision/aperture test yet.


## Geometry-backed obstacle envelope screening

The spatial preflight now requires measured world-space bounds for every authored obstacle mesh. It compares each obstacle axis-aligned bounding box with the authored walkable-surface envelope boxes. A three-axis overlap is classified as `intersects-walkable-envelope` and blocks review readiness. Where horizontal projections overlap without a 3D envelope intersection, the preflight reports the vertical separation; obstacles with no horizontal overlap have no comparable floor gap. Missing obstacle geometry also blocks readiness.

This is deliberately a conservative AABB screen, not triangle-triangle collision detection, continuous free-space analysis, a swept human/robot body-volume test, or proof that an obstacle is safely mounted. Authored floor envelopes may be broader than the actual floor surface. A positive reported gap is not a safety clearance certification. Portal apertures remain authored dimensions and are still not measured from triangle geometry.
