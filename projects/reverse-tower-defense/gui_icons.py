# Renders every GUI icon (units, items, symbols) and the three map pictures.
# Run:  blender -b --factory-startup --python gui_icons.py -- <out folder> [part] [parts]
# Then: py gui_atlas.py <out folder>   packs them into 1024x1024 sheets for Roblox.
# Front of everything = -Y, Z up.
import bpy, math, os, random, sys
from mathutils import Vector, Euler
A = sys.argv[sys.argv.index("--") + 1:]
OUT, PART, PARTS = A[0], int(A[1]) if len(A) > 1 else 0, int(A[2]) if len(A) > 2 else 1
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
pi = math.pi


# ---------------------------------------------------------------- shapes
def mat(c, emit=0.0, metal=0.0, rough=0.38):
    key = f"{c}_{emit}_{metal}_{rough}"
    m = bpy.data.materials.get(key)
    if m:
        return m
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    rgb = [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in rgb]
    b.inputs["Base Color"].default_value = (*lin, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    b.inputs["Emission Color"].default_value = (*lin, 1)
    b.inputs["Emission Strength"].default_value = emit
    return m


def done(o, color, loc, rot, bev=0.0, smooth=False, emit=0.0, segs=2):
    o.location, o.rotation_euler = loc, rot
    o.data.materials.append(mat(color, emit))
    if bev:
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments, b.limit_method, b.angle_limit = bev, segs, "ANGLE", 0.6
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def box(loc, size, color, rot=(0, 0, 0), bev=0.08, emit=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.object
    o.data.transform(__import__("mathutils").Matrix.Diagonal((*size, 1)))
    return done(o, color, loc, rot, min(bev, min(size) * 0.45), emit=emit)


def ball(loc, size, color, rot=(0, 0, 0), emit=0.0, low=False):
    if low:
        bpy.ops.mesh.primitive_ico_sphere_add(radius=1, subdivisions=2)
    else:
        bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=32, ring_count=18)
    o = bpy.context.object
    size = (size,) * 3 if not isinstance(size, tuple) else size
    o.data.transform(__import__("mathutils").Matrix.Diagonal((*size, 1)))
    return done(o, color, loc, rot, smooth=not low, emit=emit)


def cyl(loc, r, h, color, rot=(0, 0, 0), r2=None, n=32, bev=0.05, emit=0.0):
    bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
    return done(bpy.context.object, color, loc, rot, bev, emit=emit)


def tor(loc, R, r, color, rot=(pi / 2, 0, 0), emit=0.0):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=40, minor_segments=12)
    return done(bpy.context.object, color, loc, rot, smooth=True, emit=emit)


def poly(pts, depth, color, y=0.0, bev=0.08, emit=0.0):
    """Flat shape drawn in the X-Z plane, facing the camera; y = where its middle sits."""
    n = len(pts)
    v = [(x, y - depth / 2, z) for x, z in pts] + [(x, y + depth / 2, z) for x, z in pts]
    f = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))] + [((i + 1) % n, i, i + n, (i + 1) % n + n) for i in range(n)]
    me = bpy.data.meshes.new("p")
    me.from_pydata(v, [], f)
    o = bpy.data.objects.new("p", me)
    S.collection.objects.link(o)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    return done(o, color, (0, 0, 0), (0, 0, 0), bev, emit=emit, segs=3)


def star(r, k=0.45, n=5, cx=0, cz=0, turn=0):
    return [(cx + math.sin(i / (2 * n) * math.tau + turn) * (r if i % 2 == 0 else r * k),
             cz + math.cos(i / (2 * n) * math.tau + turn) * (r if i % 2 == 0 else r * k)) for i in range(2 * n)]


def ring(r, n=32, cx=0, cz=0, a0=0.0, a1=math.tau):
    return [(cx + math.cos(a0 + (a1 - a0) * i / n) * r, cz + math.sin(a0 + (a1 - a0) * i / n) * r) for i in range(n + (a1 - a0 < math.tau - 0.01))]


def crystal(loc, r, h, color, lean=(0, 0, 0), emit=0.25):
    o = cyl(loc, r, h * 0.66, color, lean, r * 0.92, 6, 0, emit)
    d = Euler(lean).to_matrix() @ Vector((0, 0, 1))
    cyl(Vector(loc) + d * h * 0.5, r * 0.92, h * 0.34, color, lean, 0.01, 6, 0, emit)
    return o


def cluster(c1, c2):
    crystal((0, 0, 1.0), 0.42, 2.6, c1, (0, 0.05, 0))
    crystal((-0.62, -0.1, 0.55), 0.3, 1.8, c2, (0, -0.42, 0))
    crystal((0.62, -0.1, 0.6), 0.32, 1.9, c2, (0, 0.42, 0))
    crystal((-1.05, -0.2, 0.15), 0.2, 1.1, c1, (0, -0.8, 0))
    crystal((1.05, -0.2, 0.15), 0.2, 1.1, c1, (0, 0.8, 0))
    crystal((0.2, -0.5, 0.3), 0.24, 1.1, c1, (0.35, 0.15, 0))


# ---------------------------------------------------------------- units
def eyes(z, y, dx, color, s=0.12, emit=2.5):
    for x in (-dx, dx):
        ball((x, y, z), (s, s * 0.6, s * 0.85), color, emit=emit)


def human(skin, cloth, trim, eye="FFFFFF", hood=False, glow=2.0):
    box((0, 0, 1.0), (1.15, 0.7, 1.1), cloth)
    box((0, -0.04, 0.55), (1.2, 0.76, 0.18), trim)
    for s in (-1, 1):
        box((s * 0.32, 0, 0.12), (0.46, 0.55, 0.75), cloth)
        box((s * 0.85, -0.12, 0.95), (0.42, 0.5, 1.05), skin, (0.25, s * -0.18, 0))
        box((s * 0.82, 0, 1.45), (0.56, 0.62, 0.4), trim, (0, s * 0.2, 0))
    if hood:
        ball((0, 0.05, 2.12), (0.72, 0.68, 0.78), cloth)
        cyl((0, 0.25, 2.78), 0.42, 0.8, cloth, (-0.5, 0, 0), 0.03)
        ball((0, -0.3, 2.04), (0.5, 0.45, 0.52), "0B0A14")
        eyes(2.1, -0.72, 0.2, eye, 0.13, glow + 2)
    else:
        box((0, -0.02, 2.05), (0.98, 0.88, 0.88), skin, bev=0.16)
        eyes(2.1, -0.47, 0.23, eye, 0.12, glow)


