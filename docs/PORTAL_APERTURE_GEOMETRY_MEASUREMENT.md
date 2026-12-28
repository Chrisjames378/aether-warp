# Portal aperture geometry measurement

The portal aperture helper measures a single closed, axis-aligned rectangular boundary loop from a dedicated portal-aperture mesh whose vertices are already expressed in world-space metres. It counts triangle-edge incidence, rejects non-manifold edges, requires one closed degree-two boundary component, and checks that its vertices describe a rectangle in a vertical X-constant or Z-constant plane.

This is deliberately conservative. It does not discover holes in arbitrary wall meshes, distinguish an aperture loop from an unrelated outer boundary unless the caller supplies a dedicated aperture mesh, account for doors or moving obstructions, or prove clearance along an egress path. The caller must bind the geometry to the exact model revision and verified unit/frame transform. A measured opening is geometric evidence for human review, not an accessibility, evacuation, pressure-vessel, or safety certification.
