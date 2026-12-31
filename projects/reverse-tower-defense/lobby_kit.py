# Overrun lobby kit: stylized island cliffs, dripping grass caps, castle spires,
# crystals and a stone gate arch. Built in Blender (headless), exported as one GLB.
# Run:  blender -b --factory-startup --python lobby_kit.py -- <out.glb>
# Every asset is an Empty (e.g. "IslandBase1") with one mesh child "<Asset>_<Role>".
# Studio stretches each MeshPart to the size it needs, so sizes here are "unit" sizes:
#   IslandBase: top disc radius 10 at y=0, hangs down ~18     GrassCap: radius ~10.5, top y=0
#   Spire: base radius 1, 2.8 tall                            Crystal: 3 tall
#   GateArch: opening 2 wide x 3 tall, 0.8 deep (stones only, the doorway is empty)
import bpy, bmesh, math, random, sys
from mathutils import Vector

out = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "lobby_kit.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
TAU = math.pi * 2
slot = [0]


def root(name):
    slot[0] += 1
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.location = (slot[0] * 40, 0, 0)
    return e


def finish(name, bm, parent):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = False
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.parent = parent
    return o


def ring(bm, n, r, z, rng, jitter=0.0, phase=0.0):
    vs = []
    for k in range(n):
        a = k / n * TAU + phase
        rr = r * (1 + rng.uniform(-jitter, jitter))
        vs.append(bm.verts.new((math.cos(a) * rr, math.sin(a) * rr, z)))
    return vs


def bridge_rings(bm, lo, hi):
    n = len(lo)
    for k in range(n):
        bm.faces.new((lo[k], lo[(k + 1) % n], hi[(k + 1) % n], hi[k]))


def cap_point(bm, rg, p, down):
    v = bm.verts.new(p)
    n = len(rg)
    for k in range(n):
        if down:
            bm.faces.new((rg[(k + 1) % n], rg[k], v))
        else:
            bm.faces.new((rg[k], rg[(k + 1) % n], v))


def prism(bm, cx, cy, r, top, bottom, sides, rng, tip=1.5):
    """A faceted rock column from z=top down to z=bottom, pointed at the bottom."""
    phase = rng.uniform(0, TAU)
    up = ring(bm, sides, r, top, rng, 0.12, phase)
    lo = ring(bm, sides, r * 0.8, bottom, rng, 0.15, phase)
    for v in up + lo:
        v.co.x += cx
        v.co.y += cy
    cap_point(bm, up, (cx, cy, top), down=False)
    bridge_rings(bm, lo, up)
    cap_point(bm, lo, (cx + rng.uniform(-0.3, 0.3), cy + rng.uniform(-0.3, 0.3), bottom - tip), down=True)


# ---------------- island cliffs: a tapering faceted core with rock columns round it
for i, seed in enumerate((101, 102, 103), start=1):
    rng = random.Random(seed)
    e = root(f"IslandBase{i}")
    bm = bmesh.new()
    n = 11
    phase = rng.uniform(0, TAU)
    levels = [(0, 10.0), (-3, 9.6), (-6.5, 8.0), (-10, 5.6), (-13.5, 3.2)]
    rings = [ring(bm, n, r, z, rng, 0.08, phase) for z, r in levels]
    cap_point(bm, rings[0], (0, 0, 0), down=False)
    for a, b in zip(rings[1:], rings[:-1]):
        bridge_rings(bm, a, b)
    cap_point(bm, rings[-1], (rng.uniform(-0.8, 0.8), rng.uniform(-0.8, 0.8), -18.5), down=True)
    # columns on the cliff face
    cols = rng.randint(11, 14)
    for k in range(cols):
        a = k / cols * TAU + rng.uniform(-0.15, 0.15)
        d = rng.uniform(7.8, 9.0)
        prism(bm, math.cos(a) * d, math.sin(a) * d, rng.uniform(1.3, 2.3), -0.2, -rng.uniform(4.5, 11), rng.choice((5, 6)), rng)
    # a few hanging spikes under the core
    for _ in range(3):
        a = rng.uniform(0, TAU)
        d = rng.uniform(2.5, 5)
        prism(bm, math.cos(a) * d, math.sin(a) * d, rng.uniform(1.0, 1.6), -11, -rng.uniform(15, 19), 5, rng, tip=2)
    finish(f"IslandBase{i}_Rock", bm, e)

# ---------------- grass caps: wavy rim, thick edge with drips hanging over the cliff
for i, seed in enumerate((201, 202), start=1):
    rng = random.Random(seed)
    e = root(f"GrassCap{i}")
    bm = bmesh.new()
    n = 120
    drips = []
    for _ in range(rng.randint(16, 20)):
        drips.append((rng.uniform(0, TAU), rng.uniform(0.07, 0.16), rng.uniform(1.2, 2.6)))
    wob = [(rng.uniform(0.15, 0.35), rng.randint(5, 9), rng.uniform(0, TAU)) for _ in range(2)]
    top, bot = [], []
    for k in range(n):
        a = k / n * TAU
        r = 10.3 + sum(amp * math.sin(f * a + ph) for amp, f, ph in wob)
        drop = 0.0
        for da, w, depth in drips:
            x = math.atan2(math.sin(a - da), math.cos(a - da)) / w
            if abs(x) < 1:
                drop = max(drop, depth * math.sqrt(1 - x * x))
        top.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, 0)))
        rb = r + 0.25
        bot.append(bm.verts.new((math.cos(a) * rb, math.sin(a) * rb, -1.1 - drop)))
    cap_point(bm, top, (0, 0, 0), down=False)
    bridge_rings(bm, bot, top)
    cap_point(bm, bot, (0, 0, -1.0), down=True)
    finish(f"GrassCap{i}_Grass", bm, e)

