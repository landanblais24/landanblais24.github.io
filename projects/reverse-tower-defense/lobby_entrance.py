# Castle entrance (concept: Map1.png): the stone staircase with crystal pillars, the purple portal
# inside the big gate, the round portal step, and the court lanterns.
# Run:  blender -b --factory-startup --python lobby_entrance.py -- <out.glb> <preview.png>
# 1 unit = 1 stud, front = -Y. Meshes are <Group>_<Role>, <Group>_Ref marks each group's origin.
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit_common import *

# must match LobbyBuilder: stair width, run, rise, and the (y, z) points of the two flights
W, RUN, RISE = 18.0, 22.5, 12.0
STEP, LOW, LAND = 0.8, 8.1, 12.3                                    # riser height, landing from LOW to LAND
SX0, SX1 = W / 2, W / 2 + 2.6                                       # side walls
GATE_W, GATE_SPRING = 12.0, 13.0
TONES = ("Stone", "StoneLight", "StoneLight", "Stone", "StoneDark")


def base(y):
    """Height of the stairs at y (smooth line over the step edges)."""
    if y <= 0: return STEP
    if y < LOW: return STEP + (5.6 - STEP) * y / LOW
    if y < LAND: return 5.6
    return min(RISE, 5.6 + STEP + (RISE - 5.6 - STEP) * (y - LAND) / (21.75 - LAND))


def pillar(g, x, y, h, k=3.6):
    """Square pillar of stone courses with a plinth and a cap. Returns the height of its top."""
    g.box("Mortar", T(x, y, h / 2), (k - 0.5, k - 0.5, h), 0)
    n = round(h / 1.25)
    for i in range(n):
        z, hh = (i + 0.5) * h / n, h / n - 0.1
        for s in (-1, 1):
            a = g.rng.uniform(-0.06, 0.1)
            size, off = ((k / 2 - 0.05, k + a, hh), (s * k / 4, 0)) if i % 2 else ((k + a, k / 2 - 0.05, hh), (0, s * k / 4))
            g.box(g.tone(), T(x + off[0], y + off[1], z), size, 0.13)
    g.box("StoneDark", T(x, y, 0.55), (k + 0.9, k + 0.9, 1.1), 0.18)
    g.box("StoneDark", T(x, y, h + 0.25), (k + 0.5, k + 0.5, 0.5), 0.1)
    g.box("StoneLight", T(x, y, h + 0.8), (k + 1.1, k + 1.1, 0.65), 0.16)
    return h + 1.12


def crystals(g, x, y, z, k=1.0, spin=0.0):
    """Purple crystal cluster in a gold setting."""
    g.cone("Gold", T(x, y, z + 0.2), 1.35 * k, 1.1 * k, 0.4, 8)
    for i in range(4):
        a = (i + 0.5) / 4 * math.tau
        p = lambda r, h: Vector((x + math.cos(a) * r * k, y + math.sin(a) * r * k, z + h * k))
        g.tube("Gold", [p(1.1, 0.2), p(1.35, 0.8), p(1.0, 1.5)], 0.14 * k)
    g.crystal("Shard", (x, y, z + 0.2), 0.95 * k, 4.2 * k, 0.05, spin)
    for i in range(3):
        a = i / 3 * math.tau + spin
        g.crystal(("Gem", "Shard", "Shard")[i], (x + math.cos(a) * 0.6 * k, y + math.sin(a) * 0.6 * k, z + 0.2), 0.48 * k, (2.5 - 0.35 * i) * k, 0.38, a - math.pi / 2 + math.pi)