def golem(c, dark, eye, trim=None):
    box((0, 0, 1.35), (1.75, 1.0, 1.35), c, bev=0.2)
    box((0, -0.05, 0.62), (1.1, 0.8, 0.5), dark, bev=0.12)
    for s in (-1, 1):
        box((s * 0.5, 0, 0.15), (0.62, 0.75, 0.8), dark, bev=0.14)
        box((s * 1.18, 0, 1.85), (0.85, 0.95, 0.8), c, (0, s * 0.25, 0), 0.2)
        box((s * 1.32, -0.15, 1.05), (0.55, 0.65, 0.8), dark, bev=0.14)
        box((s * 1.36, -0.22, 0.42), (0.78, 0.85, 0.72), c, bev=0.2)
    box((0, -0.25, 2.25), (0.85, 0.8, 0.7), c, bev=0.18)
    box((0, -0.62, 2.28), (0.66, 0.12, 0.24), "14131F", bev=0.03)
    eyes(2.28, -0.7, 0.18, eye, 0.1, 4)
    if trim:
        box((0, -0.52, 1.45), (0.5, 0.12, 0.5), trim, (0, pi / 4, 0), 0.05, 1.2)


def leaves(pts, color, s=0.5):
    for i, p in enumerate(pts):
        ball(p, s * (1 + 0.15 * (i % 3)), color if i % 2 else "5DB544", low=True)


def u_sproutling():
    human("9BD36A", "5E8F3C", "7A5634", "20301A", glow=0)
    cyl((0, 0, 2.65), 0.06, 0.5, "5E8F3C")
    for s in (-1, 1):
        ball((s * 0.36, 0, 2.98), (0.42, 0.12, 0.2), "7FE04A", (0, -s * 0.5, 0))


def u_pebble():
    human("C99B6E", "7A5634", "4F6B3A", "20201A", glow=0)
    ball((1.05, -0.55, 2.3), 0.42, "9AA0B0", low=True)
    ball((0, 0, 2.5), (0.62, 0.58, 0.25), "4F6B3A")


def u_barkback():
    golem("8A6340", "5E412B", "B6FF5A")
    leaves([(-1.2, 0, 2.35), (1.2, 0, 2.35), (0, 0.4, 2.55), (-0.6, 0.3, 2.3), (0.6, 0.3, 2.3)], "4C9A3A", 0.36)


def u_shroom():
    cyl((0, 0, 0.6), 0.62, 1.3, "F3E3C8", r2=0.5, bev=0.15)
    ball((0, 0, 1.45), (1.35, 1.35, 0.95), "E0392F")
    for x, y, z in ((0, -1.1, 1.95), (-0.8, -0.75, 1.85), (0.85, -0.7, 1.8), (0.3, -0.5, 2.3), (-0.45, -0.3, 2.32)):
        ball((x, y, z), 0.24, "FFF4E2")
    cyl((0, 0, 1.12), 1.15, 0.12, "F3D9B0")
    eyes(0.75, -0.6, 0.22, "241420", 0.12, 0)
    for s in (-1, 1):
        ball((s * 0.35, -0.2, -0.05), (0.3, 0.4, 0.2), "B98A5A")


def u_log():
    cyl((0, 0, 1), 0.95, 2.7, "7A5232", (0, pi / 2, 0), n=14, bev=0.1)
    for s in (-1, 1):
        cyl((s * 1.36, 0, 1), 0.8, 0.12, "D9AE74", (0, pi / 2, 0), n=14)
        cyl((s * 1.42, 0, 1), 0.42, 0.1, "B98550", (0, pi / 2, 0), n=14)
    for x in (-0.95, 0.95):
        cyl((x, 0, 1), 1.02, 0.25, "4E9A3C", (0, pi / 2, 0), n=14)
    eyes(1.25, -0.88, 0.32, "FFE45A", 0.17, 3)
    box((0, -0.93, 0.8), (0.8, 0.1, 0.14), "2A1A10")


def u_hedge():
    box((0, 0, 1.1), (2.6, 1.1, 2.0), "3F8F35", bev=0.25)
    random.seed(4)
    for i in range(34):
        ball((random.uniform(-1.25, 1.25), random.uniform(-0.62, -0.4), random.uniform(0.2, 2.1)), 0.24, random.choice(("5DB544", "4C9F3C", "6CC650")), low=True)
    for x in (-0.9, -0.3, 0.3, 0.9):
        ball((x, 0, 2.12), 0.42, "5DB544", low=True)
    eyes(1.4, -0.9, 0.45, "FFF27A", 0.18, 3)


def u_treant():
    golem("7A5232", "553722", "FFD75A", "8CFF5A")
    leaves([(0, 0.1, 3.0), (-0.75, 0.1, 2.85), (0.75, 0.1, 2.85), (-1.35, 0, 2.5), (1.35, 0, 2.5), (0, -0.1, 3.5), (0.45, 0, 3.3), (-0.45, 0, 3.3)], "3F8F35", 0.55)


def u_thrall():
    human("E4D3A6", "D2BE8C", "B09A68", "5AF0E0")
    for z, a in ((0.75, 0.1), (1.05, -0.12), (1.35, 0.08), (1.9, 0.12), (2.25, -0.1), (2.42, 0.1)):
        box((0, -0.05, z), (1.22 if z < 1.6 else 1.04, 0.84 if z < 1.6 else 0.9, 0.1), "B09A68", (0, a, 0), 0.02)
    box((0.7, -0.2, 2.2), (0.5, 0.05, 0.14), "D2BE8C", (0, 0.5, 0), 0.02)


def u_scarab():
    for x, y, z, s in ((0, -0.3, 0.6, 1.0), (-1.15, 0.6, 1.45, 0.6), (1.15, 0.6, 1.6, 0.6)):
        for k in (-1, 1):
            ball((x + k * 0.27 * s, y + 0.1 * s, z + 0.1 * s), (0.52 * s, 0.85 * s, 0.55 * s), "2466C8", (0, 0, k * 0.1))
            for j in (-0.4, 0.1, 0.6):
                box((x + k * 0.85 * s, y + j * s, z - 0.3 * s), (0.6 * s, 0.1 * s, 0.1 * s), "E2A92C", (0, k * 0.6, 0), 0.02)
        ball((x, y - 0.8 * s, z), 0.4 * s, "E2A92C")
        eyes(z + 0.1 * s, y - 1.12 * s, 0.17 * s, "FF5A4A", 0.09 * s, 3)
        for k in (-1, 1):
            cyl((x + k * 0.2 * s, y - 1.15 * s, z + 0.35 * s), 0.07 * s, 0.6 * s, "E2A92C", (0.7, k * 0.3, 0), 0.01)


def staff(c, orb, x=1.12):
    cyl((x, -0.45, 1.3), 0.08, 2.7, c)
    ball((x, -0.45, 2.85), 0.3, orb, emit=1.8, low=True)


def u_hex():
    human("B98A5A", "5B2A8C", "E2A92C", "FF62F0", True)
    staff("E2A92C", "D04CFF")


def u_sandgolem():
    golem("DDB26C", "B2854A", "4AE8FF", "4AE8FF")


def u_sunbinder():
    tor((0, 0.55, 2.2), 1.15, 0.12, "FFC52E", emit=0.6)
    for i in range(12):
        a = i / 12 * math.tau
        cyl((math.cos(a) * 1.4, 0.55, 2.2 + math.sin(a) * 1.4), 0.14, 0.4, "FFC52E", (0, pi / 2 - a, 0), 0.01, 4, 0, 0.6)
    human("D9A066", "F4EBDD", "E2A92C", "FFD23A", True)


