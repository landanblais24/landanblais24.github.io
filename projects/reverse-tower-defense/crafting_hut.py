# Crafting Island hut (from Map1.png, "Crafting Island" panel).
# Stylized low-poly blacksmith workshop: timber-frame hut with red shingle roof, blue hammer sign,
# stone chimney tower, glowing forge, anvil, grindstone, crates, barrels, lanterns, fences and trees
# on a small floating island.
#
# Units: 1 Blender unit = 1 Roblox stud. Z up, the hut's front faces -Y.
# Run inside the open Blender (MCP):  exec(open(r"<this file>").read())
# Re-running rebuilds the "CraftingHut" collection only; nothing else in the scene is touched
# except the default Cube, which is hidden (not deleted).
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, Euler

COL = "CraftingHut"
rng = random.Random(7)
D = math.radians

# ---------------------------------------------------------------- reset our collection only
old = bpy.data.collections.get(COL)
if old:
    for o in list(old.all_objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for c in list(old.children_recursive):
        bpy.data.collections.remove(c)
    bpy.data.collections.remove(old)
col = bpy.data.collections.new(COL)
bpy.context.scene.collection.children.link(col)
subs = {}


def sub(name):
    if name not in subs:
        c = bpy.data.collections.new(f"{COL}_{name}")
        col.children.link(c)
        subs[name] = c
    return subs[name]


ROOT = bpy.data.objects.new("CraftingHut", None)
col.objects.link(ROOT)

# ---------------------------------------------------------------- materials
def lin(h):
    h = h.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


PALETTE = {
    "WoodLight": ("#C07C42", 0, 0.85),
    "WoodMid": ("#9A5E32", 0, 0.85),
    "WoodDark": ("#5C3820", 0, 0.9),
    "Roof": ("#B24A34", 0, 0.8),
    "RoofDark": ("#86352A", 0, 0.8),
    "Stone": ("#8F8D9C", 0, 0.9),
    "StoneDark": ("#686777", 0, 0.9),
    "StoneLight": ("#B0AFBA", 0, 0.9),
    "Cliff": ("#7E6656", 0, 0.95),
    "CliffDark": ("#5E4A40", 0, 0.95),
    "Grass": ("#5DBB4A", 0, 0.9),
    "Leaf": ("#46A84E", 0, 0.9),
    "LeafDark": ("#2F8540", 0, 0.9),
    "Pine": ("#2E8A4C", 0, 0.9),
    "Trunk": ("#6B4428", 0, 0.9),
    "SignBlue": ("#2F86DB", 0.15, 0.6),
    "SignRim": ("#9FD4FF", 0, 0.6),
    "Metal": ("#5F6672", 0, 0.45),
    "MetalDark": ("#3A3E47", 0, 0.5),
    "Gold": ("#F0BE33", 0.2, 0.35),
    "BenchBlue": ("#3A70BE", 0, 0.7),
    "Water": ("#5FB7E8", 0.1, 0.2),
    "ForgeGlow": ("#FF6A12", 1.6, 0.5),
    "Coal": ("#FF9A2E", 2.2, 0.5),
    "LanternGlow": ("#FFC85A", 3.0, 0.5),
    "Flower": ("#F2E6FF", 0, 0.8),
}
MATS = {}
for name, (hexc, emit, rough) in PALETTE.items():
    m = bpy.data.materials.get("CH_" + name) or bpy.data.materials.new("CH_" + name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = lin(hexc)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Emission Color"].default_value = lin(hexc)
    b.inputs["Emission Strength"].default_value = emit
    m.diffuse_color = lin(hexc)
    MATS[name] = m

# ---------------------------------------------------------------- helpers
def make(name, bm, m, group, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.0):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = False
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS[m])
    o = bpy.data.objects.new(name, me)
    sub(group).objects.link(o)
    o.parent = ROOT
    o.location = loc
    o.rotation_euler = Euler([D(a) for a in rot], "XYZ")
    if bevel > 0:
        md = o.modifiers.new("Bevel", "BEVEL")
        md.width = bevel
        md.segments = 1
        md.limit_method = "ANGLE"
    return o


def box(name, size, loc, m, group, rot=(0, 0, 0), bevel=0.12):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]
        v.co.y *= size[1]
        v.co.z *= size[2]
    bev = min(bevel, min(size) * 0.3)
    return make(name, bm, m, group, loc, rot, bev)


def cyl(name, r, h, loc, m, group, segs=10, r2=None, rot=(0, 0, 0), bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs,
                          radius1=r, radius2=r if r2 is None else r2, depth=h)
    return make(name, bm, m, group, loc, rot, bevel)


def blob(name, r, loc, m, group, sx=1.0, sy=1.0, sz=1.0, jitter=0.12, subdiv=1):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=r)
    for v in bm.verts:
        k = 1 + rng.uniform(-jitter, jitter)
        v.co.x *= sx * k
        v.co.y *= sy * k
        v.co.z *= sz * k
    return make(name, bm, m, group, loc)


