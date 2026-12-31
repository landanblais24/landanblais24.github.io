# Merchant stall and leaderboard for the lobby's shop islands (concept: Map1.png).
# Run:  blender -b --factory-startup --python lobby_shops.py -- <out.glb> <preview.png>
# 1 unit = 1 stud. Origin = middle of the island at ground level; front = -Y (towards the bridge).
# Meshes are <Group>_<Role>; <Group>_Ref marks the origin. LobbyBuilder paints by role (KIT_COLORS)
# and adds the invisible colliders: keep SHOP_SOLIDS there in step with this file.
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit_common import *


def rect(a, b, c, d):
    return [(a, c), (b, c), (b, d), (a, d)]


# ------------------------------------------------------------------ props
def beam(g, role, a, b, w, h, bevel=0.09):
    """Squared timber between two points."""
    a, b = Vector(a), Vector(b)
    d = b - a
    g.box(role, T(*((a + b) / 2)) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4(), (w, h, d.length), bevel)


def grain(g, f, u0, u1, v0, v1, d, count, upright=False):
    """Dark grain slivers lying on a surface."""
    for _ in range(count):
        a, b = (v0, v1) if upright else (u0, u1)
        c, e = (u0, u1) if upright else (v0, v1)
        ln = g.rng.uniform(0.2, 0.5) * (b - a)
        x, y, w = g.rng.uniform(a + 0.1, b - ln - 0.1), g.rng.uniform(c + 0.12, max(c + 0.13, e - 0.12)), g.rng.uniform(0.03, 0.055)
        p = [(x, y), (x + ln * 0.3, y - w), (x + ln * 0.75, y - w), (x + ln, y), (x + ln * 0.7, y + w), (x + ln * 0.25, y + w)]
        g.face("Grain", [f(q[1], q[0], d) if upright else f(q[0], q[1], d) for q in p], f((u0 + u1) / 2, (v0 + v1) / 2, d - 5))


def planks(g, f, u0, u1, v0, v1, d0, d1, size, upright=False, roles=("Wood", "Wood", "WoodLight", "WoodDark")):
    lo, hi = (u0, u1) if upright else (v0, v1)
    n = max(1, round((hi - lo) / size))
    for i in range(n):
        a, b = lo + (hi - lo) * i / n + 0.04, lo + (hi - lo) * (i + 1) / n - 0.04
        r = rect(a, b, v0, v1) if upright else rect(u0, u1, a, b)
        out = d1 + g.rng.uniform(-0.04, 0.05)
        g.prism(g.rng.choice(roles), f, r, d0, out, 0.07)
        grain(g, f, r[0][0], r[1][0], r[0][1], r[2][1], out + 0.015, 2, upright)


def crate(g, x, y, z, s, rz=0.0):
    m = T(x, y, z + s / 2) @ R(rz, "Z")
    g.box("Wood", m, (s * 0.92, s * 0.92, s * 0.94), 0.04)
    e, k = s * 0.14, s / 2 - s * 0.07
    for a in (-1, 1):
        for b in (-1, 1):
            g.box("WoodLight", m @ T(a * k, b * k, 0), (e, e, s), 0.04)
            g.box("WoodLight", m @ T(0, a * k, b * k), (s * 0.8, e, e), 0.04)
            g.box("WoodLight", m @ T(a * k, 0, b * k), (e, s * 0.8, e), 0.04)
    for i in range(4):
        g.box("WoodDark", m @ R(i * math.pi / 2, "Z") @ T(0, -s * 0.46, 0) @ R(math.radians(45), "Y"), (e * 0.8, e * 0.4, s * 0.98), 0.02)


def barrel(g, x, y, z, r, h):
    n = 10
    prof = ((0, 0.84), (0.28, 0.99), (0.5, 1.04), (0.72, 0.99), (1, 0.84))
    c = Vector((x, y, z + h / 2))
    for i in range(n):
        role = ("Wood", "WoodLight", "Wood", "WoodDark")[(i * 3) % 4]
        a0, a1 = i / n * math.tau + 0.02, (i + 1) / n * math.tau - 0.02
        P = lambda a, q: Vector((x + math.cos(a) * r * q[1], y + math.sin(a) * r * q[1], z + q[0] * h))
        for p, q in zip(prof[:-1], prof[1:]):
            g.face(role, [P(a0, p), P(a1, p), P(a1, q), P(a0, q)], c)
    for t, k in ((0.14, 0.97), (0.86, 0.97)):
        g.cone("Iron", T(x, y, z + t * h), r * k, r * k, h * 0.08, n)
    g.cone("WoodDark", T(x, y, z + h * 0.95), r * 0.83, r * 0.83, h * 0.06, n)