def u_drummer():
    human("8A5A3A", "1FA79A", "E2A92C", "FFFFFF", glow=0.5)
    cyl((0, -0.85, 0.85), 0.72, 0.75, "C2412D", n=24)
    for z in (0.5, 1.2):
        cyl((0, -0.85, z), 0.77, 0.12, "E2A92C", n=24)
    cyl((0, -0.85, 1.27), 0.66, 0.06, "FFF1D6", n=24)
    ball((0, 0, 2.52), (0.62, 0.58, 0.3), "F4EBDD")


def u_watcher():
    ball((0, 0, 1.6), 1.25, "F4E6C8")
    ball((0, -0.75, 1.6), (0.72, 0.6, 0.72), "F0A020", emit=0.4)
    ball((0, -1.2, 1.6), (0.2, 0.2, 0.52), "190A1E")
    tor((0, 0, 1.6), 1.42, 0.16, "C98A2A")
    for i in range(10):
        a = i / 10 * math.tau
        cyl((math.cos(a) * 1.75, 0, 1.6 + math.sin(a) * 1.75), 0.2, 0.6, "E2A92C", (0, pi / 2 - a, 0), 0.01, 4, 0, 0.3)


def u_imp():
    ball((0, 0, 1), (1.15, 1.05, 1.05), "EAF6FF")
    for s in (-1, 1):
        cyl((s * 0.62, 0, 2.05), 0.22, 0.7, "58B8F0", (0, s * 0.4, 0), 0.01)
        ball((s * 1.15, -0.3, 0.85), 0.32, "D3EBFB")
        ball((s * 0.5, -0.35, -0.05), (0.36, 0.5, 0.22), "58B8F0")
        ball((s * 0.4, -0.93, 1.2), (0.17, 0.1, 0.24), "12243E")
    box((0, -1.02, 0.72), (0.62, 0.1, 0.12), "12243E")
    for x in (-0.15, 0.15):
        box((x, -1.06, 0.66), (0.12, 0.08, 0.16), "FFFFFF", bev=0.02)


def u_frostarcher():
    human("BFE3F5", "2C6FB8", "DDF3FF", "9DF6FF", True)
    tor((1.15, -0.5, 1.5), 1.0, 0.09, "8FE3FF", (pi / 2, 0, 0), 0.5)
    box((0.85, -0.5, 1.5), (2.0, 0.08, 0.08), "F4FBFF")


def u_hedgehog():
    random.seed(9)
    for i in range(46):
        a, b = random.uniform(0, pi), random.uniform(-0.2, pi)
        d = Vector((math.cos(a) * math.cos(b - 0.4), 0.25 + abs(math.sin(a)) * 0.8, abs(math.sin(b)))).normalized()
        cyl(Vector((0, 0.1, 0.9)) + d * 1.2, 0.2, 1.0, random.choice(("6CD0FF", "A8E8FF", "4AA8EE")), d.to_track_quat("Z", "Y").to_euler(), 0.01, 5, 0, 0.15)
    ball((0, 0, 0.85), (1.05, 1.0, 0.9), "3A6EA8")
    ball((0, -0.75, 0.75), (0.6, 0.55, 0.5), "F0DCC4")
    ball((0, -1.32, 0.78), 0.14, "20202C")
    eyes(1.02, -1.16, 0.26, "20202C", 0.11, 0)


def u_yeti():
    golem("EEF6FC", "C8DCEC", "FF6A5A")
    box((0, -0.62, 2.08), (0.6, 0.1, 0.32), "5AA0D8")
    for s in (-1, 1):
        cyl((s * 0.45, -0.2, 2.78), 0.16, 0.6, "8A7A6A", (0, s * 0.5, 0), 0.01)


def u_mender():
    human("BFE3F5", "38BFD0", "F4FBFF", "FFFFFF", True)
    staff("DDF3FF", "7CFFDA")


def u_titan():
    golem("5AA6E8", "2F6CB4", "FFFFFF", "C8F6FF")
    for x, l, h in ((-1.35, -0.4, 1.5), (-0.95, -0.15, 1.1), (1.35, 0.4, 1.5), (0.95, 0.15, 1.1), (0, 0, 1.1)):
        crystal((x, 0.15, 2.65), 0.24, h, "BDF0FF", (0, l, 0))


def u_battery():
    cyl((0, 0, 0.2), 1.0, 0.5, "8A5A2A", n=8)
    cyl((0, 0, 1.2), 0.72, 1.5, "FFB52E", n=24, emit=0.7)
    for z in (0.5, 1.95):
        cyl((0, 0, z), 0.9, 0.25, "E2A92C", n=8)
    cyl((0, 0, 2.25), 0.35, 0.4, "8A5A2A", n=8)
    poly([(0.15, 1.8), (-0.35, 1.1), (-0.02, 1.1), (-0.15, 0.6), (0.38, 1.35), (0.05, 1.35)], 0.15, "FFFFFF", -0.78, 0.02, 1)


def u_bloom():
    for i in range(8):
        a = i / 8 * math.tau
        ball((math.cos(a) * 1.0, 0.1, 1.5 + math.sin(a) * 1.0), (0.55, 0.2, 0.34), "FF7DB8" if i % 2 else "FFA6D0", (0, -a, 0))
    ball((0, -0.1, 1.5), 0.68, "FFE27A", emit=0.4)
    eyes(1.6, -0.72, 0.22, "3A2030", 0.11, 0)
    for s in (-1, 1):
        ball((s * 0.4, 0, 0.1), (0.5, 0.15, 0.22), "5DB544", (0, s * 0.5, 0))
    cyl((0, 0, 0.3), 0.08, 1.0, "4C9F3C")


def u_beacon():
    cyl((0, 0, 0.25), 1.05, 0.5, "7C86A6", n=8)
    cyl((0, 0, 0.75), 0.72, 0.6, "9AA6C8", n=8)
    crystal((0, 0, 1.9), 0.5, 2.0, "6CE0FF", emit=0.9)
    tor((0, 0, 1.75), 0.95, 0.07, "DDF8FF", (0.25, 0.2, 0), 1)


# ---------------------------------------------------------------- symbols and items
def crown():
    poly([(-1.3, 0), (1.3, 0), (1.55, 1.7), (0.75, 0.95), (0, 2.1), (-0.75, 0.95), (-1.55, 1.7)], 0.5, "FFC02E", 0, 0.1)
    poly([(-1.32, -0.35), (1.32, -0.35), (1.32, 0.12), (-1.32, 0.12)], 0.7, "FFA51E", 0, 0.1)
    for x, z in ((-1.55, 1.8), (0, 2.2), (1.55, 1.8)):
        ball((x, 0, z), 0.24, "FFE07A")
    for x, c in ((-0.75, "FF4A5A"), (0, "4AC8FF"), (0.75, "FF4A5A")):
        ball((x, -0.38, -0.1), 0.16, c, emit=0.3)