def prism_xz(name, pts, y0, y1, m, group, bevel=0.0):
    """Extrude a 2D outline (x, z points, counter-clockwise seen from -Y) between y0 and y1."""
    bm = bmesh.new()
    front = [bm.verts.new((x, y0, z)) for x, z in pts]
    back = [bm.verts.new((x, y1, z)) for x, z in pts]
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    n = len(pts)
    for k in range(n):
        bm.faces.new((front[k], back[k], back[(k + 1) % n], front[(k + 1) % n]))
    return make(name, bm, m, group, bevel=bevel)


def light(name, kind, loc, color, energy, radius=0.5, rot=(0, 0, 0)):
    ld = bpy.data.lights.new(name, kind)
    ld.color = lin(color)[:3]
    ld.energy = energy
    if kind != "SUN":
        ld.shadow_soft_size = radius
    o = bpy.data.objects.new(name, ld)
    sub("Lights").objects.link(o)
    o.parent = ROOT
    o.location = loc
    o.rotation_euler = Euler([D(a) for a in rot], "XYZ")
    return o


# ================================================================= ISLAND
# grassy top disc (top at z=0) with a faceted cliff hanging below
bm = bmesh.new()
N = 22
top = []
bot = []
for k in range(N):
    a = k / N * math.tau
    r = 36 + rng.uniform(-1.8, 1.8)
    top.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, 0)))
    bot.append(bm.verts.new((math.cos(a) * (r + 0.6), math.sin(a) * (r + 0.6), -2.2 - rng.uniform(0, 1.2))))
bm.faces.new(top)
for k in range(N):
    bm.faces.new((bot[k], bot[(k + 1) % N], top[(k + 1) % N], top[k]))
bm.faces.new(list(reversed(bot)))
make("Island_Grass", bm, "Grass", "Island")

bm = bmesh.new()
levels = [(-1.5, 35.5), (-7, 31), (-14, 23), (-22, 14), (-30, 6)]
rings = []
for z, r in levels:
    ring = []
    for k in range(N):
        a = k / N * math.tau + 0.07
        rr = r * (1 + rng.uniform(-0.08, 0.08))
        ring.append(bm.verts.new((math.cos(a) * rr, math.sin(a) * rr, z + rng.uniform(-1, 1))))
    rings.append(ring)
bm.faces.new(rings[0])
for lo, hi in zip(rings[1:], rings[:-1]):
    for k in range(N):
        bm.faces.new((lo[k], lo[(k + 1) % N], hi[(k + 1) % N], hi[k]))
tip = bm.verts.new((1.5, -1, -38))
for k in range(N):
    bm.faces.new((rings[-1][(k + 1) % N], rings[-1][k], tip))
make("Island_Cliff", bm, "Cliff", "Island")
# rock columns on the cliff face for the chunky stylized look
for k in range(16):
    a = k / 16 * math.tau + rng.uniform(-0.1, 0.1)
    d = rng.uniform(31, 33.5)
    h = rng.uniform(8, 18)
    cyl(f"Island_Column{k}", rng.uniform(2.6, 4.0), h, (math.cos(a) * d, math.sin(a) * d, -2 - h / 2),
        rng.choice(("Cliff", "CliffDark")), "Island", segs=6, r2=rng.uniform(1.4, 2.4), rot=(0, 0, rng.uniform(0, 60)))
# grass lip drips over the edge
for k in range(18):
    a = k / 18 * math.tau + rng.uniform(-0.12, 0.12)
    d = 36.2
    box(f"Island_GrassDrip{k}", (rng.uniform(3, 6), 1.4, rng.uniform(1.5, 3.2)),
        (math.cos(a) * d, math.sin(a) * d, -2.4), "Grass", "Island", rot=(0, 0, math.degrees(a) + 90), bevel=0.4)

# ================================================================= PLAZA (stone tiles in front of the hut)
for ix in range(-4, 4):
    for iy in range(-6, 1):
        x = ix * 4 + 2
        y = iy * 4 - 4
        if (x * x) / (19 ** 2) + ((y + 10) ** 2) / (16 ** 2) > 1.05:
            continue
        w = 3.6 + rng.uniform(-0.25, 0.15)
        dd = 3.6 + rng.uniform(-0.25, 0.15)
        h = rng.uniform(0.35, 0.55)
        box(f"Plaza_Tile_{ix}_{iy}", (w, dd, h), (x + rng.uniform(-0.15, 0.15), y + rng.uniform(-0.15, 0.15), h / 2),
            rng.choice(("Stone", "StoneLight", "StoneLight", "Stone")), "Plaza", rot=(0, 0, rng.uniform(-3, 3)), bevel=0.18)

# ================================================================= HUT
# footprint x -11..11, y -4..10, foundation top z = 1.2
FY, BY = -4.0, 10.0
FZ = 1.2
box("Hut_Foundation", (24.5, 15.5, FZ), (0, 3, FZ / 2), "StoneDark", "Hut", bevel=0.25)
for i, x in enumerate(range(-11, 12, 4)):
    box(f"Hut_FoundationStone{i}", (3.7, 0.6, FZ - 0.2), (x + 0.3, FY - 0.55, FZ / 2), rng.choice(("Stone", "StoneLight")),
        "Hut", bevel=0.15)