def sack(g, x, y, z, s, fill=None):
    g.lump("Parchment", (x, y, z + s * 0.62), (s * 0.82, s * 0.76, s * 0.7), 0.08)
    if fill:
        g.cone("Parchment", T(x, y, z + s * 1.18), s * 0.5, s * 0.66, s * 0.35, 9)
        for i in range(5):
            a = i / 5 * math.tau
            g.lump(fill, (x + math.cos(a) * s * 0.3, y + math.sin(a) * s * 0.3, z + s * 1.38), (s * 0.24,) * 3, 0.05)
    else:
        g.cone("Parchment", T(x, y, z + s * 1.38), s * 0.2, s * 0.42, s * 0.42, 8)
        g.cone("Rope", T(x, y, z + s * 1.2), s * 0.27, s * 0.27, s * 0.13, 8)


def bottle(g, role, x, y, z, s, tall=False):
    g.cone(role, T(x, y, z + s * 0.45), s * 0.46, s * (0.4 if tall else 0.26), s * 0.9, 8)
    g.cone(role, T(x, y, z + s * 1.05), s * 0.17, s * 0.15, s * 0.35, 6)
    g.cone("WoodLight", T(x, y, z + s * 1.32), s * 0.17, s * 0.2, s * 0.24, 6)
    g.cone("Cream", T(x, y, z + s * 0.45), s * 0.45, s * 0.42, s * 0.2, 8)


def coins(g, x, y, z, n, r=0.42):
    for i in range(n):
        g.cone("Gold", T(x + g.rng.uniform(-0.05, 0.05), y + g.rng.uniform(-0.05, 0.05), z + 0.09 + i * 0.19), r, r * 0.94, 0.16, 9)


def chest(g, x, y, z, s, rz):
    """Open treasure chest heaped with gold; front = -Y before turning."""
    m = T(x, y, z) @ R(rz, "Z") @ Matrix.Scale(s, 4)
    g.box("Wood", m @ T(0, 0, 0.8), (3.2, 2.1, 1.6), 0.08)
    for sx in (-1.35, 0, 1.35):
        g.box("Gold", m @ T(sx, 0, 0.8), (0.34, 2.24, 1.68), 0.04)
    g.box("Gold", m @ T(0, -1.12, 1.2), (0.62, 0.2, 0.7), 0.05)
    lid = m @ T(0, 1.0, 1.6) @ R(math.radians(-68), "X")
    for i, (w, zz) in enumerate(((2.1, 0.2), (1.6, 0.55), (0.9, 0.8))):
        g.box("Wood" if i % 2 == 0 else "WoodLight", lid @ T(0, -1.05, zz), (3.2, w, 0.42), 0.07)
    for sx in (-1.35, 1.35):
        g.box("Gold", lid @ T(sx, -1.05, 0.5), (0.34, 1.9, 1.05), 0.05)
    for i in range(9):
        p = m @ Vector((g.rng.uniform(-1.2, 1.2), g.rng.uniform(-0.6, 0.6), 1.62 + g.rng.uniform(0, 0.25)))
        g.lump("Gold", p, (0.42 * s, 0.42 * s, 0.24 * s), 0.1)
    p = m @ Vector((0.5, -0.2, 1.75))
    g.crystal("Shard", p, 0.26 * s, 0.9 * s, 0.4, 1)
    p = m @ Vector((-0.6, 0.1, 1.75))
    g.crystal("Gem", p, 0.26 * s, 0.9 * s, -0.3, 2)


def lamp_box(g, x, y, z, s=1.0):
    """Lantern standing on or hanging at z (its underside)."""
    g.box("Iron", T(x, y, z + 0.12 * s), (1.5 * s, 1.5 * s, 0.24 * s), 0.04)
    g.box("Glow", T(x, y, z + 1.0 * s), (1.0 * s, 1.0 * s, 1.55 * s), 0.12)
    for a in (-1, 1):
        for b in (-1, 1):
            g.box("Iron", T(x + a * 0.6 * s, y + b * 0.6 * s, z + 1.0 * s), (0.16 * s, 0.16 * s, 1.7 * s), 0)
    g.box("Iron", T(x, y, z + 1.86 * s), (1.6 * s, 1.6 * s, 0.16 * s), 0.03)
    g.cone("WoodDark", T(x, y, z + 2.25 * s) @ R(math.pi / 4, "Z"), 1.3 * s, 0.2 * s, 0.66 * s, 4)


def stone_lamp(g, x, y):
    for i, (w, h) in enumerate(((2.9, 0.9), (2.1, 1.35), (2.0, 1.3), (1.9, 1.3))):
        z = (0, 0.85, 2.15, 3.4)[i]
        g.box(("StoneDark", "Stone", "StoneLight", "Stone")[i], T(x, y, z + h / 2) @ R(g.rng.uniform(-0.05, 0.05), "Z"), (w, w, h), 0.14)
    g.box("StoneDark", T(x, y, 4.95), (2.6, 2.6, 0.55), 0.12)
    lamp_box(g, x, y, 5.2, 1.12)
    for a in (0.6, 2.9):
        g.lump("Moss", (x + math.cos(a) * 1.4, y + math.sin(a) * 1.4, 0.35), (0.7, 0.6, 0.35))