def coin(x=0, y=0, z=0, r=1.2, rot=(pi / 2, 0, 0)):
    cyl((x, y, z), r, r * 0.26, "FFB21E", rot, n=40, bev=0.08 * r)
    if rot[0] > 1:
        tor((x, y - r * 0.13, z), r * 0.78, r * 0.07, "FFE27A")
        poly([(x + a, z + b) for a, b in star(r * 0.5, 0.5)], 0.1, "FFE27A", y - r * 0.15, 0.03)


def gemstone(c="C23CFF", c2="E58CFF"):
    cyl((0, 0, -0.45), 0.02, 1.5, c, r2=1.2, n=6, bev=0, emit=0.25)
    cyl((0, 0, 0.6), 1.2, 0.6, c2, r2=0.7, n=6, bev=0, emit=0.25)


def gear():
    for i in range(8):
        box((math.sin(i * pi / 4) * 1.05, 0, math.cos(i * pi / 4) * 1.05), (0.5, 0.45, 0.6), "DCE3F0", (0, i * pi / 4, 0), 0.08)
    tor((0, 0, 0), 0.75, 0.34, "DCE3F0")


def play():
    poly([(-0.8, -1.15), (1.15, 0), (-0.8, 1.15)], 0.5, "FFFFFF", 0, 0.16, 0.5)


def backpack():
    box((0, 0, 0), (1.7, 1.0, 1.9), "E07B28", bev=0.35)
    box((0, -0.5, -0.35), (1.2, 0.5, 0.85), "C2611A", bev=0.2)
    box((0, -0.3, 0.65), (1.8, 0.9, 0.75), "F29A44", bev=0.28)
    box((0, -0.82, 0.32), (0.32, 0.12, 0.42), "FFD86A", bev=0.05)
    tor((0, 0.1, 1.1), 0.35, 0.09, "8A4312")
    for s in (-1, 1):
        box((s * 0.95, 0, -0.35), (0.4, 0.7, 0.9), "C2611A", bev=0.15)


def skull():
    ball((0, 0, 0.35), (1.1, 1.0, 1.0), "F3F5FA")
    box((0, -0.25, -0.65), (1.05, 0.9, 0.7), "F3F5FA", bev=0.2)
    for s in (-1, 1):
        ball((s * 0.44, -0.8, 0.22), (0.32, 0.25, 0.35), "141827")
    poly([(-0.14, -0.35), (0.14, -0.35), (0, -0.05)], 0.3, "141827", -0.9, 0.02)
    for x in (-0.3, 0, 0.3):
        box((x, -0.7, -0.85), (0.06, 0.1, 0.35), "141827", bev=0)


def cart():
    c = "FFB02E"
    poly([(-0.95, 0.75), (1.35, 0.75), (1.05, -0.4), (-0.65, -0.4)], 0.6, c, 0, 0.1)
    poly([(-1.6, 1.25), (-1.6, 0.98), (-1.12, 0.98), (-0.72, -0.8), (-0.42, -0.72), (-0.9, 1.25)], 0.35, c, 0, 0.06)
    box((0.15, 0, -0.75), (1.6, 0.35, 0.2), c)
    for x in (-0.4, 0.85):
        cyl((x, 0, -1.15), 0.28, 0.4, "FFFFFF", (pi / 2, 0, 0))
    for x in (-0.3, 0.2, 0.7):
        box((x, -0.32, 0.18), (0.1, 0.1, 0.85), "B86A10", bev=0)


def tools():
    for s in (-1, 1):
        a = s * pi / 4
        o = Vector((math.sin(a), 0, math.cos(a)))
        y = 0.2 * s
        box((0, y, -0.1), (0.26, 0.26, 2.7), "B9763E", (0, a, 0))
        p = o * 1.15
        if s > 0:
            box((p.x, y, p.z), (1.3, 0.6, 0.6), "DCE3F0", (0, a, 0), 0.1)
        else:
            poly([(p.x + x * math.cos(a) + z * math.sin(a), p.z - x * math.sin(a) + z * math.cos(a)) for x, z in ((-0.95, -0.25), (-0.3, 0.3), (0.3, 0.3), (0.95, -0.25), (0.3, 0.0), (-0.3, 0.0))], 0.4, "DCE3F0", y, 0.05)


def person(c="3FD35A", plus=False):
    ball((0, 0, 0.75), 0.6, c)
    ball((0, 0, -0.75), (1.05, 0.6, 0.85), c)
    box((0, 0, -1.35), (2.2, 1.3, 0.8), c, bev=0.1) if False else None
    if plus:
        box((1.25, -0.4, 0.3), (0.95, 0.3, 0.3), "FFFFFF")
        box((1.25, -0.4, 0.3), (0.3, 0.3, 0.95), "FFFFFF")


def upman():
    ball((0, 0, 1.15), 0.42, "3FE05A")
    poly([(-0.3, 0.7), (-1.25, 0.95), (-1.35, 0.6), (-0.42, 0.2), (-0.75, -1.2), (-0.35, -1.3), (0, -0.3), (0.35, -1.3), (0.75, -1.2), (0.42, 0.2), (1.35, 0.6), (1.25, 0.95), (0.3, 0.7)], 0.45, "3FE05A", 0, 0.12)


def bigstar():
    poly(star(1.35, 0.5), 0.6, "FFB52E", 0, 0.14)
    poly(star(0.75, 0.5), 0.3, "FFE27A", -0.3, 0.06)


def potion(c, c2):
    ball((0, 0, -0.35), (1.1, 1.0, 1.0), c, emit=0.25)
    cyl((0, 0, 0.75), 0.4, 0.7, c2, n=24)
    tor((0, 0, 1.08), 0.42, 0.1, "FFFFFF", (0, 0, 0))
    cyl((0, 0, 1.35), 0.32, 0.55, "B9763E", r2=0.38, n=16)
    ball((-0.42, -0.85, 0.0), (0.2, 0.1, 0.34), "FFFFFF", (0, 0.4, 0), 0.8)
    ball((0.35, -0.9, -0.55), 0.12, c2, emit=0.6)
    ball((0.1, -0.98, -0.25), 0.08, c2, emit=0.6)


def leave():
    c = "FFFFFF"
    poly([(-0.1, 1.2), (-1.25, 1.2), (-1.25, -1.2), (-0.1, -1.2), (-0.1, -0.85), (-0.9, -0.85), (-0.9, 0.85), (-0.1, 0.85)], 0.4, c, 0, 0.06)
    poly([(-0.45, 0.22), (0.5, 0.22), (0.5, 0.72), (1.35, 0), (0.5, -0.72), (0.5, -0.22), (-0.45, -0.22)], 0.4, c, 0, 0.06)


def sword():
    a = pi / 4
    f = lambda pts: [(x * math.cos(a) + z * math.sin(a), -x * math.sin(a) + z * math.cos(a)) for x, z in pts]
    poly(f([(-0.24, -0.5), (0.24, -0.5), (0.24, 1.6), (0, 2.0), (-0.24, 1.6)]), 0.22, "E6EEFA", 0, 0.08)
    poly(f([(-0.7, -0.75), (0.7, -0.75), (0.7, -0.45), (-0.7, -0.45)]), 0.4, "FFB52E", 0, 0.08)
    poly(f([(-0.15, -1.4), (0.15, -1.4), (0.15, -0.7), (-0.15, -0.7)]), 0.3, "9A5A2E", 0, 0.06)
    p = f([(0, -1.5)])[0]
    ball((p[0], 0, p[1]), 0.22, "FFB52E")


