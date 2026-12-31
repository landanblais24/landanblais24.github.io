# Everything on the small battle maps: all enemies, towers, main bases, spawn gates, decor and the six boards.
# Run:  blender -b --factory-startup --python battle_kit.py -- <out folder> [preview]
# Makes battle_units/towers/decor.glb, battle_board_<map>.glb and BattleLayouts.lua (decor and hill positions for MapBuilder).
# 1 unit = 1 stud. Front = -Y. Studio import maps Blender (x, y, z) -> Roblox (-x, z, y), so the front is -Z.
# Mesh names: Model[-Head]__HEX[_N]   (_N = neon). "-Head" turns towards its target.
import bpy, bmesh, math, os, random, sys
from mathutils import Matrix, Vector, Euler
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
A = sys.argv[sys.argv.index("--") + 1:]
sys.argv = ["blender", "--", A[0]]
import gui_icons as g
import gui_icons_shop as gs

OUT = os.path.abspath(A[0])
pi, tau = math.pi, math.tau
S = 0.3                                                             # design units -> studs (Config.Game.MapScale)

for o in list(bpy.context.scene.objects):
    bpy.data.objects.remove(o)

groups = {}                                                         # name -> {(hex, neon): bmesh}
cur, cur_mat = None, Matrix()


def begin(name, scale=1.0, at=(0, 0, 0), turn=0.0):
    global cur, cur_mat
    cur = groups.setdefault(name, {})
    cur_mat = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Scale(scale, 4)


def add(t, color, emit, mat):
    t.transform(cur_mat @ mat)
    bmesh.ops.recalc_face_normals(t, faces=t.faces)
    me = bpy.data.meshes.new("t")
    t.to_mesh(me)
    t.free()
    cur.setdefault((color, emit >= 0.8), bmesh.new()).from_mesh(me)
    bpy.data.meshes.remove(me)


def M(loc, rot=(0, 0, 0)):
    return Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4()


def box(loc, size, color, rot=(0, 0, 0), bev=0.08, emit=0.0, taper=1.0):
    t = bmesh.new()
    bmesh.ops.create_cube(t, size=1)
    for v in t.verts:
        k = taper if v.co.z > 0 else 1
        v.co = Vector((v.co.x * size[0] * k, v.co.y * size[1] * k, v.co.z * size[2]))
    bev = min(bev, min(size) * 0.3)
    if bev > 0.03:
        bmesh.ops.bevel(t, geom=list(t.edges), offset=bev, segments=1, affect="EDGES")
    add(t, color, emit, M(loc, rot))


def ball(loc, size, color, rot=(0, 0, 0), emit=0.0, low=False):
    size = (size,) * 3 if not isinstance(size, tuple) else size
    t = bmesh.new()
    big = max(size)
    if low or big < 0.5:
        bmesh.ops.create_icosphere(t, subdivisions=1 if big < 0.3 else 2, radius=1)
    else:
        bmesh.ops.create_uvsphere(t, u_segments=12, v_segments=8, radius=1)
    t.transform(Matrix.Diagonal((*size, 1)))
    add(t, color, emit, M(loc, rot))


def cyl(loc, r, h, color, rot=(0, 0, 0), r2=None, n=32, bev=0.05, emit=0.0):
    t = bmesh.new()
    bmesh.ops.create_cone(t, cap_ends=True, segments=min(n, 12 if r > 0.3 else 6), radius1=r, radius2=r if r2 is None else r2, depth=h)
    add(t, color, emit, M(loc, rot))


def tor(loc, R, r, color, rot=(pi / 2, 0, 0), emit=0.0, n=16, k=5, arc=tau):
    t = bmesh.new()
    full = arc > tau - 0.01
    m = n if full else n + 1
    rings = [[t.verts.new(((R + r * math.cos(j / k * tau)) * math.cos(i / n * arc), (R + r * math.cos(j / k * tau)) * math.sin(i / n * arc), r * math.sin(j / k * tau))) for j in range(k)] for i in range(m)]
    for i in range(n):
        a, b = rings[i], rings[(i + 1) % m]
        for j in range(k):
            t.faces.new((a[j], b[j], b[(j + 1) % k], a[(j + 1) % k]))
    if not full:
        t.faces.new(rings[0]); t.faces.new(rings[-1])
    add(t, color, emit, M(loc, rot))


def poly(pts, depth, color, y=0.0, bev=0.08, emit=0.0):
    t = bmesh.new()
    a = [t.verts.new((x, y - depth / 2, z)) for x, z in pts]
    b = [t.verts.new((x, y + depth / 2, z)) for x, z in pts]
    n = len(pts)
    t.faces.new(a); t.faces.new(b)
    for i in range(n):
        t.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bmesh.ops.triangulate(t, faces=[f for f in t.faces if len(f.verts) > 4])
    add(t, color, emit, Matrix())


# The icon models call these by name inside their own files: point them at the low-poly versions.
for mod in (g, gs):
    for f in (box, ball, cyl, tor, poly):
        setattr(mod, f.__name__, f)
crystal, leaves, eyes = g.crystal, g.leaves, g.eyes

# ---------------------------------------------------------------- enemies
UNITS = {"Sproutling": g.u_sproutling, "PebbleSlinger": g.u_pebble, "Barkback": g.u_barkback, "ShroomBomber": g.u_shroom, "RollingLog": g.u_log, "HedgeWall": g.u_hedge,
         "ElderTreant": g.u_treant, "WrappedThrall": g.u_thrall, "ScarabSwarm": None, "HexPriest": g.u_hex, "SandstoneGolem": g.u_sandgolem, "Sunbinder": g.u_sunbinder,
         "OasisDrummer": g.u_drummer, "DesertWatcher": g.u_watcher, "SnowballImp": g.u_imp, "FrostArcher": g.u_frostarcher, "IcicleHedgehog": g.u_hedgehog, "YetiBrute": g.u_yeti,
         "GlacierMender": g.u_mender, "AvalancheTitan": g.u_titan, "BloomSpirit": g.u_bloom, "SunBattery": g.u_battery, "FrostBeacon": g.u_beacon, "GroveGuardian": gs.u_grove,
         "SunPharaoh": gs.u_pharaoh, "FrostReaper": gs.u_reaper}
SIZE = {"Barkback": 0.62, "RollingLog": 0.62, "HedgeWall": 0.7, "ElderTreant": 1.05, "SandstoneGolem": 0.72, "DesertWatcher": 1.0, "YetiBrute": 0.78, "AvalancheTitan": 1.1,
        "GroveGuardian": 0.9, "SunPharaoh": 0.78, "FrostReaper": 0.75, "ShroomBomber": 0.5, "SnowballImp": 0.5, "IcicleHedgehog": 0.6, "SunBattery": 0.62, "FrostBeacon": 0.62}


def scarab():
    for k in (-1, 1):
        ball((k * 0.27, 0.1, 0.6), (0.52, 0.85, 0.55), "2466C8", (0, 0, k * 0.1))
        for j in (-0.4, 0.1, 0.6):
            box((k * 0.85, j, 0.3), (0.6, 0.1, 0.1), "E2A92C", (0, k * 0.6, 0), 0)
        cyl((k * 0.2, -1.15, 0.9), 0.07, 0.6, "E2A92C", (0.7, k * 0.3, 0), 0.01)
    ball((0, -0.8, 0.5), 0.4, "E2A92C")
    eyes(0.6, -1.12, 0.17, "FF5A4A", 0.09, 3)


for name, make in UNITS.items():
    begin(name, SIZE.get(name, 0.56), (0, 0, 0.12))
    (make or scarab)()

# ---------------------------------------------------------------- towers (about 4 studs tall)
W, WD, WL = "8A5A34", "5E3E26", "B98550"


