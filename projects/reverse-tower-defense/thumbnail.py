# Renders the store thumbnail from the real battle models.
# blender -b --factory-startup --python thumbnail.py -- <samples>     then: py title.py
import bpy, math, os, random, sys
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__)); B = os.path.join(HERE, "..", "battle")
S = int(sys.argv[-1]) if sys.argv[-1].isdigit() else 16
random.seed(4)
sc = bpy.context.scene
for o in list(sc.objects): bpy.data.objects.remove(o)
sys.path.insert(0, os.path.join(HERE, "..", "battle2")); import kit, units, towers
for f in ("decor",): bpy.ops.import_scene.gltf(filepath=os.path.join(B, f"battle_{f}.glb"))
src = {}
for o in list(sc.objects):
    if o.type != "MESH": continue
    mw = o.matrix_world.copy(); o.parent = None; o.data.transform(mw); o.matrix_world.identity()
    src.setdefault(o.name.split("__")[0], []).append(o); o.hide_render = True
def fresh(n):                                                        # new painted models are built when first used
    if n not in src and n in kit.MODELS:
        src[n] = kit.build(n)
        for o in src[n]: o.hide_render = True
def parts(n): fresh(n); return src[n] + src.get(n + "-Head", [])
def height(n): return max(v.co.z for o in parts(n) for v in o.data.vertices)
def put(n, x, y, h, turn=0, z=0, lean=0):
    k = h / height(n)
    for o in parts(n):
        c = o.copy(); c.hide_render = False; c.location = (x, y, z); c.scale = (k,) * 3
        c.rotation_mode = "XYZ"; c.rotation_euler = (math.radians(lean), 0, math.radians(turn)); sc.collection.objects.link(c)