def heart():
    pts = [(0.085 * 16 * math.sin(t) ** 3, 0.085 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))) for t in [i / 48 * math.tau for i in range(48)]]
    poly(pts, 0.7, "FF3346", 0, 0.24, 0.1)
    ball((-0.55, -0.36, 0.55), (0.26, 0.1, 0.2), "FFC2C8", (0, -0.6, 0), 0.5)


def bolt(c="FFC52E"):
    poly([(0.35, 1.5), (-0.85, -0.15), (-0.12, -0.15), (-0.45, -1.5), (0.9, 0.35), (0.12, 0.35), (0.75, 1.5)], 0.5, c, 0, 0.1, 0.3)


def rook(stone="8FA0E0", dark="6474BE"):
    cyl((0, 0, -1.2), 1.0, 0.4, dark, n=8)
    cyl((0, 0, -0.2), 0.75, 1.7, stone, r2=0.62, n=8)
    cyl((0, 0, 0.75), 0.95, 0.35, dark, n=8)
    for i in range(6):
        a = i * pi / 3 + pi / 6
        box((math.cos(a) * 0.72, math.sin(a) * 0.72, 1.12), (0.42, 0.42, 0.5), stone, (0, 0, a))
    box((0, -0.7, -0.1), (0.24, 0.12, 0.55), "FFD75A", bev=0.05, emit=1)


def lock():
    tor((0, 0, 0.45), 0.6, 0.16, "C4CDDE")
    box((0, -0.02, -0.35), (1.7, 0.8, 1.35), "9AA6BE", bev=0.18)
    cyl((0, -0.42, -0.2), 0.2, 0.12, "20263A", (pi / 2, 0, 0))
    box((0, -0.42, -0.5), (0.16, 0.12, 0.45), "20263A", bev=0.02)


def boot():
    poly([(-0.75, 1.3), (0.25, 1.3), (0.3, 0.0), (1.2, -0.35), (1.35, -0.85), (-0.8, -0.85)], 0.85, "C87A34", 0, 0.16)
    poly([(-0.9, -0.8), (1.45, -0.8), (1.45, -1.12), (-0.9, -1.12)], 1.0, "6A3C1A", 0, 0.08)
    poly([(-0.88, 1.0), (0.38, 1.0), (0.38, 1.4), (-0.88, 1.4)], 1.0, "F0B25A", 0, 0.1)


def uparrow():
    poly([(0, 1.4), (1.25, 0.15), (0.5, 0.15), (0.5, -1.3), (-0.5, -1.3), (-0.5, 0.15), (-1.25, 0.15)], 0.5, "B04CFF", 0, 0.12, 0.35)


def gamepad():
    c = "FFFFFF"
    poly([(-0.9, 0.7), (0.9, 0.7), (1.35, 0.3), (1.6, -0.85), (1.15, -1.0), (0.6, -0.35), (-0.6, -0.35), (-1.15, -1.0), (-1.6, -0.85), (-1.35, 0.3)], 0.5, c, 0, 0.2)
    box((-0.7, -0.3, 0.22), (0.55, 0.14, 0.18), "26304C", bev=0.03)
    box((-0.7, -0.3, 0.22), (0.18, 0.14, 0.55), "26304C", bev=0.03)
    for x, z in ((0.55, 0.22), (0.9, 0.22), (0.72, 0.42), (0.72, 0.02)):
        ball((x, -0.27, z), 0.1, "26304C")


def speaker():
    c = "FFFFFF"
    poly([(-1.3, 0.42), (-0.7, 0.42), (0.1, 1.15), (0.1, -1.15), (-0.7, -0.42), (-1.3, -0.42)], 0.5, c, 0, 0.1)
    for r in (0.65, 1.2):
        o = ring(r + 0.11, 12, 0.1, 0, -0.75, 0.75)
        i = ring(r - 0.11, 12, 0.1, 0, -0.75, 0.75)
        poly(o + i[::-1], 0.35, c, 0, 0.04)


def monitor():
    poly([(-1.45, 1.05), (1.45, 1.05), (1.45, -0.7), (-1.45, -0.7)], 0.3, "FFFFFF", 0, 0.1)
    poly([(-1.2, 0.82), (1.2, 0.82), (1.2, -0.46), (-1.2, -0.46)], 0.2, "26304C", -0.1, 0.03)
    box((0, 0, -0.95), (0.4, 0.25, 0.5), "FFFFFF")
    box((0, 0, -1.2), (1.3, 0.5, 0.18), "FFFFFF")


def shield(c="FFFFFF", c2="DCE3F0", mark=None):
    pts = [(0, 1.35), (1.15, 0.95), (1.1, -0.2), (0.7, -0.95), (0, -1.45), (-0.7, -0.95), (-1.1, -0.2), (-1.15, 0.95)]
    poly(pts, 0.5, c, 0, 0.12)
    poly([(x * 0.76, z * 0.76) for x, z in pts], 0.3, c2, -0.2, 0.06)
    if mark:
        box((0, -0.4, 0), (0.24, 0.16, 1.3), mark, bev=0.03)
        box((0, -0.4, 0.15), (1.1, 0.16, 0.24), mark, bev=0.03)


def clock():
    tor((0, 0, 0), 1.0, 0.2, "FFFFFF")
    cyl((0, 0.05, 0), 0.95, 0.1, "26304C", (pi / 2, 0, 0))
    box((0, -0.1, 0.3), (0.16, 0.1, 0.7), "FFFFFF", bev=0.02)
    box((0.22, -0.1, 0), (0.5, 0.1, 0.16), "FFFFFF", bev=0.02)
    box((0, 0, 1.32), (0.4, 0.3, 0.3), "FFFFFF")


def text(t, size, color, y, z=0.0, emit=0.3):
    cu = bpy.data.curves.new("t", "FONT")
    cu.body, cu.align_x, cu.align_y, cu.size, cu.extrude, cu.offset, cu.bevel_depth = t, "CENTER", "CENTER", size, 0.08, 0.05, 0.015
    o = bpy.data.objects.new("t", cu)
    S.collection.objects.link(o)
    o.rotation_euler, o.location = (pi / 2, 0, 0), (0, y, z)
    o.data.materials.append(mat(color, emit))


def xpstar():
    poly(star(1.6, 0.6), 0.6, "7A4CF0", 0, 0.16, 0.2)
    poly(star(1.35, 0.6), 0.3, "A98CFF", -0.25, 0.06, 0.1)
    text("XP", 1.05, "FFFFFF", -0.5, -0.05, 0.8)