# ---------------- castle spire (cone with a flared eave)
rng = random.Random(301)
e = root("Spire1")
bm = bmesh.new()
eave = ring(bm, 8, 1.18, 0, rng)
inner = ring(bm, 8, 1.0, 0.22, rng)
cap_point(bm, eave, (0, 0, 0), down=True)
bridge_rings(bm, eave, inner)
mid = ring(bm, 8, 0.55, 1.55, rng)
bridge_rings(bm, inner, mid)
cap_point(bm, mid, (0, 0, 2.8), down=False)
finish("Spire1_Roof", bm, e)

# ---------------- crystals: one tall, one cluster
def crystal(bm, base, h, r, tilt, rng):
    n = 6
    ph = rng.uniform(0, TAU)
    lo = ring(bm, n, r, h * 0.18, rng, 0.06, ph)
    hi = ring(bm, n, r * 0.92, h * 0.72, rng, 0.06, ph)
    bottom = Vector((0, 0, 0))
    apex = Vector((0, 0, h))
    vs = lo + hi
    for v in vs:
        v.co = v.co
    for v in vs:
        v.co.x += v.co.z * tilt[0]
        v.co.y += v.co.z * tilt[1]
        v.co += Vector(base)
    cap_point(bm, lo, tuple(Vector(base) + bottom), down=True)
    bridge_rings(bm, lo, hi)
    top = Vector(base) + apex + Vector((h * tilt[0], h * tilt[1], 0))
    cap_point(bm, hi, tuple(top), down=False)

e = root("Crystal1")
bm = bmesh.new()
crystal(bm, (0, 0, 0), 3.0, 0.55, (0, 0), random.Random(401))
finish("Crystal1_Crystal", bm, e)

e = root("CrystalCluster1")
bm = bmesh.new()
rng = random.Random(402)
crystal(bm, (0, 0, 0), 3.0, 0.55, (0, 0), rng)
for k in range(5):
    a = k / 5 * TAU + rng.uniform(-0.3, 0.3)
    d = rng.uniform(0.6, 1.0)
    crystal(bm, (math.cos(a) * d, math.sin(a) * d, -0.1), rng.uniform(1.2, 2.2), rng.uniform(0.25, 0.4), (math.cos(a) * 0.35, math.sin(a) * 0.35), rng)
finish("CrystalCluster1_Crystal", bm, e)

# ---------------- stone gate arch: jamb stones and arch voussoirs round a 2 x 3 opening
rng = random.Random(501)
e = root("GateArch1")
bm = bmesh.new()


def stone(cx, cz, w, h, ang, depth=0.8, grow=0.0):
    """A chunky block in the XZ plane (Y = depth), rotated by ang round Y."""
    hw, hh, hd = w / 2 + grow, h / 2 + grow, depth / 2
    corners = []
    for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        x, z = sx * hw, sz * hh
        rx = x * math.cos(ang) - z * math.sin(ang)
        rz = x * math.sin(ang) + z * math.cos(ang)
        corners.append((cx + rx, cz + rz))
    f = [bm.verts.new((x, -hd, z)) for x, z in corners]
    b = [bm.verts.new((x, hd, z)) for x, z in corners]
    bm.faces.new(f[::-1])
    bm.faces.new(b)
    for k in range(4):
        bm.faces.new((f[k], f[(k + 1) % 4], b[(k + 1) % 4], b[k]))


for side in (-1, 1):
    z = 0.0
    while z < 2.0 - 0.01:
        h = rng.uniform(0.45, 0.6)
        h = min(h, 2.0 - z)
        stone(side * 1.3, z + h / 2, 0.6 + rng.uniform(0, 0.12), h - 0.04, 0)
        z += h
pieces = 9
for k in range(pieces):
    a0 = math.pi * k / pieces
    a1 = math.pi * (k + 1) / pieces
    am = (a0 + a1) / 2
    rmid = 1.3
    cx, cz = math.cos(am) * rmid, 2.0 + math.sin(am) * rmid
    w = 0.62 + (0.12 if k == pieces // 2 else 0)
    stone(cx, cz, w, 2 * rmid * math.sin((a1 - a0) / 2) - 0.05, am, depth=0.9 if k == pieces // 2 else 0.8)
finish("GateArch1_Stone", bm, e)

bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_apply=True, export_materials="NONE")
meshes = [o for o in bpy.data.objects if o.type == "MESH"]
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
print(f"LOBBY_KIT_OK {len(meshes)} meshes, {tris} triangles -> {out}")
