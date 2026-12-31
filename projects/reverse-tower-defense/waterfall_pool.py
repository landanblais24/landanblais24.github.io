# Waterfall pools for the lobby: stone-rimmed pool -> banked channel -> rock spout, and ONE water
# surface that runs through all of it and curls over the lip into the fall.
# Run:  blender -b --factory-startup --python waterfall_pool.py -- <out.glb> <preview.png>
# Two sizes: "Pool" (main island) and "PoolSmall" (castle hill).
# 1 unit = 1 stud. Origin = middle of the pool at ground level; the water flows towards -Y.
# Meshes are named <Pool>_<Role>; Studio paints them by role (LobbyBuilder POOL_COLORS).
import bpy, bmesh, math, random, sys
from mathutils import Vector, Matrix, noise

argv = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
WATER_Z = 1.0          # water level above the grass
HW = 4.0               # half width of the channel's water
CURL = 1.3             # radius of the bend over the lip

COLORS = {"Stone": "B4ABCB", "StoneLight": "CBC4DD", "StoneDark": "8B80A6", "Rock": "9A91B2", "Moss": "6FBF45",
          "Bed": "2F8FC4", "Pebble": "7FB2CF", "Water": "57C4F2", "Lily": "4CA83A", "Petal": "FF9ED2"}


