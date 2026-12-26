"""Convert the FreeCAD review STL to a browser-ready GLB with Blender.
Run: blender --background --python prepare_spacecraft_glb.py -- input.stl output.glb
This is a visual interchange step. Keep STEP as the authoritative CAD source.
"""
import bpy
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

# Preserve the imported dimensions and apply transforms for predictable browser rendering.
for obj in objects:
    # FreeCAD STL is exported in millimetres; glTF scene units are metres.
    # Apply the conversion to mesh geometry so Three.js receives SI dimensions.
    obj.scale = tuple(component * 0.001 for component in obj.scale)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.select_set(False)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=target, export_format="GLB", use_selection=True, export_apply=True)
print("Aether Warp GLB exported: " + target)
