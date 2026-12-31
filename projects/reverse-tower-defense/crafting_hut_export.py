# Export the CraftingHut collection (built by crafting_hut.py) as a Studio-ready GLB.
# Pieces are merged into one mesh per group + material ("Roof_Roof", "Forge_ForgeGlow", ...) so Studio
# imports ~70 MeshParts instead of ~550. The floating-island base, lights and camera are left out:
# the hut goes on the lobby's existing Crafting island.
# Units: 1 unit = 1 stud. Front of the hut faces -Y in Blender (= -Z / north in Roblox after import).
# Run inside the open Blender:  exec(open(r"<this file>").read())
import bpy, bmesh, os

OUT = "crafting_hut.glb"
SKIP = {"CraftingHut_Island", "CraftingHut_Lights"}
TMP = "CraftingHut_Export"

src = bpy.data.collections["CraftingHut"]
old = bpy.data.collections.get(TMP)
if old:
    for o in list(old.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.collections.remove(old)
tmp = bpy.data.collections.new(TMP)
bpy.context.scene.collection.children.link(tmp)

deps = bpy.context.evaluated_depsgraph_get()
buckets = {}
for c in src.children:
    if c.name in SKIP:
        continue
    group = c.name.replace("CraftingHut_", "")
    for o in c.objects:
        if o.type != "MESH":
            continue
        ev = o.evaluated_get(deps)
        me = ev.to_mesh()
        mat = o.material_slots[0].material
        key = (group, mat.name)
        bm = buckets.setdefault(key, bmesh.new())
        tmpbm = bmesh.new()
        tmpbm.from_mesh(me)
        bmesh.ops.transform(tmpbm, matrix=o.matrix_world, verts=tmpbm.verts)
        ev.to_mesh_clear()
        me2 = bpy.data.meshes.new("tmp")
        tmpbm.to_mesh(me2)
        tmpbm.free()
        bm.from_mesh(me2)
        bpy.data.meshes.remove(me2)

root = bpy.data.objects.new("CraftingHut", None)
tmp.objects.link(root)
made = []
for (group, mname), bm in sorted(buckets.items()):
    name = f"{group}_{mname.replace('CH_', '')}"
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = False
    me.materials.append(bpy.data.materials[mname])
    o = bpy.data.objects.new(name, me)
    tmp.objects.link(o)
    o.parent = root
    made.append((name, len(me.polygons)))

# select only the export copy, export, then remove it again
for o in bpy.context.view_layer.objects:
    o.select_set(False)
for o in tmp.objects:
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_apply=True,
                          export_yup=True, export_lights=False, export_cameras=False)
tris = sum(n for _, n in made)
for o in list(tmp.objects):
    me = o.data
    bpy.data.objects.remove(o, do_unlink=True)
    if me:
        bpy.data.meshes.remove(me)
bpy.data.collections.remove(tmp)
result = {"file": OUT, "bytes": os.path.getsize(OUT), "meshes": len(made), "faces": tris}
