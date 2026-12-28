# Aether Warp spacecraft CAD and visualisation pipeline

## The three-program stack

- **FreeCAD / OpenCascade** is the engineering authority. Keep the editable parametric model and STEP export as the source of truth.
- **Blender** is the visual-preparation layer for materials, lighting, animation and GLB packaging. It must not silently change engineering dimensions.
- **Three.js** is the web runtime for orbit, inspection, exploded assemblies, cutaways and interior navigation.

## Handoff workflow

1. Build and constrain the spacecraft in FreeCAD using explicit millimetre units and named assemblies.
2. Run `engineering/freecad/AetherWarpExport.FCMacro`. It exports STEP, a review STL and SI dimension metadata.
3. Open the STL in Blender and run `engineering/blender/prepare_spacecraft_glb.py` to package a browser-ready GLB.
4. Upload the GLB to the Aether Warp Spacecraft Design Studio. The current viewer import gate accepts GLB only (maximum 100 MB).
5. Keep the STEP file and dimension JSON alongside the GLB. A GLB is a visual derivative, not the authoritative engineering model.
6. Validate dimensions against the FreeCAD source and approve the engineering drawing independently before using it for fabrication.

## Units and scale

The pipeline stores dimensions in metres in JSON and retains FreeCAD's default millimetre geometry. The conversion for a 1:N drawing is:

`drawing_mm = real_world_metres × 1000 ÷ N`

The current built-in ship dimensions (142 m × 36 m × 24 m) are nominal concept placeholders. Do not treat them as measured dimensions of a real spacecraft.

## Model content and interior

For a genuine walkthrough, the source CAD assembly must include interior decks, corridors, bulkheads, doors and room geometry as named components. A hull-only GLB cannot reveal a physically modelled interior. Export separate named interior and exterior collections when available.

## Validation and limitations

- STEP remains the editable, dimension-aware master.
- STL is a tessellated review copy; inspect mesh quality and units.
- GLB is a browser visualisation copy; confirm the imported bounding box matches the metadata.
- Blender's visual effects and animation are presentation-only unless independently checked against the CAD assembly.
- This repository currently provides the hand-off scripts and browser import validation. It does not bundle FreeCAD or Blender, run a remote CAD conversion service, or certify spacecraft engineering.
