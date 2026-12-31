# Cartoon lobby props for Overrun, built in Blender (headless).
# Run:  blender -b --factory-startup --python lobby_props.py -- <out.glb>
# Makes chunky, flat-shaded low-poly trees, pines, bushes, rocks and mushrooms.
# Every prop is an Empty named e.g. "TreeRound1" whose children are meshes named
# "<Prop>_<Role>" (Role = Trunk, Leaves, Rock, Bush, Stem, Cap, Spots). Studio colours
# each MeshPart by its Role, so one file gives many tints.
# Units: 1 Blender unit = 1 stud. Each prop sits at its own X slot, base at z = 0.
import bpy, bmesh, math, random, sys
from mathutils import Vector, Matrix

out = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "lobby_props.glb"

bpy.ops.wm.read_factory_settings(use_empty=True)


def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def make_obj(name, bm, parent):
    for f in bm.faces:
        f.smooth = False
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = link(bpy.data.objects.new(name, me))
    obj.parent = parent
    return obj


def empty(name, x):
    e = link(bpy.data.objects.new(name, None))
    e.location = (x, 0, 0)
    return e


def blob(bm, center, radius, squash, rng, jitter=0.16, subdiv=2):
    """Lumpy icosphere added to bm (cartoon canopy / bush / rock)."""
    ret = bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=radius)
    verts = ret["verts"]
    for v in verts:
        n = v.co.normalized()
        v.co = v.co * (1 + rng.uniform(-jitter, jitter))
        v.co.z *= squash
        v.co += Vector(center)
    return verts


def trunk(bm, height, r0, r1, bend, rng, sides=7):
    """Tapered, slightly bent trunk with a root flare."""
    rings = 5
    prev = None
    first = None
    for i in range(rings + 1):
        t = i / rings
        z = height * t
        r = r0 + (r1 - r0) * t
        if i == 0:
            r *= 1.35  # root flare
        off = Vector((bend * t * t, bend * 0.4 * t * t, 0))
        ring = []
        for k in range(sides):
            a = k / sides * 2 * math.pi
            ring.append(bm.verts.new((math.cos(a) * r + off.x, math.sin(a) * r + off.y, z)))
        if prev:
            for k in range(sides):
                bm.faces.new((prev[k], prev[(k + 1) % sides], ring[(k + 1) % sides], ring[k]))
        else:
            first = ring
        prev = ring
    bm.faces.new(list(reversed(first)))
    bm.faces.new(prev)
    return Vector((bend, bend * 0.4, height))


def cone(bm, center, radius, height, sides, rng):
    base = []
    for k in range(sides):
        a = k / sides * 2 * math.pi + rng.uniform(-0.08, 0.08)
        rr = radius * rng.uniform(0.92, 1.08)
        base.append(bm.verts.new((center[0] + math.cos(a) * rr, center[1] + math.sin(a) * rr, center[2])))
    apex = bm.verts.new((center[0] + rng.uniform(-0.3, 0.3), center[1] + rng.uniform(-0.3, 0.3), center[2] + height))
    for k in range(sides):
        bm.faces.new((base[k], base[(k + 1) % sides], apex))
    bm.faces.new(list(reversed(base)))


def flatten_bottom(bm, floor=0.0):
    for v in bm.verts:
        if v.co.z < floor:
            v.co.z = floor


slot = [0]


def next_x():
    slot[0] += 1
    return slot[0] * 60


# ---------- round puffy tree (3 variants)
for i, seed in enumerate((11, 12, 13), start=1):
    rng = random.Random(seed)
    root = empty(f"TreeRound{i}", next_x())
    bm = bmesh.new()
    h = rng.uniform(8, 11)
    top = trunk(bm, h, 1.3, 0.8, rng.uniform(-1.2, 1.2), rng)
    # two side branches
    make_obj(f"TreeRound{i}_Trunk", bm, root)
    bm = bmesh.new()
    c = top + Vector((0, 0, 3))
    blob(bm, c, 6.5, 0.85, rng)
    for _ in range(4):
        a = rng.uniform(0, 2 * math.pi)
        d = rng.uniform(3.8, 5.0)
        blob(bm, c + Vector((math.cos(a) * d, math.sin(a) * d, rng.uniform(-2.2, 1.0))), rng.uniform(3.4, 4.6), 0.85, rng)
    blob(bm, c + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), 4.2)), 3.8, 0.9, rng)
    make_obj(f"TreeRound{i}_Leaves", bm, root)