box("Hut_Step", (10, 2.2, 0.6), (0, FY - 1.6, 0.3), "Stone", "Hut", bevel=0.2)
box("Hut_FloorInset", (21.5, 13, 0.1), (0, 3, FZ + 0.05), "Stone", "Hut", bevel=0)

WT = 11.5          # wall top
box("Hut_BackWall", (21.6, 0.9, WT - FZ), (0, BY - 0.45, (WT + FZ) / 2), "WoodLight", "Hut", bevel=0.1)
for s in (-1, 1):
    box(f"Hut_SideWall{'LR'[s > 0]}", (0.9, BY - FY - 0.4, WT - FZ), (s * 10.55, (FY + BY) / 2 + 0.2, (WT + FZ) / 2),
        "WoodLight", "Hut", bevel=0.1)
    # low front walls either side of the open workshop front
    box(f"Hut_FrontLow{'LR'[s > 0]}", (3.2, 0.9, 3.4), (s * 9.2, FY + 0.45, FZ + 1.7), "WoodLight", "Hut", bevel=0.1)
# plank seams on walls
for i, z in enumerate((3.6, 6.2, 8.8)):
    box(f"Hut_BackSeam{i}", (21.4, 0.12, 0.18), (0, BY - 0.98, z), "WoodMid", "Hut", bevel=0)
    for s in (-1, 1):
        box(f"Hut_SideSeam{i}{'LR'[s > 0]}", (0.12, BY - FY - 0.6, 0.18), (s * 11.05, (FY + BY) / 2 + 0.2, z),
            "WoodMid", "Hut", bevel=0)

# timber frame
for sx in (-1, 1):
    for y in (FY, BY):
        box(f"Hut_Post_{sx}_{int(y)}", (1.5, 1.5, WT - FZ + 0.6), (sx * 11, y, (WT + FZ) / 2 + 0.3), "WoodDark", "Hut", bevel=0.15)
    box(f"Hut_Post_Mid_{sx}", (1.2, 1.2, WT - FZ), (sx * 11.05, 3, (WT + FZ) / 2), "WoodDark", "Hut", bevel=0.12)
    box(f"Hut_SideBeam_{sx}", (1.3, BY - FY + 1.5, 1.3), (sx * 11, 3, WT), "WoodDark", "Hut", bevel=0.15)
    box(f"Hut_SideSill_{sx}", (1.2, BY - FY, 0.9), (sx * 11.1, 3, FZ + 0.45), "WoodDark", "Hut", bevel=0.12)
    # diagonal braces on the side walls
    for yc, a in ((-0.5, 40), (6.5, -40)):
        box(f"Hut_Brace_{sx}_{yc}", (0.6, 0.7, 7.0), (sx * 11.15, yc, 6.4), "WoodDark", "Hut", rot=(a, 0, 0), bevel=0.08)
    # front knee braces at the open front
    box(f"Hut_FrontKnee_{sx}", (0.7, 0.7, 4.2), (sx * 9.4, FY - 0.15, WT - 1.6), "WoodDark", "Hut", rot=(0, -sx * 45, 0), bevel=0.08)
box("Hut_FrontLintel", (23.5, 1.5, 1.5), (0, FY, WT), "WoodDark", "Hut", bevel=0.15)
box("Hut_BackLintel", (23.5, 1.5, 1.3), (0, BY, WT), "WoodDark", "Hut", bevel=0.15)

# gables (front and back triangles under the roof)
RIDGE = 20.5
EAVE = 11.6
HALF = 13.5
for y0, y1, nm in ((FY - 0.2, FY + 0.6, "Front"), (BY - 0.6, BY + 0.2, "Back")):
    prism_xz(f"Hut_Gable{nm}", [(-11.2, WT + 0.6), (11.2, WT + 0.6), (0, RIDGE - 0.6)], y0, y1, "WoodLight", "Hut")
# front gable timber: king post, collar, rafters trim
box("Hut_KingPost", (1.1, 0.9, RIDGE - WT - 1.4), (0, FY - 0.55, (RIDGE + WT) / 2 - 0.2), "WoodDark", "Hut", bevel=0.1)
for s in (-1, 1):
    ln = math.hypot(11.2, RIDGE - WT - 1.0)
    ang = math.degrees(math.atan2(RIDGE - WT - 1.0, 11.2))
    box(f"Hut_GableRafter_{s}", (ln, 1.0, 1.0), (s * 5.6, FY - 0.6, (RIDGE + WT) / 2 + 0.3), "WoodDark", "Hut",
        rot=(0, s * ang, 0), bevel=0.1)

