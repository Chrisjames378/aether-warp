# Swept corridor manifest and evaluation

This adds a model-revision-bound route manifest with an explicit mathematical coordinate frame: stable frame ID, finite origin in world metres, three unit axis vectors expressed in the obstacle geometry's world basis, handedness and metre units. The axes must be unit length, mutually orthogonal and consistent with the declared handedness.

Route endpoints are expressed in the declared frame. The evaluator now transforms both endpoints using the frame origin and basis before testing against obstacle meshes. This avoids treating coordinates from a translated or rotated frame as if they were already world coordinates. Obstacle mesh vertices must already be transformed into the same world-metre basis by the caller; this module does not apply or independently verify imported CAD object transforms.

The model binding is exact filename, byte count and SHA-256; callers must verify it against the imported CAD artifact before evaluation. Every route supplies a spherical body radius, optional sample spacing and a non-empty list of exact obstacle hierarchy paths.

The evaluator reports blocked, incomplete (missing geometry), or clear-for-human-review. A clear-for-human-review result is not a safety approval. It assumes the obstacle inventory is complete and all geometry is correctly transformed into the same verified metre coordinate frame. It covers only straight-line translation of a sphere against static triangles. Turns, articulated/ellipsoidal bodies, crew posture, moving obstacles, uncertainty, deformation, tolerances, emergency egress and accessibility remain out of scope. This module is not yet wired into the spacecraft UI.
