# Preview render of overrun_lobby_props.glb (Workbench, flat colours per role).
# blender -b --factory-startup --python preview_props.py -- <in.glb> <out.png>
import bpy, sys, math
args = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=args[0])
colors = {"Trunk": (0.42, 0.25, 0.14, 1), "Leaves": (0.30, 0.75, 0.25, 1), "Bush": (0.25, 0.62, 0.22, 1),
          "Rock": (0.62, 0.62, 0.70, 1), "Stem": (0.95, 0.90, 0.78, 1), "Cap": (0.90, 0.20, 0.20, 1), "Spots": (1, 1, 1, 1), "Grass": (0.35, 0.75, 0.25, 1), "Roof": (0.4, 0.25, 0.7, 1), "Crystal": (0.4, 0.8, 1, 1), "Stone": (0.55, 0.52, 0.62, 1)}
for o in bpy.data.objects:
    if o.type == "MESH":
        o.color = colors.get(o.name.split("_")[-1].split(".")[0], (1, 0, 1, 1))
scene = bpy.context.scene
scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.light = "STUDIO"
scene.display.shading.color_type = "OBJECT"
scene.display.shading.show_object_outline = True
scene.render.resolution_x, scene.render.resolution_y = 1800, 600
cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam"))
scene.collection.objects.link(cam)
cam.data.type = "ORTHO"
cam.data.ortho_scale = float(args[3])
cam.location = (float(args[2]), -900, float(args[4]) if len(args) > 4 else 170)
cam.rotation_euler = (math.radians(82), 0, 0)
scene.camera = cam
scene.world = bpy.data.worlds.new("W")
scene.world.color = (0.55, 0.8, 1.0)
scene.render.filepath = args[1]
bpy.ops.render.render(write_still=True)
print("PREVIEW_OK")