# roof: two slabs + stepped shingle rows, ridge along Y
SLOPE = math.degrees(math.atan2(RIDGE - EAVE, HALF))
SLEN = math.hypot(HALF, RIDGE - EAVE)
RY0, RY1 = FY - 2.4, BY + 2.0
RDEP = RY1 - RY0
RYC = (RY0 + RY1) / 2
for s in (-1, 1):
    nx, nz = s * (RIDGE - EAVE) / SLEN, HALF / SLEN       # outward normal of this slope
    cx, cz = s * HALF / 2, (EAVE + RIDGE) / 2
    box(f"Roof_Slab_{s}", (SLEN + 0.6, RDEP, 0.8), (cx, RYC, cz), "RoofDark", "Roof", rot=(0, s * SLOPE, 0), bevel=0.15)
    rows = 6
    for i in range(rows):
        t = (i + 0.5) / rows
        px = s * HALF * (1 - t)
        pz = EAVE + (RIDGE - EAVE) * t
        off = 0.55 + 0.25 * (1 - t)
        mat = "Roof" if i % 2 == 0 else "RoofDark"
        # each row is split into a few shingle boards for a hand-made look
        segs = 5
        for j in range(segs):
            sw = RDEP / segs
            yy = RY0 + sw * (j + 0.5) + (sw * 0.5 if i % 2 else 0)
            if yy > RY1 - 0.4:
                yy -= sw * 0.5
            box(f"Roof_Shingle_{s}_{i}_{j}", (SLEN / rows + 0.7, sw - 0.15, 0.45),
                (px + nx * off - s * 0.0, yy, pz + nz * off), mat if (j + i) % 3 else "Roof", "Roof",
                rot=(0, s * SLOPE + rng.uniform(-1.5, 1.5), 0), bevel=0.12)
    # bargeboards (front and back roof edges)
    for y, nm in ((RY0 - 0.2, "F"), (RY1 + 0.2, "B")):
        box(f"Roof_Barge_{s}_{nm}", (SLEN + 1.2, 0.7, 1.2), (cx + nx * 0.6, y, cz + nz * 0.6), "WoodDark", "Roof",
            rot=(0, s * SLOPE, 0), bevel=0.12)
box("Roof_Ridge", (2.0, RDEP + 1.2, 1.0), (0, RYC, RIDGE + 0.9), "WoodDark", "Roof", rot=(0, 45, 0), bevel=0.12)
# small dormer-like gable tip ornament
box("Roof_Finial", (0.8, 0.8, 1.6), (0, RY0 - 0.2, RIDGE + 1.6), "WoodDark", "Roof", bevel=0.1)

# ================================================================= SIGN (blue board with a hammer)
SZ = 15.4
SY = FY - 1.2
box("Sign_Frame", (7.4, 0.7, 6.8), (0, SY + 0.15, SZ), "WoodDark", "Sign", bevel=0.2)
box("Sign_Rim", (6.4, 0.5, 5.8), (0, SY - 0.15, SZ), "SignRim", "Sign", bevel=0.15)
box("Sign_Board", (5.7, 0.5, 5.1), (0, SY - 0.3, SZ), "SignBlue", "Sign", bevel=0.12)
for s in (-1, 1):
    box(f"Sign_Bracket_{s}", (0.5, 0.8, 0.5), (s * 3.0, SY + 0.6, SZ + 3.4), "MetalDark", "Sign", bevel=0.05)
# hammer, tilted 40 degrees in the sign plane
HR = 40
hc = Vector((0, 0, 0))
box("Sign_HammerHandle", (0.55, 0.35, 4.0), (-0.45, SY - 0.65, SZ - 0.5), "WoodMid", "Sign", rot=(0, HR, 0), bevel=0.08)
hx = -0.45 + math.sin(D(HR)) * 1.8
hz = SZ - 0.5 + math.cos(D(HR)) * 1.8
box("Sign_HammerHead", (2.8, 0.45, 1.15), (hx, SY - 0.7, hz), "StoneLight", "Sign", rot=(0, HR, 0), bevel=0.1)
box("Sign_HammerFace", (0.35, 0.5, 1.3), (hx + math.cos(D(HR)) * 1.45, SY - 0.7, hz - math.sin(D(HR)) * 1.45),
    "Metal", "Sign", rot=(0, HR, 0), bevel=0.05)
# small hanging lanterns at the front posts
for s in (-1, 1):
    x = s * 12.4
    box(f"Lamp_Arm_{s}", (2.0, 0.35, 0.35), (s * 11.6, FY - 0.6, 9.3), "MetalDark", "Lanterns", bevel=0.05)
    box(f"Lamp_HangTop_{s}", (1.2, 1.2, 0.3), (x, FY - 0.6, 8.6), "MetalDark", "Lanterns", bevel=0.05)
    box(f"Lamp_HangGlow_{s}", (0.9, 0.9, 1.2), (x, FY - 0.6, 7.8), "LanternGlow", "Lanterns", bevel=0.05)
    box(f"Lamp_HangBot_{s}", (1.1, 1.1, 0.25), (x, FY - 0.6, 7.1), "MetalDark", "Lanterns", bevel=0.05)
    light(f"Lamp_HangLight_{s}", "POINT", (x, FY - 1.4, 7.8), "#FFC85A", 350, 0.4)