def letters(g, role, text, size, mat, extrude=0.2, offset=0.05):
    cu = bpy.data.curves.new("txt", "FONT")
    cu.body, cu.align_x, cu.align_y = text, "CENTER", "CENTER"
    cu.size, cu.extrude, cu.offset, cu.resolution_u, cu.space_character = size, extrude, offset, 2, 1.08
    o = bpy.data.objects.new("txt", cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    t = bmesh.new()
    t.from_mesh(bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())))
    bmesh.ops.remove_doubles(t, verts=t.verts, dist=0.0005)          # joined, so every face turns outwards
    g.add(role, t, mat @ R(math.pi / 2, "X"))
    bpy.data.objects.remove(o)


def lathe(g, roles, x, y, z, prof, n=12):
    """Turned shape from (height, radius) points; facets alternate the given roles."""
    for (h0, r0), (h1, r1) in zip(prof[:-1], prof[1:]):
        for i in range(n):
            a0, a1 = i / n * math.tau, (i + 1) / n * math.tau
            P = lambda a, h, r: Vector((x + math.cos(a) * r, y + math.sin(a) * r, z + h))
            q = [P(a0, h0, r0), P(a1, h0, r0), P(a1, h1, r1), P(a0, h1, r1)]
            if r1 < 0.02:
                q = q[:3]
            elif r0 < 0.02:
                q = q[1:]
            away = Vector((x, y, z + (h0 + h1) / 2 - (0 if abs(r1 - r0) < 1e-3 else (r0 - r1) * 2)))
            g.face(roles[i % len(roles)], q, away)


