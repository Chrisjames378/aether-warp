# Swept-sphere corridor clearance primitive

`checkSweptSphereAgainstMesh` checks a straight-line movement segment for a spherical body against static triangle geometry in world-space metres. It uses point-to-triangle distance at evenly spaced centre samples. The tested radius is inflated by half the sample spacing along the path, so the continuous segment is conservatively covered between samples; this can produce false positives but is designed not to miss an intersection between samples under static, exact input geometry.

The primitive bounds vertex count, triangle count and sample count. It rejects malformed geometry and non-positive radius/spacing. It returns an intersection flag, sample count, conservative tested radius and minimum sampled distance.

Limitations: straight path only; spherical body only; static triangles only; no rotation, articulated body, acceleration, moving obstacles, uncertainty, surface roughness, tolerance stack, human posture, accessibility, emergency egress, or validated spacecraft clearance. A non-intersection result is only as reliable as the supplied exact-revision geometry, coordinate transform, units and obstacle inventory. This helper is not yet integrated into the UI or preflight manifest.