def stones(r, z, h, a, b, n=8, bump=0.0):
    """A ring of blocks."""
    for i in range(n):
        t = i / n * tau + (z * 7 % 1)
        box((math.cos(t) * r, math.sin(t) * r, z + h / 2), (r * tau / n * 0.93, 0.34, h * 0.94), a if i % 2 else b, (0, 0, t + pi / 2), 0.06)
    cyl((0, 0, z + h / 2), r, h * 0.98, b, n=8)


begin("BoltPost")
stones(0.78, 0, 0.45, "A9ACA0", "8E9186")
stones(0.68, 0.45, 0.4, "B9BCB0", "9A9D92")
for x in (-0.42, 0.42):
    for y in (-0.42, 0.42):
        cyl((x, y, 1.6), 0.13, 1.7, WD, n=6)
    box((x, 0, 1.55), (0.12, 1.1, 0.16), W, (0.6, 0, 0))
box((0, 0, 2.5), (1.6, 1.6, 0.22), WL)
for s in (-1, 1):
    box((s * 0.74, 0, 2.75), (0.14, 1.6, 0.34), W); box((0, s * 0.74, 2.75), (1.6, 0.14, 0.34), W)
poly([(-0.32, 2.4), (0.32, 2.4), (0.32, 1.75), (0, 1.45), (-0.32, 1.75)], 0.06, "3F8F5A", -0.84)
poly([(-0.12, 2.2), (0.12, 2.2), (0, 1.75)], 0.06, "F0E6C8", -0.89)
begin("BoltPost-Head")
cyl((0, 0, 2.95), 0.2, 0.7, WD, n=8)
box((0, -0.1, 3.35), (0.3, 1.7, 0.24), W)
for s in (-1, 1):
    box((s * 0.42, -0.72, 3.38), (0.95, 0.16, 0.18), WD, (0, 0, s * 0.35)); box((s * 0.9, -0.42, 3.38), (0.34, 0.13, 0.15), "C4CCD8", (0, 0, s * 0.8))
    box((s * 0.5, -0.02, 3.38), (1.05, 0.05, 0.05), "F4EBDD", (0, 0, s * -0.62), 0)
cyl((0, -0.6, 3.52), 0.06, 1.7, "E8D5A8", (pi / 2, 0, 0)); cyl((0, -1.55, 3.52), 0.15, 0.36, "C4CCD8", (pi / 2, 0, 0), 0.01, 4)

begin("ThornTrap")
cyl((0, 0, 0.12), 1.15, 0.24, "6B4A2E", n=10)
random.seed(3)
for i in range(9):
    a = i / 9 * tau
    tor((math.cos(a) * 0.62, math.sin(a) * 0.62, 0.15), 0.62, 0.13, "3F7A34" if i % 2 else "56963F", (pi / 2, 0, a + 0.5), n=7, arc=pi)
    for k in (0.5, 1.2, 1.9):
        p = Vector((math.cos(a) * 0.62 + math.cos(a + 0.5) * 0.62 * math.cos(k), math.sin(a) * 0.62 + math.sin(a + 0.5) * 0.62 * math.cos(k), 0.15 + 0.7 * math.sin(k)))
        cyl(p, 0.08, 0.36, "E9DDB4", (random.uniform(-0.8, 0.8), random.uniform(-0.8, 0.8), 0), 0.01, 4)
begin("ThornTrap-Head")
for i in range(6):
    a = i / 6 * tau
    ball((math.cos(a) * 0.42, math.sin(a) * 0.42, 1.1), (0.4, 0.2, 0.3), "D8335A" if i % 2 else "F0527A", (0, -0.6, a))
ball((0, 0, 1.05), 0.4, "8E1F45", low=True)
ball((0, 0, 1.36), 0.2, "FFE27A", emit=1)

begin("WatchTower")
stones(0.95, 0, 0.5, "A9ACA0", "8E9186", 9)
for x in (-1, 1):
    for y in (-1, 1):
        cyl((x * 0.58, y * 0.58, 1.9), 0.14, 3.0, WD, (y * 0.07, -x * 0.07, 0), n=6)
for z in (1.1, 2.2):
    for s in (-1, 1):
        box((s * 0.6, 0, z), (0.1, 1.25, 0.12), W, (s * 0.5, 0, 0)); box((0, s * 0.6, z), (1.25, 0.1, 0.12), W, (0, s * 0.5, 0))
box((0, 0, 3.3), (1.75, 1.75, 0.2), WL)
for s in (-1, 1):
    box((s * 0.8, 0, 3.62), (0.13, 1.75, 0.5), W); box((0, s * 0.8, 3.62), (1.75, 0.13, 0.5), W)
    for y in (-1, 1):
        box((s * 0.72, y * 0.72, 4.05), (0.14, 0.14, 1.3), WD)
cyl((0, 0, 5.05), 1.4, 1.0, "3F8F5A", (0, 0, pi / 4), 0.05, 4); cyl((0, 0, 4.6), 1.48, 0.16, "2F6E45", (0, 0, pi / 4), n=4)
begin("WatchTower-Head")
box((0, 0, 3.95), (0.5, 0.4, 0.7), "3F8F5A"); ball((0, 0, 4.45), 0.24, "E8C39E", low=True); cyl((0, 0, 4.66), 0.3, 0.3, "2F6E45", r2=0.02, n=8)
tor((0, -0.55, 4.05), 0.5, 0.05, WD, (0, pi / 2, pi / 2), n=8, arc=pi)

SA, SB, SC = "E9C078", "D3A45C", "B9853F"
begin("SandSpire")
box((0, 0, 0.25), (1.9, 1.9, 0.5), SB); box((0, 0, 0.7), (1.45, 1.45, 0.42), SA)
box((0, 0, 1.9), (1.1, 1.1, 2.1), SA, taper=0.72)
for z, w in ((1.1, 1.14), (2.55, 0.94)):
    box((0, 0, z), (w, w, 0.14), "3A6FB8")
for a in range(4):
    box((math.cos(a * pi / 2) * 0.5, math.sin(a * pi / 2) * 0.5, 1.8), (0.1, 0.26, 0.6), "7A3A22", (0, 0, a * pi / 2), 0)
box((0, 0, 3.05), (1.0, 1.0, 0.24), SB)
for x in (-0.4, 0.4):
    for y in (-0.4, 0.4):
        cyl((x, y, 3.4), 0.12, 0.5, "FFC52E", r2=0.02, n=4)
begin("SandSpire-Head")
ball((0, 0, 3.75), 0.42, "3A2060", low=True); ball((0, -0.3, 3.8), (0.2, 0.18, 0.2), "FF9A2E", emit=1)
tor((0, 0, 3.75), 0.62, 0.06, "FFC52E", (0.3, 0.2, 0))

begin("ScarabMortar")
box((0, 0, 0.35), (2.0, 2.0, 0.7), SB, taper=0.9); box((0, 0, 0.85), (1.6, 1.6, 0.34), SA)
for x in (-0.8, 0.8):
    for y in (-0.8, 0.8):
        box((x, y, 0.95), (0.34, 0.34, 0.6), SC); cyl((x, y, 1.4), 0.2, 0.34, "FFC52E", (0, 0, pi / 4), 0.02, 4)
begin("ScarabMortar-Head")
for s in (-1, 1):
    box((s * 0.52, 0.1, 1.45), (0.18, 0.8, 0.95), SC)
cyl((0, -0.2, 1.75), 0.52, 1.5, "2F7F8C", (0.75, 0, 0), 0.42, 10); cyl((0, -0.68, 2.27), 0.52, 0.2, "FFC52E", (0.75, 0, 0), n=10); cyl((0, -0.76, 2.36), 0.32, 0.12, "20161C", (0.75, 0, 0), n=10)
cyl((0, 0.27, 1.25), 0.56, 0.2, "FFC52E", (0.75, 0, 0), n=10)
for s in (-1, 1):
    ball((s * 0.14, 0.0, 2.2), (0.2, 0.32, 0.16), "2466C8", (0.75, 0, 0))