# ================================================================= CHIMNEY TOWER (stone, back left)
TX, TY = -15.5, 6.5
TH = 27
box("Tower_Core", (6.0, 6.0, TH), (TX, TY, TH / 2), "Stone", "Tower", bevel=0.2)
# staggered stone blocks for the masonry look
layer_h = 1.8
for li in range(int(TH / layer_h)):
    z = li * layer_h + layer_h / 2
    for face in range(4):
        ang = face * 90
        n = Vector((math.cos(D(ang)), math.sin(D(ang)), 0))
        t = Vector((-n.y, n.x, 0))
        for bi in range(-1, 2):
            if rng.random() < 0.45:
                continue
            off = bi * 2.0 + (1.0 if li % 2 else 0)
            if abs(off) > 2.4:
                continue
            p = Vector((TX, TY, z)) + n * 3.0 + t * off
            w = rng.uniform(1.4, 1.9)
            sz = (w, 0.5, layer_h - 0.25) if face % 2 == 0 else (0.5, w, layer_h - 0.25)
            sz = (0.5, w, layer_h - 0.25) if face % 2 == 0 else (w, 0.5, layer_h - 0.25)
            box(f"Tower_Stone_{li}_{face}_{bi}", sz, p, rng.choice(("StoneLight", "StoneDark", "Stone")), "Tower", bevel=0.15)
box("Tower_Crown", (7.4, 7.4, 1.6), (TX, TY, TH + 0.6), "StoneDark", "Tower", bevel=0.2)
for cx in (-1, 1):
    for cy in (-1, 1):
        box(f"Tower_Merlon_{cx}_{cy}", (1.8, 1.8, 1.8), (TX + cx * 2.8, TY + cy * 2.8, TH + 2.3), "Stone", "Tower", bevel=0.2)
box("Tower_Pot", (2.6, 2.6, 2.4), (TX, TY, TH + 2.4), "StoneDark", "Tower", bevel=0.15)
box("Tower_Band", (6.6, 6.6, 0.8), (TX, TY, 12), "StoneDark", "Tower", bevel=0.15)
# a little smoke above the chimney
for i, (dz, r) in enumerate(((5.0, 1.4), (7.2, 1.9), (9.8, 2.3))):
    blob(f"Tower_Smoke{i}", r, (TX + i * 0.9, TY + i * 0.3, TH + dz), "StoneLight", "Tower", jitter=0.15)

# low stone wall stub on the left, connecting tower and hut (as in the reference)
box("LeftWall", (4.0, 2.2, 4.5), (-14.2, -0.5, 2.25), "Stone", "Tower", bevel=0.25)
box("LeftWallCap", (4.6, 2.8, 0.8), (-14.2, -0.5, 4.8), "StoneDark", "Tower", bevel=0.2)

# ================================================================= FORGE (inside front right)
FX, FYc = 6.0, 2.2
box("Forge_Body", (7.4, 5.2, 6.2), (FX, FYc, FZ + 3.1), "Stone", "Forge", bevel=0.3)
for i in range(6):
    box(f"Forge_Stone{i}", (rng.uniform(1.6, 2.4), 0.5, rng.uniform(1.0, 1.4)),
        (FX + rng.choice((-2.9, 2.9)) + rng.uniform(-0.4, 0.4), FYc - 2.65, FZ + 0.9 + i * 0.9),
        rng.choice(("StoneLight", "StoneDark")), "Forge", bevel=0.15)
# arched fire mouth: dark recess + glowing fire + arch stones
box("Forge_Recess", (4.0, 0.6, 3.4), (FX, FYc - 2.45, FZ + 2.4), "MetalDark", "Forge", bevel=0.1)
cyl("Forge_RecessArch", 2.0, 0.6, (FX, FYc - 2.45, FZ + 4.1), "MetalDark", "Forge", segs=12, rot=(90, 0, 0))
box("Forge_Fire", (3.3, 0.4, 2.9), (FX, FYc - 2.62, FZ + 2.2), "ForgeGlow", "Forge", bevel=0.1)
cyl("Forge_FireArch", 1.65, 0.4, (FX, FYc - 2.62, FZ + 3.6), "ForgeGlow", "Forge", segs=12, rot=(90, 0, 0))
for i in range(7):
    a = D(180 * i / 6)
    box(f"Forge_ArchStone{i}", (0.9, 0.8, 0.9), (FX + math.cos(a) * 2.4, FYc - 2.75, FZ + 4.1 + math.sin(a) * 2.4),
        "StoneLight", "Forge", rot=(0, -math.degrees(a), 0), bevel=0.12)
for i in range(5):
    box(f"Forge_Coal{i}", (0.7, 0.6, 0.5), (FX - 1.2 + i * 0.6, FYc - 2.9, FZ + 1.05 + rng.uniform(0, 0.2)), "Coal", "Forge",
        rot=(rng.uniform(-20, 20), 0, rng.uniform(0, 60)), bevel=0.08)
