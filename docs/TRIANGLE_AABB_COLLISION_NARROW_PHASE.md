# Triangle-to-envelope collision narrow phase

This utility adds a bounded triangle-versus-axis-aligned-box separating-axis test (SAT). It supports indexed and non-indexed meshes, validates finite world-space metre coordinates and index ranges, and checks all triangles until an intersection is found. The test covers a triangle crossing a box, a triangle whose broad bounds overlap while the triangle itself misses, indexed and non-indexed meshes, and malformed indices.

This is a narrow-phase primitive for a future obstacle/floor-envelope pipeline. It is not yet wired into the Spacecraft Design Studio preflight. It does not calculate distance to a surface, detect mesh-mesh collision, test swept movement, build navigable free space, or establish human clearance, accessibility, structural safety, or egress compliance. Callers must supply exact-revision geometry already transformed into the same world-space metre frame as the box.