begin("SunbeamLens")
box((0, 0, 0.3), (2.0, 2.0, 0.6), SB); box((0, 0, 0.8), (1.5, 1.5, 0.44), SA); cyl((0, 0, 1.6), 0.5, 1.3, SA, r2=0.38, n=8); cyl((0, 0, 2.25), 0.6, 0.2, "FFC52E", n=8)
for s in (-1, 1):
    box((s * 0.8, 0.0, 1.3), (0.26, 0.26, 0.8), SC); cyl((s * 0.8, 0, 1.85), 0.18, 0.34, "FFC52E", (0, 0, pi / 4), 0.02, 4)
begin("SunbeamLens-Head")
tor((0, 0, 3.35), 0.95, 0.13, "FFC52E", n=14)
cyl((0, 0, 3.35), 0.72, 0.16, "FFB43A", (pi / 2, 0, 0), n=12, emit=1); cyl((0, -0.06, 3.35), 0.4, 0.2, "FFE9A0", (pi / 2, 0, 0), n=10, emit=1)
for i in range(8):
    a = i / 8 * tau
    cyl((math.cos(a) * 1.18, 0, 3.35 + math.sin(a) * 1.18), 0.13, 0.36, "E2902C", (0, pi / 2 - a, 0), 0.01, 4)

begin("EmberShard")
box((0, 0, 0.25), (1.8, 1.8, 0.5), "8A5638"); cyl((0, 0, 0.85), 0.5, 0.8, "A9683F", r2=0.4, n=8); cyl((0, 0, 1.45), 0.5, 0.5, "5A3A2C", r2=0.95, n=8); cyl((0, 0, 1.7), 0.82, 0.1, "FF6A1E", n=8, emit=1)
for i in range(4):
    a = i * pi / 2 + pi / 4
    cyl((math.cos(a) * 0.85, math.sin(a) * 0.85, 1.75), 0.11, 0.6, "FFC52E", (-math.sin(a) * 0.4, math.cos(a) * 0.4, 0), 0.01, 4)
begin("EmberShard-Head")
cyl((0, 0, 2.95), 0.02, 1.0, "FFB02E", r2=0.5, n=6, emit=1); cyl((0, 0, 3.9), 0.5, 0.9, "FF8A1E", r2=0.01, n=6, emit=1)
for i in range(3):
    a = i / 3 * tau
    cyl((math.cos(a) * 0.8, math.sin(a) * 0.8, 2.6 + i * 0.25), 0.14, 0.5, "FFD23A", (0.4, 0.3, 0), 0.01, 4, emit=1)

IA, IB, IC, SN = "A8D4F2", "7FB8E6", "5A94CC", "F4FBFF"
begin("FrostPylon")
stones(0.95, 0, 0.4, IB, IC, 8); cyl((0, 0, 0.5), 1.05, 0.24, SN, r2=0.8, n=9); cyl((0, 0, 0.95), 0.6, 0.8, IA, r2=0.45, n=6)
for i in range(5):
    a = i / 5 * tau + 0.3
    cyl((math.cos(a) * 0.72, math.sin(a) * 0.72, 0.9), 0.2, 1.1, "9FE4FF", (-math.sin(a) * 0.5, math.cos(a) * 0.5, 0), 0.01, 5)
begin("FrostPylon-Head")
cyl((0, 0, 2.2), 0.12, 1.1, "6FD0F8", r2=0.5, n=6); cyl((0, 0, 3.4), 0.5, 1.3, "A6EEFF", r2=0.01, n=6); cyl((0, 0, 2.75), 0.55, 0.12, "D8FAFF", n=6, emit=1)

begin("IcicleLauncher")
stones(1.0, 0, 0.45, IB, IC, 9); cyl((0, 0, 0.55), 1.1, 0.22, SN, r2=0.9, n=9); box((0, 0, 1.1), (1.0, 1.0, 0.95), IA); box((0, 0, 1.65), (1.35, 1.35, 0.2), SN)
begin("IcicleLauncher-Head")
cyl((0, 0, 1.95), 0.3, 0.5, IC, n=8); box((0, 0, 2.3), (0.46, 1.8, 0.34), IB)
for s in (-1, 1):
    box((s * 0.55, -0.6, 2.35), (1.15, 0.2, 0.24), IC, (0, 0, s * 0.4)); cyl((s * 1.06, -0.36, 2.35), 0.16, 0.6, "9FE4FF", (0.0, s * 1.2, 0), 0.01, 5)
cyl((0, -0.75, 2.66), 0.24, 1.9, "C8F6FF", (pi / 2, 0, 0), 0.01, 6); cyl((0, 0.35, 2.66), 0.26, 0.3, "6FD0F8", (pi / 2, 0, 0), n=6)

begin("BlizzardTotem")
stones(0.9, 0, 0.4, IB, IC, 8); cyl((0, 0, 0.5), 1.0, 0.24, SN, r2=0.7, n=9)
for i, (c, w) in enumerate(((IB, 1.25), (IA, 1.12), (IB, 1.0))):
    z = 1.05 + i * 0.95
    box((0, 0, z), (w, w, 0.88), c, bev=0.12)
    for s in (-1, 1):
        box((s * w * 0.24, -w * 0.5, z + 0.12), (0.2, 0.08, 0.16), "E8FCFF", (0, s * 0.3, 0), 0, 1)
        if i % 2:
            box((s * w * 0.72, 0, z), (0.5, 0.2, 0.5), SN, (0, s * -0.4, 0))
    box((0, -w * 0.5, z - 0.2), (w * 0.5, 0.08, 0.12), "2F5E94", bev=0)
cyl((0, 0, 3.6), 0.62, 0.36, SN, r2=0.3, n=8)
begin("BlizzardTotem-Head")
tor((0, 0, 3.2), 1.0, 0.07, "C8F6FF", (0.15, 0.1, 0), 1)
for i in range(5):
    a = i / 5 * tau
    cyl((math.cos(a) * 1.0, math.sin(a) * 1.0, 3.25), 0.13, 0.5, "9FE4FF", (0, 0, a), 0.01, 5)

begin("Rubble")
random.seed(8)
for i in range(11):
    a, r = random.uniform(0, tau), random.uniform(0.1, 0.85)
    s = random.uniform(0.25, 0.6)
    box((math.cos(a) * r, math.sin(a) * r, s * 0.32), (s, s * 0.8, s * 0.7), ("8E8C86", "75736E", "5E5C58")[i % 3], (random.uniform(-0.4, 0.4), random.uniform(-0.4, 0.4), a), 0.05)

# ---------------------------------------------------------------- main bases (8-10 studs tall)
begin("WardenKeep", 1.28)
g.random = random
g.keep(0, 0.2, 0.25, "B9B6A8", "8E8C80", "3F8F5A", "FFD98A", 1.25)
cyl((0, 0.3, 0.15), 3.1, 0.3, "8E8C80", n=12)
for s in (-1, 1):
    box((s * 2.35, -1.3, 0.75), (0.7, 0.7, 1.2), "B9B6A8"); box((s * 2.35, -1.3, 1.42), (0.9, 0.9, 0.2), "8E8C80"); cyl((s * 2.35, -1.3, 1.75), 0.34, 0.5, "FFD98A", r2=0.02, n=4, emit=1)
    box((s * 1.55, -1.45, 0.55), (0.95, 0.35, 0.75), "A9A698")
box((0, -0.62, 1.0), (0.95, 0.16, 1.4), "5E3E26")
begin("TombOfRedSun", 1.25)
for i in range(7):
    w = 5.4 - i * 0.74
    box((0, 0, 0.32 + i * 0.6), (w, w, 0.62), (SA, SB)[i % 2], bev=0.06)