def lin(h):
    return tuple(((int(h[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (0, 2, 4)) + (1,)


MATS = {}
for k, h in COLORS.items():
    m = bpy.data.materials.new(k)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin(h)
    b.inputs["Roughness"].default_value = 0.1 if k == "Water" else 0.85
    MATS[k] = m


def build(name, R, LIP, seed, offset):
    """R: pool water radius. LIP: distance from the pool's middle to where the water bends over."""
    rng = random.Random(seed)
    bms = {k: bmesh.new() for k in COLORS}
    half = math.asin(HW / R)                      # the channel opens from the pool here
    y0 = -math.cos(half) * R

    def rock(role, pos, size, rz=0.0, tilt=0.0, bevel=0.22, rough=0.12):
        """A chunky worn stone: a cube, bevelled, with every corner nudged."""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
            v.co += Vector([rng.uniform(-rough, rough) * s for s in size])
            if v.co.z > 0:
                v.co.x *= 0.88
                v.co.y *= 0.88
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel * min(size), segments=2, affect="EDGES", profile=0.6)
        bm.transform(Matrix.Translation(pos) @ Matrix.Rotation(rz, 4, "Z") @ Matrix.Rotation(tilt, 4, "X"))
        me = bpy.data.meshes.new("t")
        bm.to_mesh(me)
        bms[role].from_mesh(me)
        bpy.data.meshes.remove(me)
        bm.free()

    def lump(role, pos, size, sub=1, rough=0.16):
        """A faceted boulder / moss cushion."""
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        spin = Matrix.Rotation(rng.uniform(0, math.tau), 3, "Z")
        for v in bm.verts:
            c = spin @ (v.co * (1 + rng.uniform(-rough, rough)))
            v.co = Vector((c.x * size[0], c.y * size[1], c.z * size[2])) + Vector(pos)
        me = bpy.data.meshes.new("t")
        bm.to_mesh(me)
        bms[role].from_mesh(me)
        bpy.data.meshes.remove(me)
        bm.free()

    tone = lambda: rng.choice(("Stone", "Stone", "StoneLight", "StoneDark"))

    # ------------------------------------------------ outline shared by bed and water
    def outline(grow):
        pts = []
        n = 40
        r, hw = R + grow, HW + grow
        h = math.asin(hw / r)
        for i in range(n + 1):
            a = -math.pi / 2 + h + (math.tau - 2 * h) * i / n      # round the pool, open side at -Y
            pts.append((math.cos(a) * r, math.sin(a) * r))
        return pts, hw

    # bed: a low solid tray the water sits in
    pts, hw = outline(0.9)
    ring = pts + [(-hw, -LIP + 0.4), (hw, -LIP + 0.4)]
    bm = bms["Bed"]
    top = [bm.verts.new((x, y, 0.22)) for x, y in ring]
    bot = [bm.verts.new((x, y, -0.8)) for x, y in ring]
    bm.faces.new(top)
    bm.faces.new(list(reversed(bot)))
    for i in range(len(ring)):
        j = (i + 1) % len(ring)
        bm.faces.new((top[i], bot[i], bot[j], top[j]))
    for _ in range(26):                                            # pebbles on the bed
        a, d = rng.uniform(0, math.tau), R * math.sqrt(rng.random()) * 0.9
        lump("Pebble", (math.cos(a) * d, math.sin(a) * d, 0.24), (rng.uniform(0.25, 0.55), rng.uniform(0.25, 0.5), 0.16))

    # water: pool + channel + the bend over the lip, one connected sheet
    pts, hw = outline(0.35)
    bm = bms["Water"]
    steps = 7
    rows = []
    for s in range(steps + 1):
        a = math.radians(50) * s / steps      # stops part way: the falling sheet covers the end
        y, z = -LIP - math.sin(a) * CURL, WATER_Z - (1 - math.cos(a)) * CURL
        rows.append([bm.verts.new((hw * (1 - 2 * i / 6), y, z)) for i in range(7)])
    for a, b in zip(rows[:-1], rows[1:]):
        for i in range(6):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    ring = [bm.verts.new((x, y, WATER_Z)) for x, y in pts]
    bm.faces.new(ring + list(reversed(rows[0])))

    # ------------------------------------------------ rim round the pool
    a0, a1 = -math.pi / 2 + half + 0.24, -math.pi / 2 + math.tau - half - 0.24
    a = a0
    while a < a1:
        ln = rng.uniform(1.7, 2.6)
        step = ln / (R + 1.0)
        mid = min(a + step / 2, a1)
        back = max(0, math.sin(mid))                               # taller towards the back of the pool
        h = rng.uniform(1.7, 2.1) + back * rng.uniform(0.1, 0.7)
        d = R + 1.0 + rng.uniform(-0.08, 0.14)
        rock(tone(), (math.cos(mid) * d, math.sin(mid) * d, h / 2 - 0.45), (ln * 1.03, rng.uniform(1.5, 1.8), h),
             rz=mid + math.pi / 2, tilt=rng.uniform(-0.05, 0.05))
        if rng.random() < 0.75:                                    # low outer stones, half buried
            da = mid + rng.uniform(-0.1, 0.1)
            dd = R + 2.25 + rng.uniform(-0.1, 0.25)
            rock(rng.choice(("StoneDark", "Stone")), (math.cos(da) * dd, math.sin(da) * dd, 0.12),
                 (rng.uniform(1.0, 1.7), rng.uniform(0.9, 1.3), rng.uniform(0.8, 1.2)), rz=rng.uniform(0, 3))
        if rng.random() < 0.38:                                    # moss draped on top
            lump("Moss", (math.cos(mid) * (d + 0.1), math.sin(mid) * (d + 0.1), h - 0.47), (rng.uniform(0.7, 1.1), rng.uniform(0.6, 0.9), 0.3))
        a += step

    # ------------------------------------------------ banks of the channel, out to the spout
    for s in (-1, 1):
        y = y0 - 0.1
        while y > -LIP - 0.2:
            ln = rng.uniform(1.7, 2.5)
            ln = min(ln, y + LIP + 1.2)
            h = rng.uniform(1.6, 2.0)
            rock(tone(), (s * (HW + 0.85 + rng.uniform(-0.05, 0.12)), y - ln / 2, h / 2 - 0.4), (rng.uniform(1.4, 1.65), ln * 1.04, h), rz=rng.uniform(-0.06, 0.06))
            if rng.random() < 0.4:
                lump("Moss", (s * (HW + 0.95), y - ln / 2, h - 0.42), (0.7, rng.uniform(0.7, 1.0), 0.28))
            y -= ln
        # corner stone where the pool opens into the channel, so the rim has no gap
        rock("Stone", (s * (HW + 1.15), y0 + 0.35, 0.5), (2.3, 2.5, 2.1), rz=s * 0.5)
        # a pair of big stones frame the lip
        rock("StoneLight", (s * (HW + 1.15), -LIP - 0.1, 0.55), (2.1, 2.2, 3.0), rz=s * 0.25, tilt=0.06)
        lump("Moss", (s * (HW + 1.2), -LIP + 0.1, 2.0), (0.9, 0.9, 0.3))

    # ------------------------------------------------ rock spout: carries the lip back into the cliff
    for i in range(3):
        rock("StoneDark", ((i - 1) * 2.9, -LIP + 0.35, -0.75), (3.1, 2.6, 1.7), rz=rng.uniform(-0.06, 0.06))
    for x, back, z, sx, sy, sz in ((0, 2.6, -2.6, 4.6, 3.4, 2.2), (-3.6, 2.2, -2.2, 2.9, 2.9, 2.4), (3.6, 2.4, -2.3, 2.9, 3.0, 2.3),
                                   (-1.8, 4.4, -4.6, 3.4, 3.2, 2.8), (2.2, 4.6, -4.8, 3.2, 3.2, 2.8), (0.2, 6.2, -7.2, 3.0, 3.0, 3.2)):
        lump("Rock", (x, -LIP + back, z), (sx, sy, sz), sub=1, rough=0.12)

    # ------------------------------------------------ boulders and lilies
    for ang, d, s in ((1.25, 1.9, 1.9), (1.75, 2.2, 1.45), (0.85, 2.5, 1.1), (2.6, 2.4, 1.2)):
        lump("StoneDark" if s < 1.3 else "Stone", (math.cos(ang) * (R + d), math.sin(ang) * (R + d), s * 0.55), (s, s * 0.9, s * 1.05), rough=0.14)
        if s > 1.3:
            lump("Moss", (math.cos(ang) * (R + d), math.sin(ang) * (R + d), s * 1.5), (s * 0.62, s * 0.55, 0.32))
    for ang, d, s in ((2.5, 0.62, 0.95), (2.15, 0.74, 0.7), (0.35, 0.72, 0.85)):
        bm = bms["Lily"]
        c = Vector((math.cos(ang) * R * d, math.sin(ang) * R * d, WATER_Z + 0.09))
        turn = rng.uniform(0, math.tau)
        rim = [c + Vector((math.cos(turn + 0.3 + (math.tau - 0.6) * i / 12) * s, math.sin(turn + 0.3 + (math.tau - 0.6) * i / 12) * s, 0)) for i in range(13)]
        up, lo = [[bm.verts.new(p + Vector((0, 0, dz))) for p in [c] + rim] for dz in (0.05, -0.05)]
        bm.faces.new(up)
        bm.faces.new(list(reversed(lo)))
        for i in range(len(up)):                                   # closed, so the normals come out right
            j = (i + 1) % len(up)
            bm.faces.new((up[i], lo[i], lo[j], up[j]))
        if s > 0.8:
            for i in range(6):
                t = i / 6 * math.tau
                lump("Petal", (c.x + math.cos(t) * 0.24, c.y + math.sin(t) * 0.24, c.z + 0.22), (0.2, 0.2, 0.26), rough=0.05)

    out = []
    for role, bm in bms.items():
        if role == "Water":
            bmesh.ops.triangulate(bm, faces=bm.faces)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if role == "Water" and sum(f.normal.z for f in bm.faces) < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        for f in bm.faces:
            f.smooth = role == "Water" and f.normal.z < 0.9999      # the pool itself stays flat: clean reflections
        me = bpy.data.meshes.new(f"{name}_{role}")
        bm.to_mesh(me)
        bm.free()
        me.materials.append(MATS[role])
        o = bpy.data.objects.new(me.name, me)
        o.location.x = offset
        bpy.context.scene.collection.objects.link(o)
        xs = [v.co for v in me.vertices]
        lo = [min(v[i] for v in xs) for i in range(3)]
        hi = [max(v[i] for v in xs) for i in range(3)]
        if role == "Bed":
            print(f"REF {name}_Bed centre", [round((p + q) / 2, 3) for p, q in zip(lo, hi)], "size", [round(q - p, 3) for p, q in zip(lo, hi)])
        out.append(sum(len(p.vertices) - 2 for p in me.polygons))
    print("TRIS", name, sum(out))


build("Pool", 6.6, 18.4, 11, 0)
build("PoolSmall", 5.8, 11.2, 23, 40)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=argv[0], export_format="GLB", use_selection=True, export_yup=True)

if len(argv) > 1:
    s = bpy.context.scene
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 85, 0))          # stand-in for the grass
    bpy.context.object.data.materials.append(MATS["Moss"])
    w = bpy.data.worlds.new("w")
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.4, 0.65, 0.95, 1)
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN"))
    sun.data.energy = 3
    sun.rotation_euler = (0.6, 0.35, 0)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    for o in (sun, cam):
        s.collection.objects.link(o)
    s.camera = cam
    s.render.engine = "BLENDER_EEVEE"
    s.render.resolution_x, s.render.resolution_y = 1100, 700
    s.view_settings.view_transform = "Standard"
    for i, (p, t) in enumerate((((17, 13, 15), (0, -5, 0)), ((15, -34, 7), (0, -10, -1)))):
        cam.location = p
        cam.rotation_euler = (Vector(t) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
        s.render.filepath = argv[1].replace(".png", f"_{i + 1}.png")
        bpy.ops.render.render(write_still=True)