def coinpile():
    random.seed(3)
    for x, y, n in ((-0.75, 0.3, 4), (0.5, 0.4, 6), (1.15, -0.2, 3), (-0.1, -0.35, 3), (-1.2, -0.4, 2)):
        for i in range(n):
            cyl((x + random.uniform(-0.05, 0.05), y, i * 0.27), 0.58, 0.24, "FFB21E", n=28, bev=0.06)
    coin(0.1, -0.95, 0.45, 0.62, (pi / 2 - 0.25, 0, 0))


def bag():
    ball((0, 0, -0.3), (1.15, 0.95, 1.05), "B9763E")
    cyl((0, 0, 0.75), 0.45, 0.5, "B9763E", r2=0.75, n=16)
    tor((0, 0, 0.62), 0.48, 0.12, "FFD86A", (0, 0, 0))
    poly(star(0.45, 0.5, 5, 0, -0.35), 0.15, "FFD86A", -0.98, 0.04)


def crate(wood, dark, glow, metal):
    box((0, 0, -0.25), (2.5, 1.7, 1.3), wood, bev=0.1)
    cyl((0, 0, 0.42), 0.86, 2.5, wood, (0, pi / 2, 0), n=16, bev=0.08)
    for x in (-1.0, 0, 1.0):
        box((x, 0, -0.25), (0.3, 1.82, 1.38), metal, bev=0.05)
        cyl((x, 0, 0.42), 0.93, 0.3, metal, (0, pi / 2, 0), n=16)
    box((0, 0, 0.4), (2.62, 1.86, 0.16), dark, bev=0.04)
    box((0, -0.95, 0.35), (0.62, 0.2, 0.68), metal, bev=0.08)
    box((0, -1.07, 0.35), (0.3, 0.14, 0.3), glow, (0, pi / 4, 0), 0.04, 2.5)
    for x in (-0.5, 0.5):
        box((x, -0.87, -0.3), (0.3, 0.1, 0.3), glow, (0, pi / 4, 0), 0.04, 1.2)


def rune(c, dark, kind):
    poly([(0, 1.5), (1.2, 0), (0, -1.5), (-1.2, 0)], 0.5, dark, 0, 0.14)
    poly([(0, 1.18), (0.93, 0), (0, -1.18), (-0.93, 0)], 0.3, c, -0.2, 0.08, 0.35)
    w = "FFFFFF"
    if kind == "dmg":
        poly([(-0.1, -0.35), (0.1, -0.35), (0.1, 0.5), (0, 0.7), (-0.1, 0.5)], 0.15, w, -0.42, 0.02, 0.8)
        box((0, -0.42, -0.36), (0.6, 0.15, 0.13), w, bev=0.02, emit=0.8)
        box((0, -0.42, -0.56), (0.14, 0.15, 0.3), w, bev=0.02, emit=0.8)
    elif kind == "hp":
        poly([(0, 0.55), (0.45, 0.35), (0.38, -0.2), (0, -0.6), (-0.38, -0.2), (-0.45, 0.35)], 0.15, w, -0.42, 0.03, 0.8)
    else:
        for z in (-0.4, 0.0):
            poly([(-0.42, z), (0, z + 0.4), (0.42, z), (0.42, z + 0.24), (0, z + 0.64), (-0.42, z + 0.24)], 0.15, w, -0.42, 0.02, 0.8)


def energy():
    ball((0, 0, 0), 1.3, "2A7CF0", emit=0.35)
    poly([(x * 0.62, z * 0.62) for x, z in ((0.35, 1.5), (-0.85, -0.15), (-0.12, -0.15), (-0.45, -1.5), (0.9, 0.35), (0.12, 0.35), (0.75, 1.5))], 0.3, "FFFFFF", -1.2, 0.05, 1)


def tower(stone, dark, roof, glow, kind):
    for z, w, c in ((0, 1.9, dark), (0.55, 1.5, stone), (1.25, 1.4, stone), (1.95, 1.35, dark), (2.6, 1.75, stone)):
        box((0, 0, z), (w, w, 0.72), c, bev=0.09)
    for x in (-0.68, 0.68):
        for y in (-0.68, 0.68):
            box((x, y, 3.1), (0.42, 0.42, 0.5), dark)
    box((0, -0.74, 1.3), (0.4, 0.1, 0.8), "20202C", bev=0.03)
    poly([(-0.35, 2.4), (0.35, 2.4), (0.35, 1.7), (0, 1.35), (-0.35, 1.7)], 0.08, roof, -0.95, 0.02)
    if kind == "bow":
        box((0, -0.3, 3.45), (0.3, 1.8, 0.25), "8A5A34")
        for s in (-1, 1):
            box((s * 0.6, -0.85, 3.45), (1.3, 0.16, 0.18), "8A5A34", (0, 0, s * 0.45))
    elif kind == "sun":
        ball((0, 0, 3.75), 0.6, glow, emit=0.8)
        tor((0, 0, 3.75), 0.85, 0.09, "E2A92C", (1.1, 0.3, 0))
    else:
        crystal((0, 0, 3.7), 0.42, 1.8, glow, emit=0.6)


def trophybanner():
    """Victory plate: golden wings, crown and an empty dark board for the word."""
    for s in (-1, 1):
        for i in range(5):
            a = 0.12 + i * 0.2
            L = 3.4 - i * 0.42
            c, d = math.cos(a), math.sin(a)
            bx, bz = 3.1, 0.05 + i * 0.32
            pts = [(bx, bz - 0.25), (bx + c * L * 0.75, bz + d * L * 0.75 - 0.3), (bx + c * L, bz + d * L + 0.1), (bx + c * L * 0.6, bz + d * L * 0.6 + 0.32), (bx, bz + 0.3)]
            poly([(s * x, z) for x, z in pts], 0.3, "FFB52E" if i % 2 else "FFCB52", 0.35 + i * 0.12, 0.07)
        poly([(s * 3.0, -0.6), (s * 5.0, -1.0), (s * 4.6, -1.5), (s * 5.0, -2.1), (s * 3.0, -1.7)], 0.3, "D98A12", 0.7, 0.08)
    poly([(-3.7, -1.35), (3.7, -1.35), (4.0, 0), (3.7, 1.35), (-3.7, 1.35), (-4.0, 0)], 0.6, "FFB52E", 0, 0.16)
    poly([(-3.35, -1.0), (3.35, -1.0), (3.6, 0), (3.35, 1.0), (-3.35, 1.0), (-3.6, 0)], 0.3, "3A2113", -0.25, 0.08)
    poly([(x * 1.0, z + 1.55) for x, z in ((-1.2, 0), (1.2, 0), (1.5, 1.6), (0.72, 0.85), (0, 2.0), (-0.72, 0.85), (-1.5, 1.6))], 0.5, "FFCB52", -0.1, 0.1)
    for x, z in ((-1.5, 3.2), (0, 3.65), (1.5, 3.2)):
        ball((x, -0.1, z), 0.22, "FFE9A0")
    ball((0, -0.42, 2.05), 0.26, "4AC8FF", emit=0.5)