for s in (-1, 1):
    box((s * 2.3, -2.7, 1.1), (0.5, 0.5, 2.2), SA); cyl((s * 2.3, -2.7, 2.45), 0.36, 0.6, "FFC52E", (0, 0, pi / 4), 0.01, 4)
    box((s * 0.75, -2.6, 0.9), (0.42, 0.7, 1.8), SC)
box((0, -2.6, 1.9), (2.1, 0.8, 0.36), SC); box((0, -2.55, 0.85), (1.1, 0.5, 1.6), "3A1A18"); box((0, -2.83, 0.8), (0.8, 0.06, 1.3), "E8602A", emit=1)
for i in range(5):
    box((0, -2.95 + i * 0.0, 0.1 + i * 0.0), (1.3, 0.9, 0.2), SB)
    break
begin("TombOfRedSun-Head", 1.25)
ball((0, 0, 5.75), 0.72, "F0522A", emit=1, low=True); tor((0, 0, 5.75), 1.12, 0.1, "FFC52E")
for i in range(8):
    a = i / 8 * tau
    cyl((math.cos(a) * 1.4, 0, 5.75 + math.sin(a) * 1.4), 0.14, 0.42, "FFC52E", (0, pi / 2 - a, 0), 0.01, 4)
begin("RimeBastion", 1.3)
g.keep(0, 0.2, 0.25, "9CCBF0", "6FA6DA", "3A78C8", "D8FAFF", 1.25)
cyl((0, 0.3, 0.15), 3.1, 0.3, SN, n=12)
box((0, -0.62, 1.0), (0.95, 0.16, 1.4), "274C80")
for x, y, h, l in ((-2.6, -0.4, 2.8, -0.2), (2.6, -0.4, 2.8, 0.2), (-2.9, 0.9, 2.0, -0.35), (2.9, 0.9, 2.0, 0.35), (-1.9, -1.4, 1.4, -0.3), (1.9, -1.4, 1.4, 0.3), (0, 2.1, 3.2, 0)):
    crystal((x, y, h * 0.33), 0.34, h, "8FE0FF", (0, l, 0), 0.2)

# ---------------------------------------------------------------- spawn gates (units come out of the front, -Y)
begin("GateMoss")
tor((0, 0.7, 0.9), 1.75, 0.5, "7A5232", (pi / 2, 0, 0), n=14, k=6); tor((0, 1.6, 0.9), 1.7, 0.52, "6A4428", (pi / 2, 0, 0), n=14, k=6); tor((0, 2.5, 0.9), 1.6, 0.55, "7A5232", (pi / 2, 0, 0), n=14, k=6)
tor((0, 0.25, 0.9), 1.72, 0.3, "D9AE74", (pi / 2, 0, 0), n=14, k=6); cyl((0, 2.0, 0.9), 1.5, 0.3, "120C14", (pi / 2, 0, 0), n=12)
leaves([(-1.6, 1.0, 2.4), (-0.6, 1.3, 2.95), (0.7, 1.1, 2.95), (1.7, 1.4, 2.3), (0, 2.2, 3.0), (-2.2, 1.6, 1.4), (2.3, 1.6, 1.2)], "4C9A3A", 0.6)
for x in (-2.3, 2.2):
    cyl((x, -0.1, 0.35), 0.13, 0.7, "F3E3C8", n=6); ball((x, -0.1, 0.75), (0.42, 0.42, 0.28), "E0392F")
begin("GateSun")
box((0, 1.6, 1.9), (5.2, 2.4, 3.8), SB, taper=0.85, bev=0.1); box((0, 1.5, 4.0), (4.0, 1.9, 0.5), SA); box((0, 0.35, 1.45), (2.5, 0.3, 2.9), "1A0E12")
for s in (-1, 1):
    box((s * 1.5, 0.15, 1.6), (0.6, 0.7, 3.2), SA); box((s * 2.6, -0.1, 0.9), (0.7, 0.9, 1.8), SC); ball((s * 2.6, -0.3, 2.1), (0.42, 0.5, 0.42), "3A6FB8"); box((s * 2.6, -0.62, 2.05), (0.3, 0.3, 0.22), "FFC52E")
box((0, 0.1, 3.3), (3.9, 0.75, 0.6), SA); ball((0, -0.3, 3.35), (0.34, 0.14, 0.34), "FF9A2E", emit=1)
for s in (-1, 1):
    poly([(s * 0.35, 3.3), (s * 1.6, 3.55), (s * 1.3, 3.2)][::s], 0.12, "FFC52E", -0.32)
begin("GateRime")
random.seed(5)
for i in range(9):
    a = pi * i / 8
    box((math.cos(a) * 2.2, 0.8 + random.uniform(-0.2, 0.2), math.sin(a) * 2.3 + 0.35), (1.25, 1.9, 1.1), (IB, IC, IA)[i % 3], (0, -a, 0), 0.14)
for x, y, h, c in ((-2.6, 1.8, 3.6, IC), (2.5, 1.9, 3.2, IB), (0, 2.2, 4.6, IC), (-1.2, 2.2, 4.0, IB), (1.4, 2.2, 3.8, IC)):
    box((x, y, h / 2), (1.7, 1.7, h), c, (0, 0, x), 0.2, taper=0.7); box((x, y, h), (1.1, 1.1, 0.3), SN, (0, 0, x))
cyl((0, 1.4, 1.1), 1.8, 0.3, "0E1A30", (pi / 2, 0, 0), n=12)
for x in (-1.2, -0.5, 0.3, 1.0):
    cyl((x, 0.0, 2.35 - abs(x) * 0.35), 0.01, 0.7, "D8FAFF", r2=0.15, n=5)

# ---------------------------------------------------------------- decor
begin("Oak")
cyl((0, 0, 0.7), 0.24, 1.4, "7A5232", r2=0.17, n=7)
for p, r, c in (((0, 0, 2.1), 0.95, "5DB544"), ((0.6, 0.1, 1.7), 0.62, "4C9F3C"), ((-0.55, 0.2, 1.75), 0.66, "4C9F3C"), ((0.1, -0.5, 1.7), 0.6, "6CC650"), ((0, 0.1, 2.8), 0.6, "6CC650")):
    ball(p, r, c, low=True)
begin("RoundTree")
cyl((0, 0, 0.8), 0.2, 1.6, "8A6340", n=6); ball((0, 0, 2.2), (0.9, 0.9, 1.05), "77CC4E", low=True); ball((0.5, -0.4, 1.85), 0.45, "5DB544", low=True)
begin("Bush")
for p, r, c in (((0, 0, 0.35), 0.55, "4C9F3C"), ((0.5, 0.1, 0.28), 0.42, "5DB544"), ((-0.45, 0.05, 0.28), 0.4, "5DB544")):
    ball(p, r, c, low=True)
for x, y, z in ((0.2, -0.45, 0.5), (-0.3, -0.35, 0.4), (0.6, -0.25, 0.4)):
    ball((x, y, z), 0.09, "FF7DB8")
begin("Mushrooms")
for x, y, s in ((0, 0, 1), (0.5, 0.2, 0.65), (-0.4, 0.3, 0.55)):
    cyl((x, y, 0.35 * s), 0.14 * s, 0.7 * s, "F3E3C8", n=6); ball((x, y, 0.75 * s), (0.42 * s, 0.42 * s, 0.28 * s), "E0392F", low=True); ball((x, y - 0.25 * s, 0.9 * s), 0.08 * s, "FFF4E2")
begin("Flowers")
random.seed(2)
for i in range(7):
    x, y = random.uniform(-0.6, 0.6), random.uniform(-0.6, 0.6)
    cyl((x, y, 0.16), 0.03, 0.32, "4C9F3C"); ball((x, y, 0.36), (0.13, 0.13, 0.08), ("FFE27A", "FF7DB8", "FFFFFF", "9A7CFF")[i % 4])
