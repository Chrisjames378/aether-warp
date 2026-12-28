# Swept corridor manifest and evaluation

This adds a model-revision-bound route manifest. Every route supplies explicit world-space metre endpoints, a spherical body radius, optional sample spacing and a non-empty list of exact obstacle hierarchy paths. The evaluator calls the bounded conservative swept-sphere/triangle helper for each obstacle and reports blocked, incomplete (missing geometry), or clear-for-human-review.

The manifest validates unique route IDs, exact obstacle paths, finite coordinates and positive dimensions. The model binding is exact filename, byte count and SHA-256; callers must verify it against the imported CAD artifact before evaluation.

A clear-for-human-review result is not a safety approval. It assumes the obstacle inventory is complete and all geometry is correctly transformed into the same verified metre coordinate frame. It covers only straight-line translation of a sphere against static triangles. Turns, articulated/ellipsoidal bodies, crew posture, moving obstacles, uncertainty, deformation, tolerances, emergency egress and accessibility remain out of scope. This module is not yet wired into the spacecraft UI.