# ---------------------------------------------------------------- map pictures
def tree(x, y, z, s, c="4FA83E", snow=False):
    cyl((x, y, z + 0.4 * s), 0.12 * s, 0.8 * s, "6A4428", n=8)
    if snow:
        for i in range(3):
            cyl((x, y, z + (0.9 + i * 0.5) * s), (0.75 - i * 0.18) * s, 0.8 * s, ("2F7C84", "3C949A", "EAF6FF")[i], r2=0.02, n=8, bev=0)
    else:
        ball((x, y, z + 1.2 * s), 0.62 * s, c, low=True)
        ball((x + 0.35 * s, y - 0.1, z + 0.95 * s), 0.42 * s, "66C04E", low=True)


def island(top, side, side2, x=0, y=0, z=0, r=4.0):
    cyl((x, y, z), r, 0.7, top, n=14, bev=0.12)
    random.seed(int(r * 10 + x * 7))
    cyl((x, y, z - 1.2), r * 0.62, 1.9, side, (pi, 0, 0), r * 0.95, 11, 0.05)
    for i in range(9):
        a = i / 9 * math.tau
        cyl((x + math.cos(a) * r * 0.6, y + math.sin(a) * r * 0.6, z - 1.9), r * 0.24, random.uniform(1.8, 3.2), (side, side2)[i % 2], (pi, 0, 0), 0.05, 6, 0)


def keep(x, y, z, stone, dark, roof, glow, s=1.0):
    for dx, dy, h, r in ((-1.5, 0, 2.4, 0.55), (1.5, 0, 2.4, 0.55), (0, 0.7, 4.0, 0.85), (-0.85, 0.35, 3.1, 0.45), (0.85, 0.35, 3.1, 0.45)):
        cyl((x + dx * s, y + dy * s, z + h / 2 * s), r * s, h * s, stone, n=10, bev=0.04)
        cyl((x + dx * s, y + dy * s, z + h * s), r * 1.2 * s, 0.25 * s, dark, n=10, bev=0.03)
        cyl((x + dx * s, y + dy * s, z + (h + 0.75) * s), r * 1.2 * s, 1.35 * s, roof, r2=0.02, n=10, bev=0)
        box((x + dx * s, y + (dy - r) * s, z + h * 0.72 * s), (0.18 * s, 0.1, 0.35 * s), glow, bev=0.03, emit=3)
    box((x, y - 0.1, z + 0.85 * s), (2.7 * s, 0.7 * s, 1.7 * s), stone, bev=0.05)
    box((x, y - 0.5 * s, z + 0.6 * s), (0.75 * s, 0.1, 1.15 * s), glow, bev=0.04, emit=1.6)


def map_moss():
    island("6CC24A", "9A8A78", "7E7062")
    island("5DB23F", "9A8A78", "7E7062", -4.6, 3.5, 1.6, 1.7)
    island("5DB23F", "9A8A78", "7E7062", 4.8, 4.0, 2.3, 1.5)
    keep(0, 0.9, 0.35, "B9B6A8", "8E8C80", "3F8F5A", "FFE27A", 1.05)
    for x, y, s in ((-2.7, -0.6, 1.3), (2.8, -0.5, 1.4), (-1.9, -2.3, 1.0), (2.1, -2.4, 1.0), (-3.1, 1.4, 1.3), (3.0, 1.6, 1.2)):
        tree(x, y, 0.3, s)
    for t in range(7):
        box((math.sin(t * 0.9) * 0.45, -3.4 + t * 0.48, 0.38), (0.9, 0.42, 0.1), "E3CF8E", (0, 0, 0.15 * math.sin(t)), 0.04)
    tree(-4.6, 3.3, 1.9, 1.3); tree(4.8, 3.9, 2.6, 1.2)
    for x, y in ((-1.1, -2.9), (1.2, -1.4)):
        cyl((x, y, 0.55), 0.1, 0.45, "F3E3C8", n=8); ball((x, y, 0.8), (0.3, 0.3, 0.2), "E0392F")


def map_sun():
    island("EBC87C", "C98F52", "A97040")
    island("E3BC6E", "C98F52", "A97040", -4.7, 3.6, 1.4, 1.6)
    island("E3BC6E", "C98F52", "A97040", 4.8, 3.6, 2.2, 1.6)
    for i in range(6):
        box((0, 1.0, 0.6 + i * 0.52), (4.4 - i * 0.7, 3.4 - i * 0.55, 0.54), ("E0B060", "D09A4C")[i % 2], bev=0.04)
    box((0, -0.75, 1.0), (0.9, 0.3, 1.3), "5A2A18", bev=0.05)
    box((0, -0.86, 0.95), (0.6, 0.2, 1.05), "FF8A3A", bev=0.03, emit=1.8)
    ball((0, 0.8, 4.7), 0.6, "FF9A2E", emit=1.6)
    tor((0, 0.8, 4.7), 0.95, 0.1, "FFD23A", emit=0.8)
    for x, y in ((-2.9, -0.4), (2.9, -0.4)):
        box((x, y, 1.3), (0.5, 0.5, 2.2), "E9C078"); cyl((x, y, 2.65), 0.36, 0.6, "FFD23A", (0, 0, pi / 4), 0.01, 4, 0)
    for x, y in ((-2.0, -2.2), (2.2, -2.0), (-4.7, 3.4)):
        z = 0.35 if y < 0 else 1.75
        cyl((x, y, z + 0.6), 0.2, 1.3, "4E9A4C", n=8, bev=0.08); box((x + 0.3, y, z + 0.7), (0.5, 0.2, 0.2), "4E9A4C"); box((x + 0.48, y, z + 0.95), (0.2, 0.2, 0.6), "4E9A4C")
    for s in (-1, 1):
        cyl((s * 1.3, -2.8, 0.34), 0.65, 0.08, "39B8E0", n=16, emit=0.3)
    for t in range(6):
        box((0, -3.4 + t * 0.48, 0.38), (0.9, 0.42, 0.1), "FBE9B8", bev=0.04)


def map_rime():
    island("EAF6FF", "7FB2E0", "5C8EC4")
    island("DDF0FF", "7FB2E0", "5C8EC4", -4.6, 3.6, 1.9, 1.6)
    island("DDF0FF", "7FB2E0", "5C8EC4", 4.8, 3.8, 1.3, 1.6)
    keep(0, 0.9, 0.35, "8FC6F0", "6AA4DA", "3A78C8", "C8FAFF", 1.05)
    for x, y, h, l in ((-2.5, 0.8, 2.8, -0.2), (2.5, 0.8, 2.8, 0.2), (-3.1, 0.1, 1.8, -0.4), (3.1, 0.1, 1.8, 0.4), (-4.6, 3.6, 2.2, 0), (4.8, 3.8, 2.4, 0.1)):
        crystal((x, y, (0.9 if y < 3 else 3.0)), 0.36, h, "7CDCFF", (0, l, 0), 0.5)
    for x, y, s in ((-2.3, -1.7, 1.0), (2.4, -1.8, 1.05), (-1.6, -2.8, 0.75), (1.7, -2.9, 0.75)):
        tree(x, y, 0.3, s, snow=True)
    for t in range(6):
        box((math.sin(t) * 0.25, -3.4 + t * 0.48, 0.38), (0.9, 0.42, 0.1), "A8D6F4", bev=0.04)


