"""Builds every Beltworks model.  blender -b --factory-startup -P art/build.py -- <out.glb> [out.blend]"""
import sys, os, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)
import kit, machines
try: import items
except ImportError: items = None
t = time.time(); args = sys.argv[sys.argv.index('--') + 1:]
for f in machines.ALL: f()
n = len(kit.order)
if items: items.build()
rows = []
for i, name in enumerate(kit.order):
    if not kit.nodes[name]: continue
    ob = kit.finish(name, name.split('__')[0] if '__' in name else None, item=i >= n)
    ob.location = ((i % 12) * 3, (i // 12) * -3, 0); rows.append((name, len(ob.data.polygons), [round(d, 2) for d in ob.dimensions]))
if len(args) > 1: bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args[1]), check_existing=False)
bpy.ops.export_scene.gltf(filepath=os.path.abspath(args[0]), export_format='GLB', export_apply=True, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_materials='NONE', export_animations=False)
for r in rows: print('MODEL', *r)
print('TOTAL', sum(r[1] for r in rows), 'tris', len(rows), 'models', round(time.time() - t, 1), 's')
