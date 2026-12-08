"""Render 2D views of a GLB with a transparent background, to be used as pieces of a Tale.

Run by build.mjs (render), headless:
  blender -b -P render_views.py -- <model.glb> <out_dir> <name> <view,view,...>

Views: front, three-quarter, side, back. Writes <out_dir>/<name>-<view>.png (512 px, RGBA). Nothing is sent anywhere.
"""
import math
import sys

import bpy

glb, out_dir, name, views = sys.argv[sys.argv.index("--") + 1:][:4]
ANGLES = {"front": 0, "three-quarter": 40, "side": 90, "back": 180}

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
if not meshes:
    sys.exit("no mesh in the model")

# center the model and find its size
lo = [min(min((o.matrix_world @ v.co)[i] for v in o.data.vertices) for o in meshes) for i in range(3)]
hi = [max(max((o.matrix_world @ v.co)[i] for v in o.data.vertices) for o in meshes) for i in range(3)]
center = [(a + b) / 2 for a, b in zip(lo, hi)]
size = max(b - a for a, b in zip(lo, hi))

scene = bpy.context.scene
scene.render.film_transparent = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.resolution_x = scene.render.resolution_y = 512
scene.render.engine = "BLENDER_WORKBENCH"

cam_data = bpy.data.cameras.new("cam")
cam_data.type = "ORTHO"
cam_data.ortho_scale = size * 1.25
cam = bpy.data.objects.new("cam", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam

for view in views.split(","):
    a = math.radians(ANGLES[view])
    d = size * 3
    cam.location = (center[0] + math.sin(a) * d, center[1] - math.cos(a) * d, center[2])
    cam.rotation_euler = (math.radians(90), 0, a)
    scene.render.filepath = f"{out_dir}/{name}-{view}.png"
    bpy.ops.render.render(write_still=True)
