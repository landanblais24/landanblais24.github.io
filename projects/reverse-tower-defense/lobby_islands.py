# Floating islands of the lobby: one continuous cliff surface and one grass cap per island.
#   blender -b --factory-startup --python lobby_islands.py -- lobby_islands.glb [islands_preview.png]
# Every cliff is a single skin r(angle, depth), so no rock can poke through another, and the
# grass lip is always outside the rock (checked at the end of build()).
# 1 unit = 1 stud, island top at z = 0. Angles are Roblox ones (x = cos, z = sin); Roblox
# (x, y, z) is written as Blender (-x, z, y), which is how the kits come in.
# Shape is painted with vertex colours (sRGB numbers, as Roblox reads them): keep the parts white.
# Sizes, waterfall and bridge angles must match LobbyBuilder. Mini* are radius 10.
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector
from kit_common import preview, argv, T, Group

TAU = math.tau
B = lambda a, r, y: Vector((-math.cos(a) * r, math.sin(a) * r, y))
hexc = lambda h: Vector([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
ROCK_TOP, ROCK_LOW = hexc("ADA4C6"), hexc("6A5F90")
GRASS, LIP, LIP_LOW = hexc("7CCB4A"), hexc("66B83C"), hexc("4A9A33")
adiff = lambda a, b: abs(math.atan2(math.sin(a - b), math.cos(a - b)))
OBJS = []


def emit(name, faces):
    """faces: [(points, colour)], wound so the normals point outwards. Welded by position."""
    bm, ids, cols = bmesh.new(), {}, []
    for pts, col in faces:
        vs = []
        for p in pts:
            k = tuple(round(c, 4) for c in p)
            if k not in ids:
                ids[k] = bm.verts.new(p)
            if ids[k] not in vs:
                vs.append(ids[k])
        if len(vs) >= 3:
            bm.faces.new(vs)
            cols.append(col)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ca = me.color_attributes.new("Color", "BYTE_COLOR", "CORNER")
    for p, col in zip(me.polygons, cols):
        for l in p.loop_indices:
            ca.data[l].color_srgb = (*[min(1, max(0, c)) for c in col], 1)
    me.materials.append(MAT)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    OBJS.append(o)
    return sum(len(p.vertices) - 2 for p in me.polygons)


# every ring runs the same way round, so (upper i, upper i+1, lower i+1, lower i) always looks outwards


# cliff profile: share of the radius, share of the depth. Steep walls with ledges between.
PROFILE = [(0.935, 0), (0.935, .07), (0.915, .21), (0.80, .27), (0.75, .42), (0.61, .49), (0.53, .64), (0.36, .71), (0.25, .84), (0.12, .92)]
SLOPE = [0.935, 0.935, 0.90, 0.84, 0.70, 0.61, 0.44, 0.34, 0.20, 0.10]      # the same without ledges


def build(name, R, depth, thick, drip, seed, buttresses, calm=(), at=(0, 0)):
    """thick: grass edge height. drip: longest drip below it. calm: [(angle, half width)] with a plain edge."""
    rng = random.Random(seed)
    # ---- cliff: buttresses of uneven width; each is two shoulders and the groove after it
    w = [rng.uniform(0.7, 1.35) for _ in range(buttresses)]
    a, cols = rng.uniform(0, TAU), []
    for i, wi in enumerate(w):
        span = wi / sum(w) * TAU
        push, ledge = rng.uniform(-0.04, 0.03), rng.choice((-1, 1)) * rng.uniform(0.02, 0.10)
        soft = rng.choice((0, 0.15, 0.6, 1))                # how much this buttress ignores the ledges
        cols.append((a + span * 0.06, push, ledge, soft))
        cols.append((a + span * rng.uniform(0.38, 0.5), push + 0.022, ledge, soft))
        cols.append((a + span * 0.80, push - 0.004, ledge, soft))
        cols.append((a + span * 0.93, -0.075, ledge * 0.3, 0.7))
        a += span
    rings = []
    for j, (pr, pz) in enumerate(PROFILE):
        k = min(1, j / 2)                                  # the top ring stays round, under the grass
        ring = []
        for ang, push, ledge, soft in cols:
            fade = 1 - pz ** 3
            r = pr + (SLOPE[j] - pr) * soft + push * k * fade + rng.uniform(-0.008, 0.008) * k
            z = pz + ledge * k * fade * (j > 1) + rng.uniform(-0.01, 0.01) * (j > 1)
            ring.append((ang, r * R, -z * depth))
        rings.append(ring)
    n = len(cols)
    for i in range(n):                                     # going down always goes in and down
        for j in range(1, len(rings)):
            p, q = rings[j - 1][i], rings[j][i]
            rings[j][i] = (q[0], min(q[1], p[1] + 0.02 * R), max(-0.95 * depth, min(q[2], p[2] - 0.02 * depth)))
    faces = []
    def paint(pts):
        nrm = (pts[1] - pts[0]).cross(pts[2] - pts[0]).normalized()
        t = min(1, max(0, -sum(p.z for p in pts) / len(pts) / depth))
        c = ROCK_TOP.lerp(ROCK_LOW, t ** 0.8)
        side = nrm.x * 0.6 + nrm.y * 0.35                  # one painted light direction, soft
        k = 1 + 0.09 * side + 0.35 * min(0, nrm.z) * 0.6 + rng.uniform(-0.025, 0.025)
        return c * k
    for j in range(len(rings) - 1):
        for i in range(n):
            q = [B(*rings[j][i]), B(*rings[j][(i + 1) % n]), B(*rings[j + 1][(i + 1) % n]), B(*rings[j + 1][i])]
            for tri in ((q[0], q[1], q[2]), (q[0], q[2], q[3])) if (i + j) % 2 else ((q[0], q[1], q[3]), (q[1], q[2], q[3])):
                f = list(tri)
                faces.append((f, paint(f)))
    tip = Vector((rng.uniform(-.04, .04) * R, rng.uniform(-.04, .04) * R, -depth))
    for i in range(n):
        f = [B(*rings[-1][i]), B(*rings[-1][(i + 1) % n]), tip]
        faces.append((f, paint(f)))
    tris = emit(f"{name}_Rock", faces)

    # ---- grass: flat top, rounded shoulder, lip with soft drips, tucked back in under itself
    m = max(40, round(TAU * R / (1.7 if R > 15 else 1.3)))
    waves = [(rng.uniform(0.004, 0.009), rng.randint(3, 6), rng.uniform(0, TAU)), (rng.uniform(0.003, 0.006), rng.randint(8, 13), rng.uniform(0, TAU))]
    drips, x = [], 0.0
    unit = max(drip * 1.5, R * 0.07)                       # drip width in studs
    while x < TAU - unit / R:
        wd = rng.uniform(0.8, 1.7) * unit / R
        drips.append((x + wd / 2, wd / 2, rng.choice((0.25, 0.45, 0.6, 0.8, 1.0)) * drip))
        x += wd * rng.uniform(1.0, 1.25)
    sec = []
    for i in range(m):
        ang = i / m * TAU
        quiet = min([1.0] + [max(0, min(1, (adiff(ang, c) - hw) / (hw * 0.5 + 0.02))) for c, hw in calm])
        r = R * (1.012 + quiet * sum(s * math.sin(f * ang + p) for s, f, p in waves))
        d = max([0.0] + [dep * math.cos(adiff(ang, c) / hw * math.pi / 2) ** 0.8 for c, hw, dep in drips if adiff(ang, c) < hw]) * quiet
        e = min(0.9, thick * 0.3)
        low = -(thick + d)
        sec.append([(ang, r - e, 0), (ang, r, -e), (ang, r + 0.012 * R * quiet, -thick * 0.75), (ang, r - 0.002 * R, low), (ang, R * 0.86, -thick * 0.7)])
    faces = [([B(*s[0]) for s in sec], GRASS)]
    faces[0] = (faces[0][0][::-1], GRASS)
    for i in range(m):
        s, t = sec[i], sec[(i + 1) % m]
        for j, col in enumerate((GRASS.lerp(LIP, 0.25), LIP.lerp(GRASS, 0.3), LIP, LIP_LOW)):
            q = [B(*s[j]), B(*t[j]), B(*t[j + 1]), B(*s[j + 1])]
            faces.append((q, col * (1 + rng.uniform(-0.012, 0.012))))
    tris += emit(f"{name}_Grass", faces)

    # ---- proof: down to the lowest drip the rock must stay inside the lip
    reach = thick + drip
    worst = min(1.0 * R - p[1] for ring in rings for p in ring if p[2] > -reach - 0.1 * depth)
    assert worst > 0.01 * R, (name, worst)
    for o in OBJS[-2:]:                                    # and every face looks outwards
        ps = o.data.polygons
        bad = [p for p in ps if p.normal.dot(Vector((p.center.x, p.center.y, 0))) < -0.3 * p.center.length and abs(p.normal.z) < 0.5]
        assert not bad, (o.name, "inside-out faces", len(bad))
    assert max(OBJS[-1].data.polygons, key=lambda p: p.area).normal.z > 0.99
    ref = bpy.data.meshes.new(f"{name}_Ref")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=0.2)
    bm.to_mesh(ref)
    bm.free()
    o = bpy.data.objects.new(ref.name, ref)
    bpy.context.scene.collection.objects.link(o)
    OBJS.append(o)
    for q in OBJS[-3:]:
        q.data.transform(T(at[0], at[1], 0))
    print("ISLAND", name, "tris", tris, "rock-to-lip gap %.2f" % worst)


MAT = bpy.data.materials.new("Paint")
MAT.use_nodes = True
nt = MAT.node_tree
vc = nt.nodes.new("ShaderNodeVertexColor")
vc.layer_name = "Color"
nt.links.new(vc.outputs[0], nt.nodes["Principled BSDF"].inputs["Base Color"])
nt.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.9

PI = math.pi
bridge = lambda ang, R: (ang, 7.5 / R)
fall = lambda ang, R: (ang, 7.0 / R)
build("Main", 72, 100, 3.2, 5.0, 11, 15, [fall(PI, 72), fall(0, 72), fall(PI / 2 + 0.3, 72)] + [bridge(a, 72) for a in (PI / 4, -PI / 4, -3 * PI / 4)])
build("Hill", 50, 72, 2.6, 3.2, 29, 12, [(PI / 2, 12 / 50), (-PI / 2 - 1.1, 7 / 50)], (0, 200))
build("Merchant", 34, 54, 2.2, 3.0, 31, 11, [bridge(PI / 4, 34)], (-170, 0))
build("Craft", 34, 58, 2.2, 3.0, 47, 10, [bridge(3 * PI / 4, 34)], (-170, 100))
build("Leaderboard", 34, 52, 2.2, 3.0, 53, 11, [bridge(-3 * PI / 4, 34)], (-170, -100))
for i, (s, d, b) in enumerate(((61, 17, 7), (67, 20, 8), (71, 15, 7), (79, 18.5, 6))):
    build(f"Mini{i + 1}", 10, d, 1.0, 1.3, s, b, (), (120, -60 + i * 40))

bpy.ops.object.select_all(action="SELECT")
# Roblox takes the numbers as they are: write the sRGB ones for the export, then put them back
def swap(to_srgb):
    for o in OBJS:
        ca = o.data.color_attributes.get("Color")
        if ca:
            for c in ca.data:
                if to_srgb:
                    c.color = (*c.color_srgb[:3], 1)
                else:
                    c.color_srgb = (*c.color[:3], 1)
swap(True)
bpy.ops.export_scene.gltf(filepath=argv[0], export_format="GLB", use_selection=True, export_yup=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False)
swap(False)
if len(argv) > 1:
    preview(argv[1], [((40, 190 - 370, 25), (0, 0, -35)), ((-300, -60, 30), (-170, 0, -20)), ((175, -90, 6), (118, 0, -6)), ((-20, -120, 14), (10, -60, -6))])
print("DONE")
