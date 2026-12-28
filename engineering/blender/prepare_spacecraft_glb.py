"""Convert FreeCAD STL to a metre-based GLB and a checksum-bound metadata sidecar.
Run: blender --background --python prepare_spacecraft_glb.py -- input.stl output.glb
STEP remains the authoritative editable CAD source; GLB is a review/interchange model.
"""
import bpy
import hashlib
import json
import os
import sys

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if len(args) != 2:
    raise SystemExit("Usage: blender --background --python prepare_spacecraft_glb.py -- input.stl output.glb")
source, target = map(os.path.abspath, args)
if not os.path.isfile(source):
    raise SystemExit("Input mesh not found: " + source)
if not target.lower().endswith(".glb"):
    raise SystemExit("Output filename must end in .glb")

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
bpy.ops.wm.stl_import(filepath=source)
objects = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
if not objects:
    raise SystemExit("The imported STL did not contain mesh objects.")

# FreeCAD's STL export is millimetres. Convert mesh coordinates to metres.
for obj in objects:
    obj.scale = tuple(component * 0.001 for component in obj.scale)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.select_set(False)

bpy.context.view_layer.update()
world_points = [obj.matrix_world @ __import__("mathutils").Vector(corner)
                for obj in objects for corner in obj.bound_box]
mins = [min(point[i] for point in world_points) for i in range(3)]
maxs = [max(point[i] for point in world_points) for i in range(3)]
dimensions = {
    "lengthM": maxs[0] - mins[0],
    "heightM": maxs[1] - mins[1],
    "widthM": maxs[2] - mins[2],
}
if any(value <= 0 for value in dimensions.values()):
    raise SystemExit("Exported geometry has a zero or invalid bounding-box dimension.")

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=target, export_format="GLB", use_selection=True, export_apply=True)
with open(target, "rb") as handle:
    digest = hashlib.sha256(handle.read()).hexdigest()

sidecar = {
    "schemaVersion": 2,
    "source": "FreeCAD STL via Blender",
    "sourceMesh": os.path.basename(source),
    "glbFileName": os.path.basename(target),
    "glbSha256": digest,
    "units": "m",
    "coordinateFrame": "gltf-y-up-right-handed",
    "dimensions": dimensions,
    "validation": "Checksum binds this sidecar to the exact GLB bytes. Review source STEP, axis mapping, placements and tolerances before engineering release."
}
sidecar_path = os.path.splitext(target)[0] + ".json"
with open(sidecar_path, "w", encoding="utf-8") as handle:
    json.dump(sidecar, handle, indent=2)
print("Aether Warp GLB exported: " + target)
print("Checksum-bound metadata exported: " + sidecar_path)