box("Forge_Ledge", (8.2, 6.0, 0.7), (FX, FYc, FZ + 6.5), "StoneDark", "Forge", bevel=0.2)
# hood + flue up through the roof
cyl("Forge_Hood", 3.9, 3.2, (FX, FYc + 0.4, FZ + 8.4), "StoneDark", "Forge", segs=4, r2=1.6, rot=(0, 0, 45))
box("Forge_Flue", (2.0, 2.0, 7.0), (FX, FYc + 0.4, FZ + 13.2), "StoneDark", "Forge", bevel=0.15)
box("Forge_FlueCap", (2.8, 2.8, 0.7), (FX, FYc + 0.4, FZ + 16.9), "Stone", "Forge", bevel=0.15)
light("Forge_Light", "POINT", (FX, FYc - 4.0, FZ + 2.6), "#FF8A2A", 450, 1.0)
light("Forge_InnerLight", "POINT", (FX, FYc - 1.2, FZ + 2.6), "#FF5A10", 120, 0.6)
# bellows beside the forge
box("Forge_Bellows", (1.6, 2.6, 1.0), (FX - 4.6, FYc - 0.6, FZ + 2.2), "WoodMid", "Forge", rot=(0, 0, 0), bevel=0.2)
box("Forge_BellowsLeather", (1.4, 2.2, 0.8), (FX - 4.6, FYc - 0.6, FZ + 2.9), "WoodDark", "Forge", bevel=0.2)

# ================================================================= ANVIL (centre front, on a stump)
AX, AY = -0.8, -1.2
cyl("Anvil_Stump", 1.5, 2.2, (AX, AY, FZ + 1.1), "WoodMid", "Anvil", segs=10, bevel=0.1)
cyl("Anvil_StumpTop", 1.35, 0.15, (AX, AY, FZ + 2.25), "WoodLight", "Anvil", segs=10)
box("Anvil_Base", (2.0, 1.4, 0.6), (AX, AY, FZ + 2.6), "MetalDark", "Anvil", bevel=0.1)
box("Anvil_Waist", (1.1, 0.9, 0.8), (AX, AY, FZ + 3.2), "MetalDark", "Anvil", bevel=0.1)
box("Anvil_Top", (3.0, 1.4, 0.8), (AX + 0.2, AY, FZ + 3.9), "Metal", "Anvil", bevel=0.12)
cyl("Anvil_Horn", 0.62, 1.6, (AX - 2.05, AY, FZ + 3.95), "Metal", "Anvil", segs=8, r2=0.08, rot=(0, -90, 0))
box("Anvil_Hammer", (0.3, 2.0, 0.3), (AX + 0.6, AY - 0.2, FZ + 4.45), "WoodMid", "Anvil", rot=(0, 0, 20), bevel=0.05)
box("Anvil_HammerHead", (0.9, 0.5, 0.5), (AX + 0.9, AY + 0.7, FZ + 4.5), "MetalDark", "Anvil", rot=(0, 0, 20), bevel=0.06)
box("Anvil_HotBar", (1.6, 0.3, 0.25), (AX + 0.3, AY - 0.3, FZ + 4.42), "Coal", "Anvil", rot=(0, 0, -15), bevel=0.04)

# ================================================================= WORKBENCH + GOLD (centre, behind anvil)
BX, BYc = -4.5, 6.5
box("Bench_Top", (8.0, 3.2, 0.6), (BX, BYc, FZ + 3.6), "WoodMid", "Bench", bevel=0.12)
for sx in (-1, 1):
    for sy in (-1, 1):
        box(f"Bench_Leg_{sx}_{sy}", (0.6, 0.6, 3.3), (BX + sx * 3.5, BYc + sy * 1.2, FZ + 1.65), "WoodDark", "Bench", bevel=0.08)
box("Bench_Shelf", (7.4, 2.8, 0.35), (BX, BYc, FZ + 1.2), "WoodDark", "Bench", bevel=0.08)
for i in range(4):
    box(f"Bench_Ingot{i}", (1.2, 0.6, 0.4), (BX - 2.2 + i * 0.5, BYc - 0.6 + (i % 2) * 0.7, FZ + 4.1 + (0.4 if i == 3 else 0)),
        "Gold", "Bench", rot=(0, 0, 10 * i), bevel=0.08)
box("Bench_Box", (1.6, 1.2, 1.0), (BX + 2.4, BYc, FZ + 4.4), "WoodLight", "Bench", bevel=0.1)
blob("Bench_Gem", 0.45, (BX + 0.8, BYc - 0.4, FZ + 4.3), "SignBlue", "Bench", jitter=0.05, subdiv=0)
# tool rack on the back wall
box("Rack_Board", (9.0, 0.4, 3.0), (BX, BY - 1.15, 8.0), "WoodDark", "Bench", bevel=0.1)
for i in range(5):
    x = BX - 3.4 + i * 1.7
    box(f"Rack_ToolHandle{i}", (0.25, 0.25, 2.2), (x, BY - 1.45, 7.8), "WoodLight", "Bench", rot=(0, rng.uniform(-8, 8), 0), bevel=0.04)
    box(f"Rack_ToolHead{i}", (0.9 if i % 2 else 0.5, 0.3, 0.5), (x, BY - 1.5, 9.0), "Metal", "Bench", bevel=0.05)
# back shelf with pots
box("Shelf_Board", (6.0, 1.4, 0.35), (6.5, BY - 1.6, 9.2), "WoodDark", "Bench", bevel=0.08)
for i in range(3):
    cyl(f"Shelf_Pot{i}", 0.5, 1.0, (4.6 + i * 1.8, BY - 1.6, 9.9), rng.choice(("WoodLight", "StoneLight", "SignBlue")), "Bench", segs=8)