# ---------- stacked pine (3 variants)
for i, seed in enumerate((21, 22, 23), start=1):
    rng = random.Random(seed)
    root = empty(f"TreePine{i}", next_x())
    bm = bmesh.new()
    h = rng.uniform(4, 5)
    trunk(bm, h, 1.0, 0.7, 0, rng, sides=6)
    make_obj(f"TreePine{i}_Trunk", bm, root)
    bm = bmesh.new()
    tiers = rng.choice((3, 4))
    z = h - 1
    r = rng.uniform(6.5, 7.5)
    for t in range(tiers):
        th = r * 1.15
        cone(bm, (0, 0, z), r, th, 8, rng)
        z += th * 0.5
        r *= 0.72
    make_obj(f"TreePine{i}_Leaves", bm, root)

# ---------- bushes (3 variants)
for i, seed in enumerate((31, 32, 33), start=1):
    rng = random.Random(seed)
    root = empty(f"Bush{i}", next_x())
    bm = bmesh.new()
    n = rng.choice((3, 4, 5))
    for k in range(n):
        a = k / n * 2 * math.pi + rng.uniform(-0.4, 0.4)
        d = rng.uniform(1.2, 2.6) if k else 0
        rr = rng.uniform(2.0, 3.0)
        blob(bm, (math.cos(a) * d, math.sin(a) * d, rr * 0.55), rr, 0.85, rng, jitter=0.1, subdiv=2)
    flatten_bottom(bm, 0.0)
    make_obj(f"Bush{i}_Bush", bm, root)

# ---------- rocks (4 variants: 3 boulders, 1 cluster)
for i, seed in enumerate((41, 42, 43), start=1):
    rng = random.Random(seed)
    root = empty(f"Rock{i}", next_x())
    bm = bmesh.new()
    r = rng.uniform(2.6, 3.6)
    verts = blob(bm, (0, 0, r * 0.45), r, rng.uniform(0.6, 0.8), rng, jitter=0.25, subdiv=1)
    bmesh.ops.scale(bm, vec=(rng.uniform(1.0, 1.4), rng.uniform(0.8, 1.1), 1), verts=verts)
    flatten_bottom(bm, 0.0)
    make_obj(f"Rock{i}_Rock", bm, root)

rng = random.Random(44)
root = empty("RockCluster1", next_x())
bm = bmesh.new()
for k, (x, y, r) in enumerate(((0, 0, 3.4), (3.6, 1.2, 2.2), (-2.4, 2.6, 1.6), (1.4, -3.0, 1.3))):
    blob(bm, (x, y, r * 0.45), r, 0.75, rng, jitter=0.25, subdiv=1)
flatten_bottom(bm, 0.0)
make_obj("RockCluster1_Rock", bm, root)

# ---------- cartoon mushrooms (2 variants)
for i, seed in enumerate((51, 52), start=1):
    rng = random.Random(seed)
    root = empty(f"Mushroom{i}", next_x())
    bm = bmesh.new()
    h = rng.uniform(2.6, 3.6)
    trunk(bm, h, 0.7, 0.55, rng.uniform(-0.3, 0.3), rng, sides=8)
    make_obj(f"Mushroom{i}_Stem", bm, root)
    bm = bmesh.new()
    capr = rng.uniform(2.2, 2.8)
    verts = blob(bm, (0, 0, h), capr, 0.55, rng, jitter=0.05, subdiv=2)
    for v in bm.verts:
        if v.co.z < h:
            v.co.z = h
    make_obj(f"Mushroom{i}_Cap", bm, root)
    bm = bmesh.new()
    for k in range(5):
        a = k / 5 * 2 * math.pi + rng.uniform(-0.3, 0.3)
        el = rng.uniform(0.35, 0.8)
        p = Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el) * 0.55)) * capr
        blob(bm, p + Vector((0, 0, h)) + p.normalized() * 0.05, 0.45, 0.5, rng, jitter=0.0, subdiv=1)
    make_obj(f"Mushroom{i}_Spots", bm, root)

# glTF is Y-up; Blender's exporter converts Z-up automatically (export_yup).
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_apply=True, export_materials="NONE")
count = sum(1 for o in bpy.data.objects if o.type == "MESH")
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == "MESH")
print(f"LOBBY_PROPS_OK {count} meshes, {tris} triangles -> {out}")
