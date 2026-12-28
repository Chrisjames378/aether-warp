# Swept-sphere corridor clearance primitive

`checkSweptSphereAgainstMesh` checks a straight-line movement segment for a spherical body against static triangle geometry in world-space metres. It uses point-to-triangle distance at evenly spaced centre samples. The tested radius is inflated by half the sample spacing along the path, so the continuous segment is conservatively covered between samples; this can produce false positives but is designed not to miss an intersection between samples under static, exact input geometry.

The implementation handles degenerate/collinear/zero-area triangles with a point-to-segment fallback. It validates all referenced triangle indices and finite vertex coordinates before evaluation, including triangles after an early collision candidate. The result reports the minimum distance among pairs actually evaluated; early collision exit means this is not necessarily the global minimum over the entire mesh.

Work is bounded by individual limits (2 million vertices, 1 million triangles, 100,000 path segments) and a combined maximum of 5,000,000 sample-centre/triangle pairs. The combined cap prevents individually legal inputs from multiplying into an unbounded CPU workload.

Limitations: straight path only; spherical body only; static triangles only; no rotation, articulated body, acceleration, moving obstacles, uncertainty, surface roughness, tolerance stack, human posture, accessibility, emergency egress, or validated spacecraft clearance. A non-intersection result is only as reliable as the supplied exact-revision geometry, coordinate transform, units and complete obstacle inventory. This helper is not yet integrated into the UI or preflight manifest.