# ------------------------------------------------------------------ merchant stall
def merchant():
    g = Group("Merchant", 51)
    # stone footing with a plank floor
    for i in range(7):
        x = -9 + i * 3
        g.box(g.tone(), T(x, 0.4, 0.45), (2.88, 1.5, 0.9), 0.14)
        g.box(g.tone(), T(x, 13.6, 0.45), (2.88, 1.5, 0.9), 0.14)
    for i in range(4):
        for s in (-1, 1):
            g.box(g.tone(), T(s * 9.75, 2.6 + i * 2.95, 0.45), (1.5, 2.85, 0.9), 0.14)
    planks(g, lambda u, v, d: Vector((u, v, d)), -9.2, 9.2, 1.0, 13.0, 0.5, 1.05, 1.5)
    # frame
    for s in (-1, 1):
        x = s * 9.2
        for y, h in ((1.0, 11.2), (12.8, 12.6)):
            g.box("StoneDark", T(x, y, 1.2), (1.9, 1.9, 1.4), 0.16)
            g.box("Wood", T(x, y, h / 2 + 0.6), (1.1, 1.1, h - 1.2), 0.12)
            for ang in (FRONT, BACK, LEFT, RIGHT):
                f = plane(x + math.cos(ang) * 0.55, y + math.sin(ang) * 0.55, ang)
                grain(g, f, -0.4, 0.4, 2, h - 1, 0.012, 3, True)
            g.box("Iron", T(x, y, h - 2.2), (1.24, 1.24, 0.3), 0.04)
        beam(g, "WoodDark", (x, -0.6, 11.0), (x, 14.4, 12.7), 0.9, 1.0)
        beam(g, "Wood", (x, 6.9, 11.8), (x, 6.9, 17.2), 0.9, 0.9)
        beam(g, "Wood", (x - s * 0.3, 1.0, 8.6), (x - s * 2.6, 1.0, 10.9), 0.55, 0.55)
        beam(g, "Wood", (x, 1.5, 8.6), (x, 3.9, 11.3), 0.55, 0.55)
        # half-height plank side with a stone-coloured cap
        f = plane(s * 9.2, 6.9, RIGHT if s > 0 else LEFT)
        planks(g, f, -5.4, 5.4, 1.0, 5.4, -0.25, 0.25, 1.1)
        planks(g, plane(s * 9.2, 6.9, LEFT if s > 0 else RIGHT), -5.4, 5.4, 1.0, 5.4, 0.0, 0.25, 1.1)
        g.box("WoodLight", T(s * 9.2, 6.9, 5.6), (1.0, 11.4, 0.42), 0.08)
    beam(g, "WoodDark", (-10.6, 1.0, 11.4), (10.6, 1.0, 11.4), 1.0, 1.1)
    beam(g, "WoodDark", (-10.2, 12.8, 12.9), (10.2, 12.8, 12.9), 0.9, 1.0)
    beam(g, "WoodDark", (-12.0, 6.9, 17.6), (12.0, 6.9, 17.6), 1.1, 1.2)
    for s in (-1, 1):
        g.lump("Gold", (s * 12.2, 6.9, 17.6), (0.7, 0.75, 0.75), 0)
    # back wall
    g.box("WoodDark", T(0, 13.0, 6.8), (17.6, 0.3, 11.5), 0)
    for s in (-1, 1):
        g.box("WoodDark", T(s * 9.2, 6.9, 3.2), (0.2, 10.8, 4.3), 0)
    planks(g, plane(0, 13.0, FRONT), -8.8, 8.8, 1.0, 12.6, 0, 0.4, 1.45, True)
    planks(g, plane(0, 13.0, BACK), -8.8, 8.8, 1.0, 12.6, 0, 0.3, 1.45, True)
    # shelves full of goods
    goods = ("GemMid", "Pink", "Green", "ShardMid", "Gold", "Red")
    for row, z in enumerate((5.6, 8.9)):
        g.box("WoodLight", T(0, 11.7, z), (15.6, 1.9, 0.34), 0.07)
        for x in (-6.8, 0, 6.8):
            beam(g, "WoodDark", (x, 12.5, z - 1.3), (x, 11.0, z - 0.2), 0.34, 0.34, 0.04)
        x, i = -7.0, row * 2
        while x < 7.2:
            k = (i * 5 + row) % 7
            if k == 3:
                crate(g, x + 0.3, 11.7, z + 0.17, 1.35, g.rng.uniform(-0.2, 0.2))
                x += 1.9
            elif k == 5:
                g.crystal(("Gem", "Shard")[i % 2], (x, 11.7, z + 0.15), 0.46, 1.9, 0.08)
                g.crystal(("Gem", "Shard")[i % 2], (x + 0.55, 11.5, z + 0.15), 0.28, 1.1, 0.35, 2)
                x += 1.7
            else:
                bottle(g, goods[i % 6], x, 11.7 + g.rng.uniform(-0.2, 0.2), z + 0.17, g.rng.uniform(1.0, 1.35), i % 2 == 0)
                x += g.rng.uniform(1.25, 1.55)
            i += 1
    # counter
    f = plane(0, 0.9, FRONT)
    g.box("WoodDark", T(0, 1.9, 2.6), (16.4, 1.9, 3.2), 0.05)
    planks(g, f, -8.2, 8.2, 1.0, 4.2, 0, 0.3, 1.5, True)
    for x in (-8.0, -2.7, 2.7, 8.0):
        g.prism("WoodDark", f, rect(x - 0.32, x + 0.32, 1.0, 4.2), 0, 0.62, 0.08)
    planks(g, lambda u, v, d: Vector((u, v, d)), -8.7, 8.7, -0.3, 3.2, 4.2, 4.7, 1.2, roles=("WoodLight", "WoodLight", "Wood"))
    cloth = [(-2.3, 4.74)] + [(2.3, 4.74), (2.3, 2.5), (0, 1.6), (-2.3, 2.5)]   # red runner hanging over the front
    ff = plane(0, -0.34, FRONT)
    g.prism("Gold", ff, [(u * 1.0, v) for u, v in cloth], 0, 0.12, 0)
    g.prism("Red", ff, [(u * 0.86, 4.74 if v > 4 else v + 0.34) for u, v in cloth], 0, 0.18, 0)
    g.box("Red", T(0, 1.45, 4.76), (4.0, 3.5, 0.1), 0)
    star = [(math.sin(i / 8 * math.tau) * q, 3.3 + math.cos(i / 8 * math.tau) * q) for i, q in enumerate((0.75, 0.24) * 4)]
    for i in range(8):
        g.prism("Gold", ff, [(0, 3.3), star[i], star[(i + 1) % 8]], 0.1, 0.27, 0)
    z = 4.74
    gem_x = 0
    g.box("Gold", T(gem_x, 1.4, z + 0.25), (1.5, 1.5, 0.4), 0.08)
    g.crystal("Shard", (gem_x, 1.4, z + 0.4), 0.62, 2.5, 0.05)
    for i, (x, r) in enumerate(((-6.9, "GemMid"), (-5.7, "Pink"), (-4.6, "Green"))):
        bottle(g, r, x, 1.5 + (i % 2) * 0.5, z, 1.45, i == 1)
    for x, y, n in ((4.0, 1.0, 5), (4.9, 1.5, 8), (5.6, 0.8, 3), (4.4, 2.1, 2)):
        coins(g, x, y, z, n)
    crate(g, 7.2, 1.6, z, 1.5, 0.3)
    # striped awning: two-sided cloth with a sag, ending in round scallops
    n, w = 9, 2.42
    prof = []
    for i in range(7):
        t = i / 6
        prof.append((6.9 - 10.2 * t, 18.3 - 7.0 * t - math.sin(math.pi * t) * 0.7))
    for i in range(n):
        role = ("Red", "Cream")[i % 2]
        u0, u1 = (i - n / 2) * w, (i + 1 - n / 2) * w
        for a, b in zip(prof[:-1], prof[1:]):
            top = [Vector((u, p[0], p[1])) for u, p in ((u0, a), (u1, a), (u1, b), (u0, b))]
            mid = sum(top, Vector()) / 4
            g.face(role, top, mid - UP * 3)
            g.face(role, [p - UP * 0.22 for p in top], mid + UP * 3)
        y, zz = prof[-1]
        c = (u0 + u1) / 2
        sc = [(u0, zz), (u1, zz), (u1, zz - 0.9)] + [(c + math.cos(k / 6 * math.pi) * w / 2, zz - 0.9 - math.sin(k / 6 * math.pi) * 0.95) for k in range(1, 6)] + [(u0, zz - 0.9)]
        g.prism(role, plane(0, y, FRONT), sc, -0.14, 0.14, 0)
        g.prism(role, plane(0, y, BACK), [(-u, v) for u, v in sc], 0.0, 0.14, 0)
    hw = n * w / 2
    for s in (-1, 1):                                               # cloth edge on both sides
        for a, b in zip(prof[:-1], prof[1:]):
            q = [Vector((s * hw, a[0], a[1])), Vector((s * hw, b[0], b[1])), Vector((s * hw, b[0], b[1] - 0.22)), Vector((s * hw, a[0], a[1] - 0.22))]
            g.face("Red", q, Vector((0, 2, 14)))
        beam(g, "Wood", (s * 9.2, 1.0, 11.2), (s * 9.2, -3.1, 10.9), 0.5, 0.5)
    beam(g, "Wood", (-hw, -3.0, 11.0), (hw, -3.0, 11.0), 0.42, 0.42, 0.05)
    # shingled back half of the roof
    g.tiles(Vector((-hw, 14.8, 12.9)), Vector((hw, 14.8, 12.9)), Vector((-hw, 7.0, 18.1)), Vector((hw, 7.0, 18.1)), Vector((0, 8, 12)), 1.7, 2.1)
    for x in (-7.0, 7.0):                                           # lanterns under the front beam
        g.tube("Iron", [Vector((x, 1.0, 10.9)), Vector((x, 1.0, 9.6))], 0.09)
        lamp_box(g, x, 1.0, 7.3, 0.85)
    # rug in front
    top = lambda u, v, d: Vector((u, v, d))
    g.prism("Gold", top, rect(-4.6, 4.6, -5.4, -1.0), 0.3, 0.42, 0)
    g.prism("Red", top, rect(-4.2, 4.2, -5.0, -1.4), 0.3, 0.47, 0)
    g.prism("Cream", top, [(-2.4, -3.2), (0, -4.4), (2.4, -3.2), (0, -2.0)], 0.3, 0.51, 0)
    g.prism("Red", top, [(-1.5, -3.2), (0, -3.95), (1.5, -3.2), (0, -2.45)], 0.3, 0.54, 0)
    # cart sign on the right
    m = T(14.6, -1.5, 0) @ R(math.radians(-16), "Z")
    sf = lambda u, v, d: m @ Vector((u, -d, v))
    LIFT = 3.0                                                      # the board clears the lamp in front of it
    for s in (-1, 1):
        g.box("Wood", m @ T(s * 3.1, 0, 6.1), (0.8, 0.8, 12.2), 0.1)
        grain(g, sf, s * 3.1 - 0.3, s * 3.1 + 0.3, 1, 11.5, 0.415, 3, True)
        g.cone("WoodDark", m @ T(s * 3.1, 0, 12.5) @ R(math.pi / 4, "Z"), 0.85, 0.1, 0.6, 4)
        g.box("Stone", m @ T(s * 3.1, 0, 0.3), (1.7, 1.6, 0.8), 0.16)
    sf = lambda u, v, d: m @ Vector((u, -d, v + LIFT))
    planks(g, sf, -3.6, 3.6, 3.4, 8.6, 0.2, 0.7, 1.3)
    for a, b in ((rect(-3.9, 3.9, 8.5, 9.0), 0), (rect(-3.9, 3.9, 3.0, 3.5), 0), (rect(-3.95, -3.45, 3.0, 9.0), 0), (rect(3.45, 3.95, 3.0, 9.0), 0)):
        g.prism("WoodDark", sf, a, 0.15, 0.95, 0.06)
    q = lambda pts: g.prism("Cream", sf, pts, 0.6, 1.0, 0.05)
    q([(-1.5, 7.2), (-1.0, 5.2), (1.5, 5.2), (2.1, 7.2)])            # basket, handle, axle, wheels
    q([(-2.7, 7.9), (-2.7, 7.55), (-1.85, 7.55), (-1.05, 4.55), (-0.7, 4.65), (-1.6, 7.9)])
    q(rect(-1.05, 1.7, 4.45, 4.75))
    for x in (-0.6, 1.25):
        q([(x + math.cos(k / 8 * math.tau) * 0.38, 4.0 + math.sin(k / 8 * math.tau) * 0.38) for k in range(8)])
    for i in range(1, 4):
        x = -1.2 + i * 0.75
        g.prism("WoodDark", sf, rect(x - 0.07, x + 0.07, 5.45, 6.95), 0.9, 1.05, 0)
    g.prism("WoodDark", sf, rect(-1.0, 1.6, 6.1, 6.26), 0.9, 1.05, 0)
    # hand cart with crates on the left
    m = T(-14.6, 0.5, 0) @ R(math.radians(20), "Z")
    for i in range(5):
        g.box(("Wood", "WoodLight")[i % 2], m @ T(-1.7 + i * 0.85, 0, 2.0), (0.8, 5.4, 0.3), 0.05)
    for s in (-1, 1):
        g.box("WoodDark", m @ T(s * 2.2, 0, 2.5), (0.3, 5.6, 1.2), 0.06)
        hb = [m @ Vector((s * 1.7, -2.5, 2.0)), m @ Vector((s * 1.7, -5.6, 2.7))]
        beam(g, "Wood", hb[0], hb[1], 0.3, 0.3, 0.05)
        wm = m @ T(s * 2.75, 0.6, 1.75) @ R(math.pi / 2, "Y")
        t = 12
        for k in range(t):                                          # spoked wheel
            a = (k + 0.5) / t * math.tau
            g.box("WoodDark", wm @ R(a, "Z") @ T(1.55, 0, 0), (0.36, 0.86, 0.36), 0.04)
            if k % 2 == 0:
                g.box("WoodLight", wm @ R(a, "Z") @ T(0.8, 0, 0), (1.3, 0.18, 0.2), 0.02)
        g.cone("Iron", wm, 0.34, 0.34, 0.55, 8)
    p = [m @ Vector(v) for v in ((-0.8, 1.2, 2.15), (0.9, -0.7, 2.15), (-0.7, 0.9, 4.1), (-0.9, -1.4, 2.15))]
    crate(g, *p[0], 1.95, 0.4)
    crate(g, *p[1], 1.8, 0.1)
    crate(g, *p[2], 1.4, 0.8)
    sack(g, *p[3], 0.95, "Green")
    beam(g, "WoodDark", m @ Vector((1.7, -2.4, 0.2)), m @ Vector((1.7, -2.4, 2.0)), 0.3, 0.3, 0.04)
    beam(g, "WoodDark", m @ Vector((-1.7, -2.4, 0.2)), m @ Vector((-1.7, -2.4, 2.0)), 0.3, 0.3, 0.04)
    # chests, barrels and sacks round the sides
    chest(g, 12.6, 5.6, 0, 1.15, math.radians(-35))
    chest(g, -8.0, -4.8, 0.3, 0.85, math.radians(30))
    barrel(g, -12.2, 7.6, 0, 1.35, 3.3)
    barrel(g, -12.9, 10.6, 0, 1.35, 3.3)
    barrel(g, -15.0, 8.8, 0, 1.2, 2.9)
    crate(g, 12.8, 10.6, 0, 3.0, 0.2)
    crate(g, 15.8, 9.4, 0, 2.3, 0.6)
    crate(g, 13.1, 10.4, 3.0, 2.0, 0.7)
    sack(g, 8.4, -3.4, 0.3, 1.2, "Gold")
    sack(g, 10.4, -3.9, 0.3, 1.1)
    sack(g, 9.8, -5.6, 0.3, 0.95, "Pink")
    for s in (-1, 1):
        stone_lamp(g, s * 14.6, -10.6)
    g.finish()