print("MODELS", {n: round(height(n), 1) for n in src if "-Head" not in n})
def mat(h, emit=0):
    m = bpy.data.materials.new(h); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    c = [((int(h[i:i+2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (0, 2, 4)] + [1]
    b.inputs["Base Color"].default_value = c; b.inputs["Roughness"].default_value = .75
    b.inputs["Emission Color"].default_value = c; b.inputs["Emission Strength"].default_value = emit
    return m
import bmesh
_c = {}
def cube(loc, size, m, rz=0, bev=.05):
    key = (tuple(size), m.name, bev)
    if key not in _c:
        t = bmesh.new(); bmesh.ops.create_cube(t, size=1)
        for v in t.verts: v.co = Vector(v.co[k] * size[k] for k in range(3))
        if bev: bmesh.ops.bevel(t, geom=list(t.edges), offset=bev, segments=2, affect="EDGES")
        me = bpy.data.meshes.new("c"); t.to_mesh(me); t.free(); me.materials.append(m); _c[key] = me
    o = bpy.data.objects.new("c", _c[key]); o.location = loc; o.rotation_euler = (0, 0, rz); sc.collection.objects.link(o); return o
def ico(loc, r, m):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r, location=loc); bpy.context.object.data.materials.append(m); return bpy.context.object
# ground
G = [mat("6CCB55"), mat("7BD862")]
for i in range(-16, 17):
    for j in range(-6, 22): cube((i * 3, j * 3, -.5), (3, 3, 1), G[(i + j) % 2], 0, 0)
# paved road: from the lower left up to the keep's gate
A, Z = Vector((-20, -9)), Vector((10, 13)); d = (Z - A); L = d.length; d.normalize(); n = Vector((-d.y, d.x)); ang = math.atan2(d.y, d.x)
P = [mat(c) for c in ("E8D9B0", "DCCB9E", "F2E6C4")]; E = mat("8F9BB8")
for i in range(int(L / 1.5)):
    for j in range(-3, 4):
        p = A + d * (i * 1.5 + (.75 if j % 2 else 0)) + n * j * 1.0; cube((p.x, p.y, .02), (1.42, .93, .2), random.choice(P), ang)
    for s in (-1, 1): p = A + d * i * 1.5 + n * s * 3.9; cube((p.x, p.y, .15), (1.4, .7, .55), E, ang, .1)
# the enemy: keep + towers
put("WardenKeep", 12.5, 15, 13, -38)
put("BoltPost", 12.6, -1.5, 6.2, -58)
for t, x, y, h in (("WatchTower", 2.5, 21, 8), ("ThornTrap", 9.2, -5.5, 2.6)):
    put(t, x, y, h, -40)
# your army
for a in (("AvalancheTitan", -13.6, 7, 9.0, 40), ("ElderTreant", -6.8, 3.6, 8.0, 38), ("YetiBrute", -12.3, -2.6, 4.3, 34), ("FrostReaper", -7.7, -6.6, 4.1, 30), ("Sproutling", -3.4, -7.6, 3.1, 28),
          ("HexPriest", -3.6, -1.4, 3.5, 38), ("SunPharaoh", .2, 1.2, 4.6, 40), ("ShroomBomber", .6, -6.2, 2.6, 34), ("SnowballImp", 3.4, -2.2, 2.1, 38), ("Sproutling", 4.6, 5.4, 2.5, 45)):
    put(*a, 0.1, 6)
# scenery
for i in range(34):
    x = -34 + i * 2.1; put(random.choice(("Oak", "RoundTree")), x, 34 + random.uniform(-3, 5), random.uniform(6, 10), random.uniform(0, 360))
for t, x, y, h in (("Oak", -23, 17, 9), ("RoundTree", -18, 22, 7), ("Oak", 24, 18, 8), ("Bush", 16.5, -8, 1.4), ("Mushrooms", 5, -6.5, 1.1), ("Flowers", 9.5, -7, .7), ("Rock", 12, -3.5, 1.4), ("Flowers", 1.8, -8, .7), ("RoundTree", 20, 9, 6)):
    if t in src: put(t, x, y, h, 30)
# impact sparks and clouds
Y, O, W = mat("FFD23C", .9), mat("FF7A1E", .9), mat("FFFFFF", .55)
def star(r0, r1, n, seed):
    q = random.Random(seed); return [(math.cos(i / n * math.pi) * k, math.sin(i / n * math.pi) * k) for i in range(2 * n) for k in [(r1 if i % 2 else r0) * q.uniform(.82, 1.15)]]
def burst(c, size):                                                    # comic hit star facing the camera, with flying bits
    for k, (rr, col, e) in enumerate(((2.3, "F0501E", .75), (1.65, "FF9A1E", .85), (1.05, "FFE45A", .95), (.5, "FFFFFF", 1))):
        kit.model("Burst%d" % k); kit.plate(star(rr * size, rr * size * .52, 10, 3), .1, "FFFFFF", bev=0)
        for o in kit.build("Burst%d" % k, ground=False): o.location = (c[0], c[1] - k * .25, c[2]); o.data.materials[0] = mat(col, e); o.rotation_euler = (0, k * .2, -.3)
    for i in range(12):
        a = i / 12 * math.tau + .2; ico(Vector(c) + Vector((math.cos(a), -.4, math.sin(a))) * size * random.uniform(2.3, 3.1), random.uniform(.1, .26), random.choice((Y, O)))
burst((8.6, 9.6, 4.9), 1.0); burst((11.6, 8.2, 7.4), .55)
for x, y, z, r in ((-30, 60, 21, 5), (2, 66, 25, 5), (34, 60, 19, 5)):
    for i in range(6): ico((x + (i - 2.5) * r * .75, y, z + random.uniform(-.5, 1)), r * random.uniform(.6, 1), W).scale.z = .65
# light, sky, camera
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes["Background"]
bg.inputs[0].default_value = (.8, .85, 1, 1); bg.inputs[1].default_value = .55
N = nt.nodes.new; sky, mix, lp, tc, sp, rp = [N("ShaderNode" + k) for k in ("Background", "MixShader", "LightPath", "TexCoord", "SeparateXYZ", "ValToRGB")]
rp.color_ramp.elements[0].color = (.42, .80, 1, 1); rp.color_ramp.elements[1].color = (.025, .16, .72, 1); rp.color_ramp.elements[1].position = .45
for a, b in ((tc.outputs["Window"], sp.inputs[0]), (sp.outputs["Y"], rp.inputs[0]), (rp.outputs[0], sky.inputs[0]), (lp.outputs[0], mix.inputs[0]), (bg.outputs[0], mix.inputs[1]), (sky.outputs[0], mix.inputs[2]), (mix.outputs[0], nt.nodes["World Output"].inputs[0])): nt.links.new(a, b)
rp.color_ramp.elements[0].position = .4; rp.color_ramp.elements[1].position = 1
def sun(e, rot, col):
    l = bpy.data.lights.new("s", "SUN"); l.energy = e; l.color = col; l.angle = .05; o = bpy.data.objects.new("s", l); o.rotation_euler = rot; sc.collection.objects.link(o)
sun(3.1, (.75, -.45, .2), (1, .93, .8)); sun(.7, (1.1, .6, -.3), (.7, .8, 1))
cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam
cam.data.lens = 33; cam.data.clip_end = 500; cam.location = (0, -27.5, 8.2); cam.rotation_euler = (Vector((0, 4, 5.4)) - cam.location).to_track_quat("-Z", "Y").to_euler()
sc.render.engine = "BLENDER_EEVEE"; sc.eevee.taa_render_samples = S; sc.view_settings.view_transform = "Standard"
sc.render.resolution_x, sc.render.resolution_y = 1920, 1080; sc.render.resolution_percentage = 100 if S > 20 else 50; sc.render.filepath = os.path.join(HERE, "scene.png")
# the title is added by title.py
bpy.ops.render.render(write_still=True)