# ================================================================= GRINDSTONE + WATER TUB (front left, outside)
GX, GY = -7.0, -7.0
box("Grind_Base", (3.4, 2.0, 0.6), (GX, GY, 0.8), "WoodDark", "Grind", bevel=0.1)
for s in (-1, 1):
    box(f"Grind_Post_{s}", (0.5, 0.5, 3.2), (GX + s * 1.0, GY, 2.5), "WoodDark", "Grind", bevel=0.06)
cyl("Grind_Wheel", 1.7, 0.7, (GX, GY, 3.6), "StoneLight", "Grind", segs=14, rot=(0, 90, 0), bevel=0.1)
cyl("Grind_Axle", 0.2, 2.8, (GX, GY, 3.6), "MetalDark", "Grind", segs=6, rot=(0, 90, 0))
box("Grind_Crank", (0.3, 0.3, 1.2), (GX + 1.5, GY, 3.0), "WoodMid", "Grind", bevel=0.04)
cyl("Tub_Body", 1.7, 2.4, (-11.0, -7.4, 1.7), "BenchBlue", "Grind", segs=12, r2=1.9, bevel=0.1)
cyl("Tub_Water", 1.75, 0.15, (-11.0, -7.4, 2.75), "Water", "Grind", segs=12)
for z in (0.9, 2.5):
    cyl(f"Tub_Band{z}", 1.78 + (z - 0.9) * 0.08, 0.3, (-11.0, -7.4, z), "WoodDark", "Grind", segs=12)

# ================================================================= CRATES + BARRELS
def crate(name, size, loc, rz=0):
    box(name, (size, size, size), loc, "WoodMid", "Crates", rot=(0, 0, rz), bevel=0.18)
    for zz in (-0.32, 0.32):
        box(name + f"_Band{zz}", (size + 0.12, size + 0.12, size * 0.14), (loc[0], loc[1], loc[2] + zz * size),
            "WoodDark", "Crates", rot=(0, 0, rz), bevel=0.05)


def barrel(name, loc):
    cyl(name, 1.15, 2.6, loc, "WoodMid", "Crates", segs=10, bevel=0.1)
    for dz in (-0.8, 0.8):
        cyl(name + f"_Ring{dz}", 1.22, 0.28, (loc[0], loc[1], loc[2] + dz), "WoodDark", "Crates", segs=10)
    cyl(name + "_Lid", 1.0, 0.12, (loc[0], loc[1], loc[2] + 1.33), "WoodLight", "Crates", segs=10)


crate("Crate1", 2.8, (13.4, -5.2, 1.4), 6)
crate("Crate2", 2.6, (16.2, -4.6, 1.3), -8)
crate("Crate3", 2.4, (14.6, -4.8, 4.0), 12)
crate("Crate4", 2.6, (13.6, -1.4, 1.3), -3)
crate("Crate5", 2.2, (-13.4, 3.8, 1.1), 20)
crate("Crate6", 2.4, (9.0, -7.2, 1.2), -14)
barrel("Barrel1", (16.6, -1.2, 1.3))
barrel("Barrel2", (-13.0, -3.6, 1.3))
barrel("Barrel3", (13.2, 6.0, 1.3))
# ore pile beside the crates
for i in range(6):
    blob(f"Ore{i}", rng.uniform(0.5, 0.8), (11.6 + rng.uniform(-1, 1), -8.4 + rng.uniform(-0.8, 0.8), 0.6),
         rng.choice(("StoneDark", "Gold", "StoneDark")), "Crates", jitter=0.2, subdiv=0)

# ================================================================= STONE LANTERN POSTS (front of plaza)
for s, (x, y) in ((-1, (-12.5, -19)), (1, (12.5, -19)), (-1, (-17, -8)), (1, (17, -10))):
    nm = f"Lantern_{x}_{y}"
    box(nm + "_Base", (2.2, 2.2, 0.8), (x, y, 0.4), "StoneDark", "Lanterns", bevel=0.2)
    box(nm + "_Pillar", (1.4, 1.4, 3.6), (x, y, 2.6), "Stone", "Lanterns", bevel=0.15)
    box(nm + "_Shelf", (2.0, 2.0, 0.4), (x, y, 4.6), "StoneDark", "Lanterns", bevel=0.1)
    box(nm + "_Glow", (1.3, 1.3, 1.6), (x, y, 5.6), "LanternGlow", "Lanterns", bevel=0.1)
    for cx in (-1, 1):
        for cy in (-1, 1):
            box(nm + f"_Bar{cx}{cy}", (0.25, 0.25, 1.7), (x + cx * 0.7, y + cy * 0.7, 5.6), "WoodDark", "Lanterns", bevel=0)
    cyl(nm + "_Roof", 1.55, 1.0, (x, y, 6.95), "WoodDark", "Lanterns", segs=4, r2=0.15, rot=(0, 0, 45))
    light(nm + "_Light", "POINT", (x, y - 0.4, 5.6), "#FFC85A", 450, 0.5)

