# Portal aperture geometry measurement

The portal aperture helper measures a single closed, axis-aligned rectangular boundary loop from a dedicated portal-aperture mesh whose vertices are already expressed in world-space metres. It counts triangle-edge incidence, rejects non-manifold edges, requires one closed degree-two boundary component, and checks that its vertices describe a rectangle in a vertical X-constant or Z-constant plane.

This is deliberately conservative. It does not discover holes in arbitrary wall meshes, distinguish an aperture loop from an unrelated outer boundary unless the caller supplies a dedicated aperture mesh, account for doors or moving obstructions, or prove clearance along an egress path. The caller must bind the geometry to the exact model revision and verified unit/frame transform. A measured opening is geometric evidence for human review, not an accessibility, evacuation, pressure-vessel, or safety certification.


## Spacecraft Design Studio integration

The imported-CAD spatial preflight now resolves every authored portal mesh path against the exact imported component hierarchy, applies the mesh's complete world transform through the verified metre sidecar path, and measures the dedicated aperture boundary. Portal clearance status uses measured width and height against the authored required-clearance thresholds. Missing or blocked aperture geometry leaves the preflight blocked; authored opening dimensions are retained only as manifest context and are not used as measured values.

This remains limited to dedicated, axis-aligned rectangular aperture meshes. It does not find openings in wall solids, handle rotated/non-rectangular openings, account for doors or moving obstructions, or prove an unobstructed egress route.