begin("Rock")
for p, s, c in (((0, 0, 0.3), (0.7, 0.55, 0.45), "9AA0A8"), ((0.6, 0.2, 0.18), (0.4, 0.34, 0.28), "868C96")):
    ball(p, s, c, low=True)
begin("Stump")
cyl((0, 0, 0.3), 0.42, 0.6, "7A5232", r2=0.36, n=8); cyl((0, 0, 0.61), 0.33, 0.04, "D9AE74", n=8)
begin("Cactus")
cyl((0, 0, 0.95), 0.28, 1.9, "4E9A4C", n=8); ball((0, 0, 1.9), 0.28, "4E9A4C", low=True)
for s, z in ((1, 1.0), (-1, 0.75)):
    box((s * 0.42, 0, z), (0.5, 0.26, 0.26), "4E9A4C"); box((s * 0.6, 0, z + 0.32), (0.27, 0.27, 0.75), "5DAE58"); ball((s * 0.6, 0, z + 0.74), 0.13, "FF7DB8")
begin("Palm")
for i in range(5):
    cyl((0.12 * i * i * 0.35, 0, 0.3 + i * 0.52), 0.2 - i * 0.012, 0.56, "A9764A" if i % 2 else "8F6038", (0, 0.1 * i, 0), n=6)
for i in range(7):
    a = i / 7 * tau
    d = Vector((math.cos(a), math.sin(a), 0))
    box(Vector((0.7, 0, 2.85)) + d * 0.55, (1.1, 0.36, 0.08), "4FA845" if i % 2 else "63BC52", (0, 0.15, a), 0); box(Vector((0.7, 0, 2.6)) + d * 1.25, (0.6, 0.26, 0.07), "4FA845", (0, 0.7, a), 0)
for x in (-0.14, 0.16):
    ball((0.7 + x, -0.1, 2.62), 0.16, "6A4428")
begin("DeadTree")
cyl((0, 0, 0.8), 0.17, 1.6, "8A6A4E", (0, 0.1, 0), 0.1, 6)
for x, z, r in ((0.4, 1.6, 0.8), (-0.3, 1.35, -0.8), (0.12, 2.0, 0.2)):
    cyl((x, 0, z), 0.08, 0.9, "8A6A4E", (0, r, 0), 0.03, 5)
begin("SandRock")
box((0, 0, 0.35), (1.3, 1.0, 0.7), "C98F52", (0, 0, 0.3), 0.14); box((0.15, 0.05, 0.85), (0.8, 0.7, 0.4), "DDA96A", (0, 0, 0.7), 0.1)
begin("RuinPillar")
box((0, 0, 0.14), (0.95, 0.95, 0.28), SB)
for i in range(3):
    cyl((0.03 * i, 0, 0.55 + i * 0.52), 0.34, 0.5, SA if i % 2 else SB, (0, 0, i * 0.4), n=8)
box((0.12, 0, 2.02), (0.85, 0.85, 0.2), SA, (0, 0.18, 0.2))
begin("Pot")
cyl((0, 0, 0.2), 0.2, 0.4, "C2412D", r2=0.32, n=8); cyl((0, 0, 0.5), 0.32, 0.22, "D8583B", r2=0.18, n=8); cyl((0, 0, 0.66), 0.22, 0.1, "1FA79A", n=8)
begin("SnowPine")
cyl((0, 0, 0.3), 0.17, 0.6, "6A4428", n=6)
for i in range(4):
    r = 0.95 - i * 0.2
    cyl((0, 0, 0.75 + i * 0.58), r, 0.78, "2F7C84" if i % 2 else "38898F", r2=0.12, n=8); cyl((0, 0, 0.96 + i * 0.58), r * 0.66, 0.44, "F4FBFF", r2=0.1, n=8)
begin("IceShard")
for x, y, h, l in ((0, 0, 2.2, 0.05), (-0.42, 0.1, 1.4, -0.35), (0.42, -0.05, 1.5, 0.38), (0.1, -0.35, 0.9, 0.1)):
    crystal((x, y, h * 0.33), 0.24, h, "8FDCFF", (0, l, 0), 0.2)
begin("SnowRock")
ball((0, 0, 0.28), (0.75, 0.6, 0.42), "7FA6C8", low=True); ball((0, 0.03, 0.46), (0.62, 0.5, 0.32), "F4FBFF", low=True)
begin("Snowman")
for z, r in ((0.45, 0.5), (1.12, 0.37), (1.65, 0.27)):
    ball((0, 0, z), r, "F4FBFF", low=True)
cyl((0, -0.38, 1.65), 0.07, 0.36, "FF8A2E", (pi / 2, 0, 0), 0.01, 5); cyl((0, 0, 1.95), 0.24, 0.3, "2A2F45", n=8); cyl((0, 0, 1.84), 0.36, 0.06, "2A2F45", n=8); cyl((0, 0, 1.4), 0.32, 0.12, "D8433B", n=8)
for s in (-1, 1):
    ball((s * 0.1, -0.24, 1.72), 0.045, "14131F"); cyl((s * 0.6, 0, 1.2), 0.04, 0.7, "6A4428", (0, s * 1.0, 0), n=5)
begin("Cabin")
for i in range(5):
    for s in (-1, 1):
        cyl((0, s * 1.0, 0.18 + i * 0.32), 0.17, 2.7, "8A5A34" if i % 2 else "9C6A40", (0, pi / 2, 0), n=6); cyl((s * 1.2, 0, 0.18 + i * 0.32), 0.17, 2.2, "9C6A40" if i % 2 else "8A5A34", (pi / 2, 0, 0), n=6)
box((0, 0, 0.85), (2.3, 1.9, 1.6), "7A4E2E")
for s in (-1, 1):
    box((0, s * 0.68, 2.15), (3.0, 1.75, 0.2), "F4FBFF", (s * -0.72, 0, 0)); box((0, s * 0.66, 2.02), (2.8, 1.65, 0.12), "5E3E26", (s * -0.72, 0, 0))
for s in (-1, 1):
    t = bmesh.new(); vs = [t.verts.new(p) for p in ((s * 1.15, -1.0, 1.6), (s * 1.15, 1.0, 1.6), (s * 1.15, 0, 2.5))]; t.faces.new(vs); t.faces.new([t.verts.new(v.co + Vector((s * 0.12, 0, 0))) for v in vs]); add(t, "9C6A40", 0, Matrix())
box((0.5, -1.15, 0.6), (0.6, 0.12, 1.1), "4A3120"); box((-0.55, -1.15, 0.95), (0.55, 0.12, 0.5), "FFD27A", emit=1); box((0.8, 0.5, 2.7), (0.42, 0.42, 1.0), "8E8C86"); box((0.8, 0.5, 3.22), (0.5, 0.5, 0.12), "F4FBFF")
begin("Igloo")
t = bmesh.new()
bmesh.ops.create_uvsphere(t, u_segments=12, v_segments=8, radius=1.3)
bmesh.ops.delete(t, geom=[v for v in t.verts if v.co.z < -0.1], context="VERTS")
add(t, "E6F6FF", 0, Matrix())
for z, r in ((0.45, 1.24), (0.9, 0.96)):
    tor((0, 0, z), r, 0.04, "A8D4F2", (0, 0, 0), n=12, k=4)
tor((0, -1.25, 0.0), 0.55, 0.16, "C8E8FA", (pi / 2, 0, 0), n=8, k=5, arc=pi); tor((0, -1.0, 0.0), 0.55, 0.16, "E6F6FF", (pi / 2, 0, 0), n=8, k=5, arc=pi); cyl((0, -1.05, 0.05), 0.5, 0.3, "1A2C4A", (pi / 2, 0, 0), n=10)
MODEL_NAMES = list(groups)