# ------------------------------------------------------------------ leaderboard
def crown(g, f, u, v, k):
    pts = [(-1.5, 0), (1.5, 0), (1.75, 1.7), (0.8, 0.95), (0, 2.1), (-0.8, 0.95), (-1.75, 1.7)]
    c = (0, 0.6)
    for i in range(len(pts)):
        a, b = pts[i], pts[(i + 1) % len(pts)]
        g.prism("Gold", f, [(u + p[0] * k, v + p[1] * k) for p in (c, a, b)], 0.6, 0.9, 0)
    for x, y in ((1.75, 1.7), (0, 2.1), (-1.75, 1.7)):
        g.lump("Gold", f(u + x * k, v + y * k + 0.1, 0.8), (0.26 * k,) * 3, 0)


def leaderboard():
    g = Group("Leaderboard", 61)
    # stone dais, two steps
    for x1, y0, y1, z0, z1 in ((14.6, 4.4, 14.6, 0, 0.8), (13.4, 6.2, 14.2, 0.8, 1.6)):
        g.box("Mortar", T(0, (y0 + y1) / 2, (z0 + z1) / 2), (x1 * 2 - 0.4, y1 - y0 - 0.4, z1 - z0 - 0.06), 0)
        n = round(x1 * 2 / 3)
        w = x1 * 2 / n
        for i in range(n):
            x = -x1 + (i + 0.5) * w
            for y in (y0 + 1, y1 - 0.9):
                g.box(g.tone(), T(x, y, (z0 + z1) / 2), (w - 0.1, 2.0, z1 - z0), 0.12)
        for s in (-1, 1):
            m = round((y1 - y0 - 3.8) / 2.6)
            for i in range(m):
                d = (y1 - y0 - 3.8) / m
                g.box(g.tone(), T(s * (x1 - 0.95), y0 + 2 + (i + 0.5) * d, (z0 + z1) / 2), (1.9, d - 0.1, z1 - z0), 0.12)
    # stone pillars with little battlements
    for s in (-1, 1):
        a, b = sorted((s * 10.0, s * 13.4))
        block_tower(g, a, b, 8.6, 12.0, 19.5, (FRONT, BACK, LEFT, RIGHT))
        ivy(g, plane(s * 12.6, 8.6, FRONT), 0, 1.6, 8 if s < 0 else 5, 0.6)
    # wooden frame and slate
    f, bk = plane(0, 9.4, FRONT), plane(0, 11.2, BACK)
    g.box("WoodDark", T(0, 10.3, 11.2), (20.2, 1.6, 15.2), 0.05)
    g.prism("Slate", f, rect(-9.2, 9.2, 4.4, 17.6), 0, 0.22, 0)
    planks(g, bk, -10, 10, 3.8, 18.6, -0.2, 0.2, 1.6)
    for x in (-9.5, 9.5):
        g.prism("Wood", f, rect(x - 0.65, x + 0.65, 3.4, 18.6), 0, 0.95, 0.1)
        grain(g, f, x - 0.55, x + 0.55, 4, 18, 0.965, 6, True)
    g.prism("Wood", f, rect(-10.2, 10.2, 3.2, 4.5), 0, 1.15, 0.12)
    grain(g, f, -10, 10, 3.3, 4.4, 1.165, 8)
    for x in (-9.5, 9.5):
        for v in (4.9, 17.0):
            g.prism("Iron", f, rect(x - 0.75, x + 0.75, v - 0.3, v + 0.3), 0.5, 1.08, 0.04)
    # header with the title, peaked in the middle
    g.prism("WoodDark", f, [(-11.4, 17.7), (11.4, 17.7), (11.4, 21.0), (4.5, 21.9), (-4.5, 21.9), (-11.4, 21.0)], -1.6, 1.3, 0.14)
    g.prism("WoodLight", f, [(-10.8, 18.2), (10.8, 18.2), (10.8, 20.55), (4.4, 21.4), (-4.4, 21.4), (-10.8, 20.55)], 0, 1.5, 0.08)
    grain(g, f, -10.5, 10.5, 18.3, 20.4, 1.52, 12)
    letters(g, "Gold", "TOP PLAYERS", 2.35, T(0, 9.4 - 1.65, 19.6), 0.2, 0.05)
    # five rows: medal, name plate
    for i in range(5):
        v = 15.9 - i * 2.45
        g.prism("Wood" if i % 2 else "WoodLight", f, rect(-6.5, 8.4, v - 0.9, v + 0.9), 0.1, 0.5, 0.08)
        g.prism("Parchment", f, rect(-6.1, 8.0, v - 0.65, v + 0.65), 0.3, 0.6, 0)
        role = ("Gold", "Silver", "Bronze", "StoneLight", "StoneLight")[i]
        for r, d in ((0.98, 0.62), (0.72, 0.8)):
            g.prism(role if d < 0.7 else ("Bronze", "StoneLight", "WoodDark", "StoneDark", "StoneDark")[i], f, [(-7.7 + math.cos(k / 10 * math.tau) * r, v + math.sin(k / 10 * math.tau) * r) for k in range(10)], 0.1, d, 0.05)
        letters(g, "Cream", str(i + 1), 1.15, T(-7.7, 9.4 - 0.85, v), 0.08, 0.03)
    # trophy
    g.box("StoneDark", T(0, 10.0, 22.4), (5.2, 3.0, 1.0), 0.14)
    g.box("WoodDark", T(0, 10.0, 23.3), (3.6, 2.4, 0.9), 0.12)
    g.prism("Gold", plane(0, 8.8, FRONT), rect(-1.1, 1.1, 23.05, 23.55), 0, 0.12, 0)
    lathe(g, ("Gold", "Gold", "GoldDark"), 0, 10.0, 23.75, ((0, 1.35), (0.35, 1.35), (0.55, 0.6), (1.4, 0.38), (1.75, 0.75), (2.0, 0.55), (2.5, 1.35), (3.5, 2.05), (5.0, 2.3), (5.2, 2.55), (5.55, 2.55), (5.55, 2.1), (4.9, 1.9), (4.6, 0.01)))
    for s in (-1, 1):
        pts = [Vector((s * (2.0 + 1.55 * math.sin(k / 8 * math.pi) + 0.1), 10.0, 23.75 + 4.9 - k / 8 * 2.4)) for k in range(9)]
        g.tube("Gold", pts, 0.24)
    ff = plane(0, 7.6, FRONT)
    star = [(math.sin(i / 10 * math.tau) * q, 27.9 + math.cos(i / 10 * math.tau) * q) for i, q in enumerate((0.95, 0.4) * 5)]
    for i in range(10):
        g.prism("Cream", ff, [(0, 27.9), star[i], star[(i + 1) % 10]], -0.5, 0.05, 0)
    # winners' podium
    for x, h, role, t in ((0, 3.4, "Gold", "1"), (-5.3, 2.5, "Silver", "2"), (5.3, 1.8, "Bronze", "3")):
        g.box("Stone" if t == "1" else "StoneDark", T(x, 0.6, h / 2), (5.1, 4.6, h), 0.14)
        g.box("StoneLight", T(x, 0.6, 0.35), (5.3, 5.0, 0.7), 0.12)
        g.box(role, T(x, 0.6, h + 0.1), (5.25, 4.8, 0.42), 0.12)
        pf = plane(x, -1.7, FRONT)
        c = 0.7 + (h - 0.7) / 2
        k = min(1.0, (h - 0.7) / 2 - 0.12)
        g.prism(role, pf, [(math.cos(i / 12 * math.tau) * k * 1.12, c + math.sin(i / 12 * math.tau) * k) for i in range(12)], 0, 0.16, 0.04)
        letters(g, "Cream", t, k * 1.7, T(x, -1.93, c), 0.08, 0.04)
    # blue crown banners on wooden gallows
    for s in (-1, 1):
        x = s * 18.6
        g.box("StoneDark", T(x + s * 2.7, 7, 0.5), (2.2, 2.2, 1.2), 0.18)
        g.box("Wood", T(x + s * 2.7, 7, 8.8), (0.95, 0.95, 17.6), 0.12)
        for ang in (FRONT, BACK):
            grain(g, plane(x + s * 2.7, 7 + math.sin(ang) * 0.475, ang), -0.35, 0.35, 1, 16, 0.012, 4, True)
        g.cone("WoodDark", T(x + s * 2.7, 7, 18.0) @ R(math.pi / 4, "Z"), 1.0, 0.1, 0.8, 4)
        beam(g, "WoodDark", (x + s * 3.9, 7, 16.3), (x - s * 2.9, 7, 16.3), 0.65, 0.75)
        beam(g, "Wood", (x + s * 2.6, 7, 13.6), (x + s * 0.4, 7, 16.0), 0.45, 0.45)
        for u in (-1.9, 1.9):
            g.cone("Rope", T(x - s * 0.35 + u, 7, 16.0), 0.5, 0.5, 0.3, 8)
        for ang in (FRONT, BACK):
            bf = plane(x - s * 0.35, 7 - 0.5 * math.sin(ang), ang)
            shape = lambda k: [(-2.4 + k, 7.6 + k * 1.2), (0, 6.0 + k * 1.6), (2.4 - k, 7.6 + k * 1.2), (2.4 - k, 15.6 - k), (-2.4 + k, 15.6 - k)]
            g.prism("Gold", bf, shape(0), 0.4, 0.62, 0)
            g.prism("Blue", bf, shape(0.36), 0.4, 0.7, 0)
            crown(g, bf, 0, 10.6, 0.95)
    for s in (-1, 1):
        stone_lamp(g, s * 11.6, -10.6)
        g.crystal("Gem", (s * 15.6, 4.6, 0), 0.6, 3.2, 0.1, s)
        g.crystal("Gem", (s * 16.4, 4.2, 0), 0.4, 2.0, 0.4, 1.3 * s)
    g.finish()


COLORS["GoldDark"] = "C9921F"
MATS["GoldDark"] = MATS["Gold"].copy()
MATS["GoldDark"].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = lin("C9921F")
merchant()
leaderboard()
export(argv[0])

s = bpy.context.scene
for o in list(s.objects):
    if o.name.endswith("_Ref"):
        o.hide_render = True
    if o.name.startswith("Leaderboard"):
        o.location.x = 80
for x in (0, 80):
    bpy.ops.mesh.primitive_cylinder_add(radius=34, depth=2, vertices=64, location=(x, 0, -1))
    bpy.context.object.data.materials.append(MATS["Moss"])
    bpy.ops.mesh.primitive_cylinder_add(radius=13, depth=0.6, vertices=48, location=(x, 0, 0))
    bpy.context.object.data.materials.append(MATS["Stone"])
preview(argv[1], (((0, -34, 13), (0, 2, 7)), ((24, -20, 16), (3, 3, 6)), ((80, -38, 14), (80, 2, 11)), ((56, -20, 18), (80, 4, 10))))
