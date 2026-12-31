# Rebuilds every model. Run: blender --background --factory-startup --python art/build.py
import sys, os, json
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here)
import bpy, kit, machines, island
out = os.path.join(here, "..", "godot", "models")
bpy.ops.wm.read_factory_settings(use_empty=True)
def coll(n): c = bpy.data.collections.new(n); bpy.context.scene.collection.children.link(c); return c
def export(c, f):
    bpy.ops.object.select_all(action="DESELECT")
    for o in c.objects: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, f), export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_animations=False, export_texcoords=False)
report = {}; pivots = {}
P, I, W = coll("COL_Machines"), coll("COL_Items"), coll("COL_Island")
for objs, pivot in machines.all_parts():
    for o in objs:
        ob = o.done(P); report[ob.name] = ob["tris"]
        if ob.name.endswith("_spin"): pivots[ob.name[:-5]] = pivot
for o in machines.items(): ob = o.done(I); report[ob.name] = ob["tris"]
for objs in island.everything():
    for o in objs: ob = o.done(W); report[ob.name] = ob["tris"]
export(P, "parts.glb"); export(I, "items.glb"); export(W, "island.glb")
json.dump(pivots, open(os.path.join(out, "pivots.json"), "w"), indent=1)
# Spread everything out so the .blend is easy to browse and edit
for c, per, gap, y0 in ((P, 8, 1.8, 0), (I, 9, 0.7, 14), (W, 4, 150, 200)):
    k = -1; last = ""
    for ob in c.objects:
        root = ob.name.replace("_spin", "").replace("_water", "")
        if root != last: k += 1; last = root
        ob.location = ((k % per) * gap, y0 + (k // per) * gap, pivots.get(root, 0) if ob.name.endswith("_spin") else 0)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(here, "mesa_works.blend"), compress=True)
print("TRIS", json.dumps(report))