OBJ, FLAT = (0.32, -1, 0.26), (0.16, -1, 0.1)
ICONS = [
    ("Crown", crown, FLAT), ("Coin", lambda: coin(), FLAT), ("Gem", gemstone, OBJ), ("Gear", gear, FLAT), ("Play", play, FLAT),
    ("Backpack", backpack, OBJ), ("Skull", skull, FLAT), ("Cart", cart, FLAT), ("Tools", tools, FLAT), ("Upgrades", upman, FLAT),
    ("Star", bigstar, FLAT), ("PotionPink", lambda: potion("E84CC8", "FF9CE8"), OBJ), ("Invite", lambda: person("FFFFFF", True), FLAT),
    ("Leave", leave, FLAT), ("Sword", sword, FLAT), ("Heart", heart, FLAT), ("Bolt", bolt, FLAT), ("Rook", rook, OBJ), ("Lock", lock, OBJ),
    ("Boot", boot, FLAT), ("UpArrow", uparrow, FLAT), ("Gamepad", gamepad, FLAT), ("Speaker", speaker, FLAT), ("Monitor", monitor, FLAT),
    ("Shield", lambda: shield(), FLAT), ("Clock", clock, FLAT), ("XPStar", xpstar, FLAT), ("CoinPile", coinpile, (0.2, -1, 0.5)), ("Bag", bag, OBJ),
    ("Person", lambda: person(), FLAT), ("Energy", energy, FLAT), ("ShieldBlue", lambda: shield("2A8CF0", "6CC6FF", "FFFFFF"), FLAT),
    ("CrateMossgate", lambda: crate("5E8A4A", "3A5A30", "B6FF5A", "C98A2A"), OBJ), ("CrateSunscar", lambda: crate("C9813C", "8A4F20", "FFD23A", "F0C04A"), OBJ),
    ("CrateRimefall", lambda: crate("3E78C4", "244E8C", "9DF6FF", "C8DCEC"), OBJ),
    ("RuneDamage", lambda: rune("FF3A44", "8C1622", "dmg"), FLAT), ("RuneHealth", lambda: rune("2E9CFF", "174A94", "hp"), FLAT), ("RuneSpeed", lambda: rune("3FD35A", "1B7030", "spd"), FLAT),
    ("PotionDamage", lambda: potion("E8303A", "FF8A90"), OBJ), ("PotionHealth", lambda: potion("2E8CFF", "9CD2FF"), OBJ), ("PotionSpeed", lambda: potion("3FC84A", "A8F09C"), OBJ),
    ("VerdantSeed", lambda: cluster("5FE04A", "A6FF6A"), OBJ), ("Sunstone", lambda: cluster("FF9A1E", "FFD23A"), OBJ), ("FrostCore", lambda: cluster("3FB4FF", "A8F0FF"), OBJ),
    ("TowerMossgate", lambda: tower("B9B6A8", "8E8C80", "3F8F5A", "FFFFFF", "bow"), OBJ), ("TowerSunscar", lambda: tower("E9C078", "C9964E", "C2412D", "FF9A2E", "sun"), OBJ),
    ("TowerRimefall", lambda: tower("A8C8EC", "7C9CD0", "2F6CC8", "7CE4FF", "ice"), OBJ),
    ("Sproutling", u_sproutling, OBJ), ("PebbleSlinger", u_pebble, OBJ), ("Barkback", u_barkback, OBJ), ("ShroomBomber", u_shroom, OBJ), ("RollingLog", u_log, OBJ),
    ("HedgeWall", u_hedge, OBJ), ("ElderTreant", u_treant, OBJ), ("WrappedThrall", u_thrall, OBJ), ("ScarabSwarm", u_scarab, (0.45, -1, 0.5)), ("HexPriest", u_hex, OBJ),
    ("SandstoneGolem", u_sandgolem, OBJ), ("Sunbinder", u_sunbinder, OBJ), ("OasisDrummer", u_drummer, OBJ), ("DesertWatcher", u_watcher, OBJ), ("SnowballImp", u_imp, OBJ),
    ("FrostArcher", u_frostarcher, OBJ), ("IcicleHedgehog", u_hedgehog, OBJ), ("YetiBrute", u_yeti, OBJ), ("GlacierMender", u_mender, OBJ), ("AvalancheTitan", u_titan, OBJ),
    ("SunBattery", u_battery, OBJ), ("BloomSpirit", u_bloom, OBJ), ("FrostBeacon", u_beacon, OBJ),
    ("VictoryBanner", trophybanner, (0, -1, 0.04)), ("MapMossgateMeadows", map_moss, (0.1, -1, 0.42)), ("MapSunscarDunes", map_sun, (0.1, -1, 0.42)), ("MapRimefallPass", map_rime, (0.1, -1, 0.42)),
]

# ---------------------------------------------------------------- render
w = bpy.data.worlds.new("w")
S.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.75, 0.82, 1, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = 0.55
S.render.engine = "BLENDER_EEVEE"
S.render.film_transparent = True
S.render.image_settings.color_mode = "RGBA"
S.view_settings.view_transform = "Standard"
S.eevee.taa_render_samples = 24
keepers = []
for energy_, rot in ((3.0, (0.75, 0.25, -0.5)), (1.6, (-1.0, 0.3, 2.6)), (0.8, (1.2, 0, 1.0))):
    L = bpy.data.objects.new("l", bpy.data.lights.new("l", "SUN"))
    L.data.energy, L.rotation_euler = energy_, rot
    S.collection.objects.link(L)
    keepers.append(L)
cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
cam.data.type = "ORTHO"
S.collection.objects.link(cam)
S.camera = cam
keepers.append(cam)

if __name__ == "__main__":
    for index, (name, make, view) in enumerate(ICONS):
        if index % PARTS != PART:
            continue
        for o in list(S.objects):
            if o not in keepers:
                bpy.data.objects.remove(o)
        make()
        bpy.context.view_layer.update()
        wide = {"VictoryBanner": (1024, 512)}.get(name, (512, 384) if name.startswith("Map") else (256, 256))
        S.render.resolution_x, S.render.resolution_y = wide
        d = Vector(view).normalized()
        q = (-d).to_track_quat("-Z", "Y")
        inv = q.to_matrix().transposed()
        pts = [inv @ (o.matrix_world @ v.co) for o in S.objects if o.type == "MESH" for v in o.data.vertices]
        lo, hi = [min(p[i] for p in pts) for i in range(2)], [max(p[i] for p in pts) for i in range(2)]
        ww, hh = hi[0] - lo[0], hi[1] - lo[1]
        k = wide[0] / wide[1]
        cam.data.ortho_scale = max(ww, hh * k) * (1.0 if name.startswith("Map") else 1.09)
        cam.rotation_euler = q.to_euler()
        cam.location = q.to_matrix() @ Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, 0)) + d * 60
        S.render.filepath = os.path.join(OUT, name + ".png")
        bpy.ops.render.render(write_still=True)
    print("ICONS", PART, "done")