# ================================================================= FENCES
def fence(name, a, b):
    a, b = Vector(a), Vector(b)
    d = b - a
    n = max(1, round(d.length / 3.6))
    ang = math.degrees(math.atan2(d.y, d.x))
    for i in range(n + 1):
        p = a + d * (i / n)
        box(f"{name}_Post{i}", (0.7, 0.7, 2.8), (p.x, p.y, 1.4), "WoodDark", "Fence", rot=(0, 0, rng.uniform(-6, 6)), bevel=0.08)
    mid = (a + b) / 2
    for z in (1.0, 2.0):
        box(f"{name}_Rail{z}", (d.length, 0.35, 0.45), (mid.x, mid.y, z), "WoodMid", "Fence", rot=(0, rng.uniform(-1.5, 1.5), ang), bevel=0.06)


fence("FenceL", (-19, -24), (-19, -12))
fence("FenceR", (19, -24), (19, -14))
fence("FenceBack", (-22, 14), (-12, 14))

# ================================================================= TREES, BUSHES, ROCKS, FLOWERS
def round_tree(name, x, y, h, r):
    cyl(name + "_Trunk", 0.9, h, (x, y, h / 2), "Trunk", "Trees", segs=7, r2=0.6)
    blob(name + "_Leaves0", r, (x, y, h + r * 0.4), "Leaf", "Trees", sz=0.85)
    blob(name + "_Leaves1", r * 0.72, (x + r * 0.55, y - r * 0.2, h + r * 0.05), "LeafDark", "Trees", sz=0.85)
    blob(name + "_Leaves2", r * 0.65, (x - r * 0.5, y + r * 0.25, h + r * 0.75), "Leaf", "Trees", sz=0.85)


def pine(name, x, y, h):
    cyl(name + "_Trunk", 0.7, h * 0.3, (x, y, h * 0.15), "Trunk", "Trees", segs=6)
    for i, (f, r) in enumerate(((0.3, 0.36), (0.55, 0.28), (0.78, 0.19))):
        cyl(f"{name}_Tier{i}", h * r, h * 0.36, (x, y, h * f + h * 0.12), "Pine", "Trees", segs=8, r2=0.2,
            rot=(0, 0, rng.uniform(0, 45)))


round_tree("TreeA", -24, 15, 9, 6.0)
round_tree("TreeB", 23, 14, 8, 6.5)
round_tree("TreeC", -27, -6, 7, 5.0)
round_tree("TreeD", 4, 21, 10, 6.0)
round_tree("TreeE", 27, -9, 6, 4.5)
pine("PineA", -10, 20, 20)
pine("PineB", 15, 21, 17)
pine("PineC", -29, 5, 15)
pine("PineD", 29, 4, 16)
pine("PineE", -3, 25, 22)
for i, (x, y, r) in enumerate(((-17, -14, 1.8), (18, -18, 1.6), (-21, -2, 2.0), (12, 11, 1.8), (-12, 12, 1.6),
                                (21, -2, 1.8), (-5, -23, 1.3), (8, -24, 1.4), (-25, -18, 1.6), (25, -20, 1.7))):
    blob(f"Bush{i}", r, (x, y, r * 0.5), rng.choice(("Leaf", "LeafDark")), "Trees", sz=0.75)
for i, (x, y, r) in enumerate(((-22, -22, 1.6), (23, 8, 2.0), (-8, 15, 1.4), (26, -26, 1.2), (-30, -12, 1.8))):
    blob(f"Rock{i}", r, (x, y, r * 0.35), rng.choice(("Stone", "StoneDark")), "Trees", sz=0.65, jitter=0.25, subdiv=0)
for i in range(16):
    a = rng.uniform(0, math.tau)
    d = rng.uniform(21, 31)
    x, y = math.cos(a) * d, math.sin(a) * d
    blob(f"Flower{i}", 0.35, (x, y, 0.3), rng.choice(("Flower", "Gold", "SignRim")), "Trees", jitter=0.1, subdiv=0)

# ================================================================= SCENE SETUP (lights, camera, world)
light("HutSun", "SUN", (0, 0, 60), "#FFF3DD", 3.5, rot=(50, 0, -35))
cam_d = bpy.data.cameras.get("HutCam") or bpy.data.cameras.new("HutCam")
cam_d.lens = 32
cam = bpy.data.objects.new("HutCam", cam_d)
sub("Lights").objects.link(cam)
cam.location = (16, -62, 22)
target = Vector((0, 0, 9))
cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
sc = bpy.context.scene
sc.camera = cam
sc.render.engine = "BLENDER_EEVEE"
sc.render.resolution_x = 1600
sc.render.resolution_y = 900
sc.view_settings.view_transform = "Standard"
world = sc.world or bpy.data.worlds.new("World")
sc.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
if bg:
    bg.inputs["Color"].default_value = lin("#8CC8F2")
    bg.inputs["Strength"].default_value = 1.0

# hide (never delete) the default cube that sits where the hut is
cube = bpy.data.objects.get("Cube")
if cube:
    cube.hide_set(True)
    cube.hide_render = True

result = {"objects": len(col.all_objects), "groups": sorted(subs)}