# ---------------------------------------------------------------- boards
V = lambda x, z: Vector((x * S, z * S))
MAPS = {
    "MossgateMeadows": {
        "ground": ("7FCB52", "72BF48"), "path": ("DCCBA0", "CDBB8E", "E8DBB6"), "dirt": "A98D62", "arrow": "FFF6DC", "edge": ("A4A9B0", "8C929C", "B4B8BE"), "cliff": ("96734C", "846340", "A5825A"), "lip": "5EA83A",
        "deck": ("C9C4B4", "BAB4A2", "D4CFC0"), "rock": ("8A7A68", "776958"), "hill": ("8ED45E", "80C853"),
        "PathA": [(-110, -110), (-110, -40), (-20, -40), (-20, 40), (100, 40), (100, 95)], "PathB": [(-110, -110), (-110, 10), (-55, 10), (-55, -90), (45, -90), (45, 20), (100, 20), (100, 95)],
        "gate": (-110, -112), "base": (100, 109), "stand": (-44.5, 12), "pools": [],
        "decor": (("Oak", 6, 1.1), ("RoundTree", 6, 0.9), ("Bush", 7, 0.8), ("Mushrooms", 5, 0.6), ("Flowers", 12, 0.6), ("Rock", 6, 0.8), ("Stump", 3, 0.6)),
        "Sockets": {
            "Chill": "S1={-99,-75}, S2={-76,-29}, S3={-9,-27}, S4={-18,51}, S5={51,29}, S6={89,60}",
            "Uneasy": "S1={-99,-84}, S2={-102,-29}, S3={-50,-51}, S4={-31,-18}, S5={-31,33}, S6={25,51}, S7={77,29}, S8={89,69}",
            "Intense": "S10={89,64}, S1={-99,-79}, S2={-121,-18}, S3={-76,-1}, S4={-44,-30}, S5={-53,-101}, S6={8,-79}, S7={56,-65}, S8={34,-4}, S9={83,9}",
            "Nightmare": "S10={34,-48}, S11={56,-4}, S12={65,31}, S13={111,29}, S14={89,73}, S1={-99,-88}, S2={-121,-44}, S3={-99,-0}, S4={-76,21}, S5={-66,-13}, S6={-44,-57}, S7={-44,-101}, S8={-1,-79}, S9={43,-101}",
            "Extra": "E1={-89,-48}, E2={-34,0}, E3={-22,-111}, E4={24,-35}, E5={121,34}"}},
    "SunscarDunes": {
        "ground": ("EDCF8C", "E5C47C"), "path": ("FAEBC4", "F0DCAA", "FFF3D4"), "dirt": "C99E5E", "arrow": "C8743A", "edge": ("C98F52", "B87E44", "D8A264"), "cliff": ("D39E5E", "BF894C", "E0AE70"), "lip": "D8B068",
        "deck": ("E2BC80", "D3AB6C", "EBC990"), "rock": ("B8824A", "A0703E"), "hill": ("F3D898", "EACB86"),
        "PathA": [(-112, 0), (-70, 0), (-30, 8), (30, -8), (70, 0), (95, 0)], "PathB": [(-112, 0), (-95, 0), (-95, -100), (55, -100), (55, -25), (-35, -25), (-35, 95), (85, 95), (85, 0), (95, 0)],
        "gate": (-114, 0), "base": (109, 0), "stand": (0, 44.5), "pools": [(0, -62, 17), (0, 55, 17)],
        "decor": (("Palm", 7, 0.9), ("Cactus", 8, 0.8), ("DeadTree", 4, 0.8), ("SandRock", 7, 0.9), ("RuinPillar", 6, 0.8), ("Pot", 6, 0.5)),
        "Sockets": {
            "Chill": "S1={-94,-11}, S2={-62,13}, S3={-28,-4}, S4={12,8}, S5={45,-16}, S6={77,11}",
            "Uneasy": "S1={-99,-11}, S2={-72,11}, S3={-44,-6}, S4={-18,16}, S5={2,-12}, S6={33,3}, S7={58,-14}, S8={82,11}",
            "Intense": "S10={96,29}, S1={-106,-22}, S2={-106,-100}, S3={-18,-111}, S4={66,-95}, S5={47,-14}, S6={-30,-36}, S7={-46,48}, S8={-4,106}, S9={73,84}",
            "Nightmare": "S10={-46,70}, S11={-4,84}, S12={51,106}, S13={74,73}, S14={74,18}, S1={-84,-11}, S2={-84,-66}, S3={-73,-111}, S4={-18,-89}, S5={38,-111}, S6={44,-62}, S7={36,-14}, S8={-19,-36}, S9={-24,15}",
            "Extra": "E1={-116,-61}, E2={21,-121}, E3={8,-4}, E4={-56,87}, E5={64,68}"}},
    "RimefallPass": {
        "ground": ("DCF2FC", "CBE8F8"), "path": ("93C6EA", "A8D4F0", "84BAE2"), "dirt": "6699C8", "arrow": "F4FCFF", "edge": ("F8FDFF", "E2F1FA", "D2E6F4"), "cliff": ("7FB2E0", "6A9FD2", "94C2EA"), "lip": "F4FBFF",
        "deck": ("BCD6EA", "A9C8E0", "CDE2F2"), "rock": ("6A94C0", "5A82AE"), "hill": ("EEF9FF", "E2F3FC"),
        "PathA": [(0, -112), (0, -20), (35, 15), (35, 70), (0, 70), (0, 96)], "PathB": [(0, -112), (0, -70), (-90, -70), (-90, 10), (75, 10), (75, 70), (0, 70), (0, 96)],
        "gate": (0, -114), "base": (0, 110), "stand": (44.5, -4), "pools": [],
        "decor": (("SnowPine", 14, 0.9), ("IceShard", 6, 0.7), ("SnowRock", 7, 0.8), ("Snowman", 2, 0.7), ("Cabin", 2, 2.0), ("Igloo", 2, 1.7)),
        "Sockets": {
            "Chill": "S1={11,-91}, S2={-11,-48}, S3={19,-17}, S4={24,24}, S5={46,67}, S6={-11,75}",
            "Uneasy": "S1={11,-96}, S2={-11,-64}, S3={11,-32}, S4={7,2}, S5={46,18}, S6={24,51}, S7={22,81}, S8={-11,80}",
            "Intense": "S10={1,59}, S1={11,-85}, S2={-39,-81}, S3={-101,-68}, S4={-101,-14}, S5={-60,-1}, S6={-6,21}, S7={48,-1}, S8={64,36}, S9={55,81}",
            "Nightmare": "S10={63,21}, S11={86,36}, S12={70,81}, S13={32,81}, S14={-11,77}, S1={11,-93}, S2={-16,-81}, S3={-54,-59}, S4={-101,-68}, S5={-79,-29}, S6={-101,9}, S7={-52,-1}, S8={-14,21}, S9={25,-1}",
            "Extra": "E1={-12,-49}, E2={-111,-41}, E3={-33,-11}, E4={75,-11}, E5={28,91}"}},
}
import re
parse = lambda t: {k: (float(x), float(z)) for k, x, z in re.findall(r"(\w+)=\{(-?\d+),(-?\d+)\}", t)}
HALF, DECK, CELL, DROP = 39.0, 50.0, 3.0, 1.0


def seg_dist(p, a, b):
    d = b - a
    t = max(0, min(1, (p - a).dot(d) / d.length_squared))
    return (p - a - d * t).length


# Roblox (X, height, Z) -> Blender. Boxes are symmetric, so the mirrored X only matters for positions and turns.
def bx(X, h, Z, size, color, turn=0.0, bev=0.06, taper=1.0, emit=0.0, tilt=0.0):
    """size = (along X, along Z, height)"""
    box((-X, Z, h), size, color, (tilt, 0, -turn), bev, emit, taper)