def lamp(g, x, y, z, k=1.0):
    """Lantern head with a small tiled roof."""
    g.box("StoneDark", T(x, y, z + 0.15 * k), (2.6 * k, 2.6 * k, 0.3 * k), 0.06)
    g.box("Glow", T(x, y, z + 1.35 * k), (1.6 * k, 1.6 * k, 2.1 * k), 0.12)
    for a in (-1, 1):
        for b in (-1, 1):
            g.box("Iron", T(x + a * k, y + b * k, z + 1.35 * k), (0.3 * k, 0.3 * k, 2.2 * k), 0)
    for f in range(4):
        rot = T(x, y, z + 1.35 * k) @ R(f * math.pi / 2, "Z")
        g.box("Iron", rot @ T(0, -1.0 * k, 0), (0.14 * k, 0.14 * k, 2.1 * k), 0)
        g.box("Iron", rot @ T(0, -1.0 * k, 0), (2.0 * k, 0.14 * k, 0.14 * k), 0)
    g.box("StoneDark", T(x, y, z + 2.55 * k), (2.9 * k, 2.9 * k, 0.3 * k), 0.06)
    c = [Vector((x + a * 1.75 * k, y + b * 1.75 * k, z + 2.7 * k)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    top = Vector((x, y, z + 4.7 * k))
    for i in range(4):
        g.tiles(c[i], c[(i + 1) % 4], top, top, Vector((x, y, z + 2.7 * k)), 0.9 * k, 1.2 * k)
    g.lump("Gold", (x, y, z + 4.85 * k), (0.32 * k,) * 3, 0)


# ------------------------------------------------------------------ staircase
def staircase():
    g = Group("Stairs", 12)
    fronts = [i * 1.35 for i in range(6)] + [LOW] + [LAND + i * 1.35 for i in range(7)] + [21.75]
    for i, y0 in enumerate(fronts):
        top, y1 = STEP * (i + 1), fronts[i + 1] if i + 1 < len(fronts) else 24.0
        g.box("Mortar", T(0, (y0 + 0.12 + y1) / 2 + 0.1, (top - 0.1) / 2), (W, y1 - y0 + 0.1, top - 0.1), 0)
        cuts, x = [-W / 2], -W / 2
        while W / 2 - x > 5.6:                                      # long slabs with uneven joints
            x += g.rng.uniform(2.9, 4.7)
            cuts.append(x)
        cuts.append(W / 2)
        deep = y1 - y0
        rows = 2 if deep > 3 else 1
        for r in range(rows):
            a, b = y0 - 0.14 + r * deep / rows, y0 + (r + 1) * deep / rows + (0.1 if rows == 1 else 0)
            shift = 1.4 * r
            cs = [cuts[0]] + [c + shift for c in cuts[1:-1] if c + shift < W / 2 - 1] + [cuts[-1]]
            for u, v in zip(cs[:-1], cs[1:]):
                dz = g.rng.uniform(-0.035, 0.035)
                g.box(g.rng.choice(TONES), T((u + v) / 2, (a + b) / 2, top - STEP / 2 + dz + 0.03), (v - u - 0.09, b - a - 0.04, STEP - 0.06), 0.09)
    # a crystal star set into the landing
    c = Vector((0, (LOW + LAND) / 2, 5.67))
    for k, (role, r1, r2) in enumerate((("Gold", 1.75, 0.62), ("ShardMid", 1.4, 0.45))):
        pts = [c + Vector((math.sin(i / 8 * math.tau), math.cos(i / 8 * math.tau), 0)) * (r1 if i % 2 == 0 else r2) + UP * 0.05 * (k + 1) for i in range(8)]
        for i in range(8):
            g.face(role, [c + UP * (0.06 * (k + 1) + 0.04), pts[i], pts[(i + 1) % 8]], c - UP * 3)
    # side walls
    for s in (-1, 1):
        rise = 2.3
        prof = [(-0.4, 0), (-0.4, base(0) + rise)] + [(y, base(y) + rise) for y in (0.01, LOW, LAND, 21.75, 22.5)] + [(22.5, 0)]
        A, B = [Vector((s * (SX0 + 0.2), y, z)) for y, z in prof], [Vector((s * (SX1 - 0.2), y, z)) for y, z in prof]
        mid = Vector((s * (SX0 + SX1) / 2, 14, 4))
        g.face("Mortar", A, Vector((s * 30, 14, 4)))
        g.face("Mortar", B, Vector((0, 14, 4)))
        for i in range(len(prof) - 1):
            g.face("Mortar", [A[i], A[i + 1], B[i + 1], B[i]], mid)
        for x, side, inner in ((s * (SX1 - 0.2), s, False), (s * (SX0 + 0.2), -s, True)):
            f = plane(x, 0, RIGHT if side > 0 else LEFT)
            top = lambda u, side=side: base(u * side) + rise + 0.25
            u0, u1 = (0, RUN) if side > 0 else (-RUN, 0)
            if inner:                                               # only the part above the steps shows
                n = 11
                for i in range(n):
                    a, b = i * RUN / n, (i + 1) * RUN / n
                    lo = lambda y: base(y) - 0.7
                    hi = lambda y: base(y) + rise
                    m = 0.5 * (i % 2) - 0.25
                    for t0, t1 in ((0, 0.52), (0.52, 1)):
                        L = lambda y, t: lo(y) + (hi(y) - lo(y)) * t
                        q = [(side * (a + 0.05), L(a, t0) + 0.05), (side * (b - 0.05), L(b, t0) + 0.05), (side * (b - 0.05), L(b, t1) - 0.05), (side * (a + 0.05), L(a, t1) - 0.05)]
                        g.prism(g.tone(), f, q, 0, 0.26 + g.rng.choice((0, 0.06)), 0.1)
            else:
                g.masonry(f, u0, u1, 14.4, 2.7, 1.45, top=top)
                g.prism("StoneDark", f, [(u0, 0), (u1, 0), (u1, 1.2), (u0, 1.2)], 0, 0.6, 0.15)
        for (ya, yb) in ((0.0, LOW), (LOW, LAND), (LAND, 21.75)):   # coping stones along the top
            za, zb = base(ya + 0.001) + rise, base(yb - 0.001) + rise
            ln = math.hypot(yb - ya, zb - za)
            n = max(2, round(ln / 2.3))
            ang = math.atan2(zb - za, yb - ya)
            for i in range(n):
                t = (i + 0.5) / n
                g.box(("StoneLight", "Stone")[i % 2], T(s * (SX0 + SX1) / 2, ya + (yb - ya) * t, za + (zb - za) * t + 0.32) @ R(ang, "X"), (3.4, ln / n - 0.08, 0.8), 0.16)
        px = s * (SX0 + SX1) / 2
        z = pillar(g, px, -0.6, 6.4)
        crystals(g, px, -0.6, z, 1.0, s * 0.6)
        banner(g, plane(px, -0.6 - 1.85, FRONT), 0, 5.7, 2.3, 2.7)
        z = pillar(g, px, (LOW + LAND) / 2, 10.0, 3.2)
        lamp(g, px, (LOW + LAND) / 2, z)
        z = pillar(g, px, 23.2, 17.0)
        crystals(g, px, 23.2, z, 1.2, s * 1.1)
        out = plane(s * (SX1 - 0.2), 0, RIGHT if s > 0 else LEFT)
        ivy(g, out, s * 16.5, 0.4, 9.5, 1.3)
        ivy(g, out, s * 5.2, 0.2, 4.2, 1.1)
        for y, r in ((-3.0, 0.9), (2.4, 0.8), (13.6, 1.1), (19.6, 1.0)):    # moss at the foot of the walls
            g.lump("Moss", (s * (SX1 + 0.6 + 0.3 * r), y, 0.1), (r, r * 1.3, r * 0.55), 0.2)
        for y in (3.6, 15.0):
            g.lump("Moss", (s * (SX1 - 0.4), y, base(y) + rise + 0.66), (0.75, 1.1, 0.25), 0.2)
    g.finish()


# ------------------------------------------------------------------ portal (origin: gate opening, floor level)
def portal_back():
    g = Group("PortalBack", 3)
    f = plane(0, 0, FRONT)
    cv = 9.4
    for i, (role, k) in enumerate((("PortalDeep", 1.0), ("PortalMid", 0.86), ("PortalBright", 0.66), ("PortalCore", 0.42))):
        if i == 0:
            poly = arch_poly(0, 0, GATE_W, GATE_SPRING, 14)
        else:                                                       # uneven glowing ovals
            poly = [(math.cos(j / 26 * math.tau) * 6.5 * k * (1 + 0.04 * math.sin(j * 2.4)), cv + math.sin(j / 26 * math.tau) * 10.2 * k * (1 + 0.04 * math.cos(j * 1.7))) for j in range(26)]
        g.prism(role, f, poly, -0.3 if i == 0 else 0.05 * i, 0.05 * (i + 1), 0)
    g.finish()
    g = Group("PortalRim", 4)                                       # thin line of light round the opening
    r, t = GATE_W / 2, 0.38
    out = [(-r, 0), (-r, GATE_SPRING)] + [(-math.cos(math.pi * i / 16) * r, GATE_SPRING + math.sin(math.pi * i / 16) * r) for i in range(1, 16)] + [(r, GATE_SPRING), (r, 0)]
    inn = [(-r + t, 0), (-r + t, GATE_SPRING)] + [(-math.cos(math.pi * i / 16) * (r - t), GATE_SPRING + math.sin(math.pi * i / 16) * (r - t)) for i in range(1, 16)] + [(r - t, GATE_SPRING), (r - t, 0)]
    for i in range(len(out) - 1):
        g.prism("Rim", f, [out[i], out[i + 1], inn[i + 1], inn[i]], 0.0, 0.5, 0)
    g.finish()


def vortex(name, role, arms, R1, turn, wide, r0):
    """Flat spiral that spins round its own centre."""
    g = Group(name, 5)
    f = plane(0, 0, FRONT)
    n = 18
    for k in range(arms):
        pts = []
        for i in range(n + 1):
            t = i / n
            a, r = k / arms * math.tau + turn * t ** 0.8, r0 + (R1 - r0) * t
            pts.append((a, r, wide * math.sin(math.pi * min(1, 0.12 + t * 0.88)) ** 0.8 * (0.35 + 0.65 * t) + 0.015))
        for p, q in zip(pts[:-1], pts[1:]):
            at = lambda a, r: f(math.cos(a) * r, math.sin(a) * r, 0)
            g.face(role, [at(p[0], p[1] - p[2]), at(p[0], p[1] + p[2]), at(q[0], q[1] + q[2]), at(q[0], q[1] - q[2])], f(0, 0, -5))
    g.finish()


def shard():
    g = Group("PortalShard", 6)
    n, r, h = 6, 0.5, 1.6
    ring = [Vector((math.cos(i / n * math.tau) * r, math.sin(i / n * math.tau) * r, 0.2)) for i in range(n)]
    for i in range(n):
        a, b = ring[i], ring[(i + 1) % n]
        g.face(("ShardLight", "ShardMid", "ShardDark")[i % 3], [a, b, Vector((0, 0, h))], Vector())
        g.face(("ShardMid", "ShardDark", "ShardLight")[i % 3], [a, b, Vector((0, 0, -h * 0.8))], Vector())
    g.finish()


# ------------------------------------------------------------------ round step in front of the portal (origin: its centre)
def ring(g, role, r0, r1, z0, z1, n, spin=0.0, gap=0.0, jitter=0.0, bevel=0.1):
    cuts = [(i + g.rng.uniform(-jitter, jitter)) / n * math.tau + spin for i in range(n)]
    f = lambda u, v, d: Vector((u, v, d))
    for i in range(n):
        a, b = cuts[i], cuts[(i + 1) % n] + (math.tau if i == n - 1 else 0)
        poly = []
        for r, seq in ((r0, (0, 0.33, 0.67, 1)), (r1, (1, 0.67, 0.33, 0))):
            e = gap / max(r, 0.5)
            poly += [(math.cos(a + e + (b - a - 2 * e) * s) * r, math.sin(a + e + (b - a - 2 * e) * s) * r) for s in seq]
        g.prism(role[i % len(role)] if isinstance(role, tuple) else role, f, poly, z0, z1 + (g.rng.uniform(-0.02, 0.03) if bevel else 0), bevel)


def dais():
    g = Group("PortalDais", 8)
    ring(g, ("StoneDark", "Stone", "StoneDark", "StoneLight"), 8.5, 10.3, 0, 0.6, 20, 0, 0.05, 0.12)
    ring(g, ("StoneLight", "Stone"), 7.0, 8.55, 0, 1.12, 16, 0.1, 0.05)
    ring(g, "Gold", 6.72, 7.02, 0.6, 1.16, 16, 0, 0, 0, 0)
    ring(g, ("Slate", "Slate"), 0.0, 6.75, 0.5, 1.0, 8, 0, 0, 0, 0)
    ring(g, "Rune", 6.1, 6.32, 0.9, 1.05, 24, 0, 0, 0, 0)
    ring(g, "Rune", 3.55, 3.75, 0.9, 1.05, 18, 0, 0, 0, 0)
    f = lambda u, v, d: Vector((u, v, d))
    star = [(math.sin(i / 16 * math.tau) * q, math.cos(i / 16 * math.tau) * q) for i, q in enumerate((3.2, 0.95, 1.9, 0.95) * 4)]
    for i in range(16):
        g.face("Rune", [f(0, 0, 1.06), f(*star[i], 1.04), f(*star[(i + 1) % 16], 1.04)], f(0, 0, -3))
    marks = (((-0.35, -0.7), (0.35, 0.7)), ((0, -0.8), (0, 0.8)), ((-0.35, 0.7), (0.35, -0.7)), ((-0.45, 0), (0.45, 0)))
    for i in range(8):                                              # simple runes between the two rings
        a = (i + 0.5) / 8 * math.tau
        fr = lambda u, v: (math.cos(a) * (4.92 + v) - math.sin(a) * u, math.sin(a) * (4.92 + v) + math.cos(a) * u)
        for p, q in (marks[i % 4], marks[(i * 3 + 1) % 4]):
            d = Vector((q[0] - p[0], q[1] - p[1])).normalized() * 0.1
            quad = [fr(p[0] - d.y, p[1] + d.x), fr(p[0] + d.y, p[1] - d.x), fr(q[0] + d.y, q[1] - d.x), fr(q[0] - d.y, q[1] + d.x)]
            g.face("Rune", [f(*c, 1.04) for c in quad], f(0, 0, -3))
    for a in (0.12, math.pi - 0.12, -0.95, math.pi + 0.95):         # crystal posts, open towards the stairs
        x, y = math.cos(a) * 9.4, math.sin(a) * 9.4
        g.box("StoneDark", T(x, y, 0.8) @ R(a, "Z"), (2.0, 2.0, 1.6), 0.15)
        g.box("StoneLight", T(x, y, 1.75) @ R(a, "Z"), (2.3, 2.3, 0.4), 0.1)
        crystals(g, x, y, 1.95, 0.66, a)
    g.finish()


def court_lantern():
    g = Group("CourtLantern", 9)
    z = pillar(g, 0, 0, 5.2, 2.4)
    lamp(g, 0, 0, z, 0.95)
    g.finish()


staircase()
portal_back()
vortex("VortexBack", "VortexB", 5, 5.5, 2.6, 0.75, 0.5)
vortex("VortexFront", "VortexA", 3, 4.9, 3.6, 0.36, 0.3)
shard()
dais()
court_lantern()
export(argv[0])

# ------------------------------------------------------------------ preview: roughly as it stands in the lobby
sc = bpy.context.scene
places = {"PortalBack": (0, 53.4, 12), "PortalRim": (0, 53.4, 12), "VortexBack": (0, 53.0, 21.4), "VortexFront": (0, 52.8, 21.4),
          "PortalDais": (0, 44, 12), "PortalShard": (3, 51, 18), "CourtLantern": (22, 36, 12)}
for o in list(sc.objects):
    if o.name.endswith("_Ref"):
        o.hide_render = True
    p = places.get(o.name.split("_")[0])
    if p:
        o.location = p
bpy.ops.mesh.primitive_cylinder_add(radius=37, depth=12, vertices=64, location=(0, 60, 6))
bpy.context.object.data.materials.append(MATS["Mortar"])
bpy.ops.mesh.primitive_plane_add(size=160)
bpy.context.object.data.materials.append(MATS["Moss"])
preview(argv[1], (((0, -26, 11), (0, 20, 12)), ((-27, -16, 17), (0, 12, 6)), ((5, 24, 19), (0, 50, 20)), ((0, 33, 34), (0, 45, 13))))
