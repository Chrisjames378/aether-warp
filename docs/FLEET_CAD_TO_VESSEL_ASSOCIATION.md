# Fleet CAD-to-vessel association

## Purpose

Bind a CAD revision manifest and imported artifact to one canonical Aegis vessel record. The association requires an exact vessel ID, manifest model ID, filename, byte count and SHA-256 match. It also requires an explicit coordinate-frame declaration and unit field.

## Current status

- No real CAD artifact is embedded or assumed by this register.
- All six vessels therefore start as `not-provided`.
- A successful match is labelled `provenance-matched-awaiting-geometry-review`; it is not a geometry or engineering verification.
- Duplicate associations for one vessel fail closed as a mismatch.
- A manifest for another vessel, mismatched filename/bytes/digest, invalid metadata or incomplete coordinate-frame declaration is blocked or mismatched.

## Verification boundary

The coordinate frame is supplied metadata and is not checked against actual CAD geometry. The module does not parse STEP solids or meshes, derive dimensions, validate units physically, calculate mass properties, establish manufacturability or certify flight suitability. Actual FreeCAD source and neutral exports must be inspected independently and tied to the same revision before geometry-derived evidence is accepted.