def flat(pts, h, color):
    t = bmesh.new()
    f = t.faces.new([t.verts.new((-X, Z, h)) for X, Z in pts])
    f.normal_update()
    if f.normal.z < 0:
        f.normal_flip()
    t.transform(cur_mat)
    me = bpy.data.meshes.new("t"); t.to_mesh(me); t.free()
    cur.setdefault((color, False), bmesh.new()).from_mesh(me)
    bpy.data.meshes.remove(me)


layouts = {}


def board(mid, pid, sets):
    m = MAPS[mid]
    rng = random.Random(mid + pid)
    begin(f"{mid}_{pid}")
    pts = [V(*p) for p in m[pid]]
    segs = list(zip(pts[:-1], pts[1:]))
    path_d = lambda p: min(seg_dist(p, a, b) for a, b in segs)
    socks = [V(*q) for s in sets for q in parse(m["Sockets"][s]).values()]
    gate, base = V(*m["gate"]), V(*m["base"])
    pools = [(V(x, z), r * S) for x, z, r in m["pools"]]

    def free(p, r):
        return path_d(p) > 1.9 + r and all((p - q).length > 1.5 + r for q in socks) and (p - base).length > 5.0 + r and (p - gate).length > 4.2 + r and all((p - q).length > k + 0.5 + r for q, k in pools)

    # checker ground
    n = round(HALF * 2 / CELL)
    for i in range(n):
        for j in range(n):
            x, z = -HALF + i * CELL, -HALF + j * CELL
            flat([(x, z), (x + CELL, z), (x + CELL, z + CELL), (x, z + CELL)], 0, m["ground"][(i + j) % 2])
    # raised hills in the empty corners
    level = {}
    for i in range(n):
        for j in range(n):
            c = Vector((-HALF + (i + 0.5) * CELL, -HALF + (j + 0.5) * CELL))
            if free(c, 2.2):
                level[i, j] = 1
    seeds = [k for k in level]
    rng.shuffle(seeds)
    keep = {}
    for (i, j) in seeds[:max(3, len(seeds) // 16)]:
        for di in range(-1, 2):
            for dj in range(-1, 2):
                if (i + di, j + dj) in level and rng.random() < 0.8:
                    keep[i + di, j + dj] = 1
    for (i, j) in list(keep):
        if all((i + a, j + b) in keep for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
            keep[i, j] = 2
    hills = []
    for (i, j), k in keep.items():
        x, z, h = -HALF + (i + 0.5) * CELL, -HALF + (j + 0.5) * CELL, k * 0.55
        bx(x, h / 2 - 0.05, z, (CELL * 0.985, CELL * 0.985, h - 0.1), m["cliff"][(i + j) % 3], 0, 0.05)
        bx(x, h - 0.09, z, (CELL * 1.03, CELL * 1.03, 0.2), m["hill"][(i + j) % 2], 0, 0.06)
        hills.append((x, z, h))
    height = lambda p: keep.get((int((p.x + HALF) // CELL), int((p.y + HALF) // CELL)), 0) * 0.55

    # path: dirt strip, cobbles, stones along both edges, arrows
    W2 = 1.35
    for k, (a, b) in enumerate(segs):
        d = (b - a).normalized()
        s = Vector((-d.y, d.x))
        ang = math.atan2(d.y, d.x)
        a2, b2 = a - d * W2, b + d * W2
        flat([tuple(a2 + s * W2), tuple(b2 + s * W2), tuple(b2 - s * W2), tuple(a2 - s * W2)], 0.03 + k * 0.004, m["dirt"])
        L = (b2 - a2).length
        rows = round(L / 0.92)
        for r in range(rows):
            w = 3 if r % 2 else 2
            for c in range(w):
                p = a2 + d * ((r + 0.5) * L / rows) + s * ((c + 0.5) / w * 2 - 1) * W2
                if k and seg_dist(p, *segs[k - 1]) < W2 - 0.15 and (p - a).dot(-d) > -W2:
                    continue
                bx(p.x, 0.07, p.y, (L / rows * 0.88, 2 * W2 / w * 0.9, 0.14), rng.choice(m["path"]), ang + rng.uniform(-0.05, 0.05), 0, 0.86)
        q = 0
        while q < L:
            ln = rng.uniform(0.6, 1.05)
            for side in (-1, 1):
                p = a2 + d * (q + ln / 2) + s * side * (W2 + 0.17)
                if all(seg_dist(p, *o) > W2 + 0.1 for i, o in enumerate(segs) if i != k) and -0.5 < (p - a2).dot(d) < L + 0.5 and abs(p.x) < HALF and abs(p.y) < HALF:
                    h = rng.uniform(0.2, 0.36)
                    bx(p.x, h / 2, p.y, (ln * 0.92, 0.42, h), rng.choice(m["edge"]), ang + rng.uniform(-0.12, 0.12), 0, 0.78)
            q += ln
        for q in range(2, int((b - a).length) - 1, 6):
            c = a + d * (q + 0.5)
            t = lambda f, w: tuple(c + d * f + s * w)
            for side in (-1, 1):
                flat([t(0.55, 0), t(0.2, 0), t(-0.45, side * 0.6), t(-0.1, side * 0.6)], 0.175, m["arrow"])
    # oases
    for c, r in pools:
        cyl((-c.x, c.y, 0.06), r, 0.1, "49BEE0", n=12)
        cyl((-c.x, c.y, 0.09), r * 0.62, 0.1, "7ADCF0", n=12)
        for i in range(22):
            a = i / 22 * tau
            bx(c.x + math.cos(a) * r, 0.16, c.y + math.sin(a) * r, (r * tau / 22 * 0.95, 0.5, rng.uniform(0.3, 0.45)), rng.choice(m["edge"]), a + pi / 2, 0.05, 0.8)

    # the raised edge of the board, and the deck players walk on
    for side in range(4):
        a = side * pi / 2
        d, o = Vector((math.cos(a), math.sin(a))), Vector((-math.sin(a), math.cos(a)))
        q = -HALF - 0.3
        while q < HALF + 0.3:
            ln = min(rng.uniform(1.6, 3.0), HALF + 0.3 - q)
            p = d * (q + ln / 2) + o * (HALF + 0.05)
            bx(p.x, -0.5, p.y, (ln * 0.97, 0.7, 1.0), rng.choice(m["cliff"]), a, 0.08)
            bx(p.x, 0.02, p.y, (ln * 1.01, 0.9, 0.2), m["lip"], a, 0.05)
            q += ln
        rows = 4
        w = (DECK - HALF - 0.2) / rows
        for r in range(rows):
            off = HALF + 0.35 + (r + 0.5) * w
            q = -off - w / 2 if side % 2 == 0 else -off + w / 2
            end = -q
            while q < end - 0.05:
                ln = min(rng.uniform(2.2, 4.0), end - q)
                ln = end - q if end - q - ln < 1 else ln
                p = d * (q + ln / 2) + o * off
                bx(p.x, -DROP - 0.2, p.y, (ln * 0.97, w * 0.96, 0.4), rng.choice(m["deck"]), a, 0, 0.96)
                q += ln
        # low wall round the outside, with posts
        q = -DECK
        while q < DECK:
            ln = min(rng.uniform(1.8, 3.2), DECK - q)
            p = d * (q + ln / 2) + o * (DECK + 0.2)
            bx(p.x, -DROP + 0.25, p.y, (ln * 0.96, 1.0, rng.uniform(1.1, 1.5)), rng.choice(m["edge"]), a, 0.1)
            q += ln
        for q in (-DECK, -DECK / 2, 0, DECK / 2):
            p = d * q + o * (DECK + 0.2)
            bx(p.x, -DROP + 0.9, p.y, (1.5, 1.5, 2.8), m["cliff"][0], a, 0.12); bx(p.x, -DROP + 2.4, p.y, (1.8, 1.8, 0.3), m["lip"], a, 0.08)
            bx(p.x, -DROP + 2.85, p.y, (0.7, 0.7, 0.6), {"MossgateMeadows": "FFD98A", "SunscarDunes": "FF9A3A", "RimefallPass": "9FE8FF"}[mid], a, 0.08, 0.7, 1)
    bx(0, -DROP - 0.55, 0, (DECK * 2, DECK * 2, 0.5), m["dirt"], 0, 0)
    # floating rock underneath
    for ring, (r, hh, cnt) in enumerate(((44, 9, 20), (33, 17, 14), (19, 27, 9), (6, 34, 4))):
        for i in range(cnt):
            a = (i + ring * 0.5) / cnt * tau
            k = 1 / max(abs(math.cos(a)), abs(math.sin(a))) if ring == 0 else 1.1
            w = r * tau / cnt * 1.35 + 4
            hgt = hh * rng.uniform(0.8, 1.15)
            cyl((-math.cos(a) * r * k, math.sin(a) * r * k, -DROP - 0.7 - hgt / 2), w * 0.36, hgt, m["rock"][(i + ring) % 2], (0, 0, rng.uniform(0, 3)), w * 0.62, 7)

    # decor
    placed, out = [], []
    border = 1.2
    for name, count, r in m["decor"]:
        count = round(count * (1.6 if r < 1.5 else 1))
        made = 0
        for _ in range(count * 60):
            if made >= count:
                break
            p = Vector((rng.uniform(-HALF + border + r, HALF - border - r), rng.uniform(-HALF + border + r, HALF - border - r)))
            if name == "Palm" and pools and made < 5:
                q, k = pools[made % len(pools)]
                a = rng.uniform(0, tau)
                p = q + Vector((math.cos(a), math.sin(a))) * (k + 0.6 + r + 0.2)
            ok = free(p, r * 0.8) and all((p - q).length > r + k + 0.2 for q, k in placed)
            if r > 1.2 and any(abs(height(p + Vector((dx, dy)))) > 0 for dx in (-r, 0, r) for dy in (-r, 0, r)):
                ok = False
            if not ok:
                continue
            placed.append((p, r)); made += 1
            turn = rng.uniform(0, 360) if r < 1.2 else rng.choice((0, 90, 180, 270)) + rng.uniform(-15, 15)
            out.append((name, p.x, height(p), p.y, turn, rng.uniform(0.85, 1.25) if r < 1.2 else 1))
    layouts[f"{mid}_{pid}"] = (hills, out)


for mid in MAPS:
    board(mid, "PathA", ("Chill", "Uneasy"))
    board(mid, "PathB", ("Intense", "Nightmare", "Extra"))

# ---------------------------------------------------------------- output
mats = {}


def material(c, neon):
    key = c + ("_N" if neon else "")
    if key not in mats:
        mat = bpy.data.materials.new(key)
        mat.use_nodes = True
        b = mat.node_tree.nodes["Principled BSDF"]
        rgb = [((int(c[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (0, 2, 4)]
        b.inputs["Base Color"].default_value = (*rgb, 1)
        b.inputs["Roughness"].default_value = 0.8
        b.inputs["Emission Color"].default_value = (*rgb, 1)
        b.inputs["Emission Strength"].default_value = 1.0 if neon else 0
        mats[key] = mat
    return mats[key]


objs = {}
for name, colors in groups.items():
    total = 0
    for (c, neon), bm in colors.items():
        me = bpy.data.meshes.new(f"{name}__{c}{'_N' if neon else ''}")
        bm.to_mesh(me); bm.free()
        me.materials.append(material(c, neon))
        o = bpy.data.objects.new(me.name, me)
        bpy.context.scene.collection.objects.link(o)
        objs.setdefault(name, []).append(o)
        k = sum(len(p.vertices) - 2 for p in me.polygons)
        total += k
        if k > 18000:
            print("BIG", me.name, k)
    print("TRIS", name, total, "meshes", len(colors))
bpy.ops.mesh.primitive_cube_add(size=0.2)
ref = bpy.context.object
ref.name = ref.data.name = "Origin__FF0000"


def export(names, path):
    bpy.ops.object.select_all(action="DESELECT")
    ref.select_set(True)
    for n in names:
        for o in objs[n]:
            o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True)
    print("EXPORT", path, os.path.getsize(path))


split = [list(UNITS), MODEL_NAMES[len(UNITS):MODEL_NAMES.index("Oak")], MODEL_NAMES[MODEL_NAMES.index("Oak"):]]
for names, file in zip(split, ("units", "towers", "decor")):
    export(names, os.path.join(OUT, f"battle_{file}.glb"))
for mid in MAPS:
    export([n for n in groups if n.startswith(mid + "_")], os.path.join(OUT, f"battle_board_{mid}.glb"))

with open(os.path.join(OUT, "BattleLayouts.lua"), "w") as f:
    f.write("-- Made by Art/battle_kit.py. Studs from the middle of the board.\nreturn {\n")
    for k, (hills, dec) in layouts.items():
        f.write(f"\t{k} = {{\n\t\tHills = {{ " + ", ".join("{ %g, %g, %.2f }" % h for h in hills) + " },\n\t\tDecor = {\n")
        for d in dec:
            f.write('\t\t\t{ "%s", %.2f, %.2f, %.2f, %.0f, %.2f },\n' % d)
        f.write("\t\t},\n\t},\n")
    f.write("}\n")
with open(os.path.join(OUT, "BattleSockets.lua"), "w") as f:
    for mid, m in MAPS.items():
        f.write(mid + "\n")
        for k, v in m["Sockets"].items():
            f.write(f"  {k} = {{ {v} }},\n")

# ---------------------------------------------------------------- pictures to check
if len(A) > 1:
    sc = bpy.context.scene
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.7, 0.95, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 0.7
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); sun.data.energy = 2.6; sun.rotation_euler = (0.7, 0.35, -0.4); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); cam.data.clip_end = 1000; sc.collection.objects.link(cam); sc.camera = cam
    sc.render.engine = "BLENDER_EEVEE"; sc.view_settings.view_transform = "Standard"; sc.eevee.taa_render_samples = 8
    ref.hide_render = True

    def shot(name, pos, to, wide=(1500, 950)):
        sc.render.resolution_x, sc.render.resolution_y = wide
        cam.location = pos
        cam.rotation_euler = (Vector(to) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = os.path.join(OUT, name)
        bpy.ops.render.render(write_still=True)

    boards = [n for n in groups if n not in MODEL_NAMES]
    for n in boards:
        for o in objs[n]:
            o.hide_render = True
    shown = [n for n in MODEL_NAMES if "-" not in n]
    for i, n in enumerate(shown):
        big = n in ("WardenKeep", "TombOfRedSun", "RimeBastion")
        p = ((i % 10) * 4.2, -(i // 10) * 6.5, 0)
        if big:
            p = (46 + ("WardenKeep", "TombOfRedSun", "RimeBastion").index(n) * 10, -8, 0)
        for o in objs[n] + objs.get(n + "-Head", []):
            o.location = p
    shot("models_1.png", (19, -48, 32), (19, -11, 0))
    shot("models_2.png", (56, -34, 14), (56, -8, 4))
    for i, n in enumerate(boards):
        for o in objs[n]:
            o.hide_render = False
        inst = []
        for d in layouts[n][1]:
            for o in objs[d[0]]:
                c = o.copy(); c.location = (-d[1], d[3], d[2]); c.rotation_euler = (0, 0, math.radians(d[4])); c.scale = (d[5],) * 3
                sc.collection.objects.link(c); inst.append(c)
        for nm in MODEL_NAMES:
            for o in objs[nm]:
                o.hide_render = True
        for c in inst:
            c.hide_render = False
        shot(f"board_{i + 1}.png", (45, -75, 62), (0, -2, -3), (1100, 800))
        for c in inst:
            bpy.data.objects.remove(c)
        for o in objs[n]:
            o.hide_render = True
