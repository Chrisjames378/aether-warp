# Interactive CAD-to-vessel provenance workflow

## What changed

The Spacecraft Design Studio now includes a CAD revision-to-Aegis vessel association panel. It appears after a supported model has been imported and an Aegis vessel is selected.

The panel can generate a JSON sidecar template for the exact normalized GLB currently loaded in the viewer. The template records the selected canonical vessel ID, artifact filename, byte count and SHA-256 digest. The author must complete the revision, source application/version, export timestamp, units, author/system and coordinate-frame declaration from the controlled FreeCAD source.

When a completed sidecar is uploaded, the browser recomputes the current model digest and compares it with the sidecar. The shared association validator also checks that the manifest model ID matches the selected vessel, that the artifact metadata matches, and that coordinate-frame declarations are present and bounded. Results are cleared whenever the loaded model or selected vessel changes so a previous pass cannot be mistaken for the current artifact.

## Supported intake boundary

The viewer currently accepts GLB, STL and OBJ (maximum 100 MiB). STL and OBJ are converted locally to a normalized GLB; the sidecar must bind to that normalized GLB, not the original source file. STEP/STP and IGES are not parsed directly by the viewer. Export those from FreeCAD to a supported neutral format and retain the native source separately.

## What a pass means

A pass is labelled `provenance-matched-awaiting-geometry-review`. It confirms byte-level identity and required metadata consistency only. It does not independently verify units, datum, coordinate axes, handedness, mesh topology, solid validity, dimensions, mass properties, room layout, clearances, materials, manufacturability, structural strength or flight suitability. A human engineering review against the native source and controlled drawings remains necessary.

No CAD artifact is included or fabricated by this change. Until a real model and completed sidecar are supplied, the six vessel records remain unassociated. This feature is local browser validation; it does not persist evidence to Supabase or authenticate a reviewer.
