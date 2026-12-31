# Lobby castle (concept: Map1.png): stone gatehouse with the big portal, two side gates, battlement
# towers, purple tiled spires, keep and great tower. Also portal swirls, portal steps, court paving.
# Run:  blender -b --factory-startup --python lobby_castle.py -- <out.glb> <preview.png>
# 1 unit = 1 stud. Origin = middle of the castle's front wall, at ground level; front = -Y.
# In Studio: world = (x, 12 + z, -96 - y). Meshes are <Group>_<Role>, <Group>_Ref marks the origin.
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit_common import *

# must match LobbyBuilder: x, opening width, springing height, how far the gate sits forward
GATES = ((-26, 9.5, 10.0, 0.0), (0, 12.0, 13.0, 2.0), (26, 9.5, 10.0, 0.0))
PAD_Y, COURT_Y = -12.0, 4.0

# ------------------------------------------------------------------ front: gatehouse, gates, curtain wall, corner towers
def castle_front():
    g = Group("CastleFront", 31)
    for s in (-1, 1):                                               # curtain walls
        x0, x1 = sorted((s * 12.5, s * 34.5))
        cx, w = (x0 + x1) / 2, x1 - x0
        g.box("Mortar", T(cx, 2, 11), (w, 4, 22), 0)
        for f in (plane(cx, 0, FRONT),):                            # the yard side is never seen
            g.masonry(f, -w / 2, w / 2, 22)
            g.prism("StoneDark", f, [(-w / 2, 0), (w / 2, 0), (w / 2, 1.5), (-w / 2, 1.5)], 0, 0.75, 0.2)
        g.box("StoneDark", T(cx, 2, 22.45), (w, 5.8, 0.9), 0.14)
        battlement(g, plane(cx, 0, FRONT), -w / 2 + 2, w / 2 - 1, 22)
        # corner towers with a low tiled roof behind the battlements
        x0, x1 = sorted((s * 34, s * 45))
        block_tower(g, x0, x1, -1.5, 9.5, 30, (FRONT, BACK, LEFT, RIGHT))
        cx = s * 39.5
        c = [Vector((cx + a * 4.7, 4 + b * 4.7, 31)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        top = Vector((cx, 4, 43))
        for i in range(4):
            g.tiles(c[i], c[(i + 1) % 4], top, top, Vector((cx, 4, 31)))
        g.lump("Gold", (cx, 4, 43.4), (0.75, 0.75, 0.75), 0)
        g.cone("Gold", T(cx, 4, 44.8), 0.22, 0.02, 2.0, 6)
        f = plane(cx, -1.5, FRONT)
        banner(g, f, 0, 25.5, 5, 11.5)
        side = plane(s * 45, 4, RIGHT if s > 0 else LEFT)
        window(g, side, 0, 18)
        window(g, plane(cx, 9.5, BACK), 0, 18)
        ivy(g, f, s * 3.6, 0.5, 9, 1.5)
        ivy(g, plane(s * 34.2, 0, FRONT), 0, 11, 21, 0.8)
        for i in range(4):                                          # shards at the foot of the tower
            g.crystal(("Shard", "Gem")[i % 2], (s * (35.6 + i * 0.75), -3.0 - (i % 2) * 0.7, -0.1), 0.6 - i * 0.07, 3.8 - i * 0.6, 0.12 + i * 0.12, (i * 1.7 + s))
    # gatehouse
    block_tower(g, -12.5, 12.5, -2, 10, 36, (FRONT, LEFT, RIGHT))
    f = plane(0, -2, FRONT)
    for s in (-1, 1):
        round_tower(g, s * 13.2, -1.2, 2.5, 41, 13, 0, ((FRONT, 28.5),))
        wall_lamp(g, plane(s * 10.3, -2, FRONT), 0, 9)
        wall_lamp(g, plane(s * 17.4, 0, FRONT), 0, 8)
        x = s * 13.3
        for i, (dx, dy, r, h, tl) in enumerate(((0, 0, 0.7, 4.2, 0.08), (0.9, 0.3, 0.45, 2.6, 0.4), (-0.9, 0.2, 0.42, 2.2, 0.45))):
            g.crystal("Shard" if i else "Gem", (x + dx, -5.4 + dy, -0.1), r, h, tl, 1.2 * i + s)
    # gates
    for x, w, spring, fwd in GATES:
        big = fwd > 0
        f = plane(x, -fwd, FRONT)
        th = 2.3 if big else 1.9
        arch_stones(g, f, 0, w, spring, th, 0, 3.5, 11 if big else 9, ("StoneDark", "Stone"))
        arch_stones(g, f, 0, w - 0.9, spring, 0.45, 0.2, 2.6, 11 if big else 9, ("ShardDark",))
        for s in (-1, 1):                                           # feet and caps of the gate pillars
            u = s * (w / 2 + th / 2)
            for v, hh, ex in ((0, 1.3, 0.5), (spring - 0.4, 0.8, 0.45)):
                g.prism("StoneLight" if v else "StoneDark", f, [(u - th / 2 - ex, v), (u + th / 2 + ex, v), (u + th / 2 + ex, v + hh), (u - th / 2 - ex, v + hh)], 0, 3.9)
        kv = spring + w / 2 + th / 2 + 0.2                           # crystal set in the keystone
        k = 1.25 if big else 0.95
        for i in range(4):
            q = [(0, kv + 1.5 * k), (0.85 * k, kv), (0, kv - 1.5 * k), (-0.85 * k, kv)]
            a, b = q[i], q[(i + 1) % 4]
            g.face(("GemLight", "GemMid", "GemDark", "GemMid")[i], [f(*a, 3.9), f(*b, 3.9), f(0, kv, 4.8)], f(0, kv, 3))
    # PLAY board with raised letters
    f = plane(0, -2, FRONT)
    rect = lambda a, b, c, d: [(a, c), (b, c), (b, d), (a, d)]
    g.prism("Gold", f, rect(-9.0, 9.0, 27.7, 34.0), 0, 1.0, 0.2)
    g.prism("RoofDark", f, rect(-8.35, 8.35, 28.35, 33.35), 0.5, 1.12, 0)
    cu = bpy.data.curves.new("PLAY", "FONT")
    cu.body, cu.align_x, cu.align_y = "PLAY", "CENTER", "CENTER"
    cu.size, cu.extrude, cu.offset, cu.resolution_u, cu.space_character = 5.1, 0.28, 0.12, 2, 1.12
    o = bpy.data.objects.new("PLAY", cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    t = bmesh.new()
    t.from_mesh(me)
    g.add("Gold", t, T(0, -3.3, 30.85) @ R(math.pi / 2, "X"))
    bpy.data.objects.remove(o)
    for s in (-1, 1):
        for v in (28.5, 33.2):
            g.lump("ShardMid", f(s * 8.2, v, 1.1), (0.4, 0.3, 0.4), 0)
    # the great gem over the gate, held by gold claws
    g.box("StoneDark", T(0, 4, 37.6), (6, 6, 2), 0.2)
    g.box("Gold", T(0, 4, 38.8), (4.8, 4.8, 0.5), 0.1)
    for i in range(4):
        a = (i + 0.5) / 4 * math.tau
        pt = lambda r, z: Vector((math.cos(a) * r, 4 + math.sin(a) * r, z))
        g.tube("Gold", [pt(1.5, 38.8), pt(2.6, 40), pt(3.2, 41.8), pt(3.1, 43.4), pt(2.7, 44.4)], 0.28)
    gem(g, 0, 4, 45.5, 1.12)
    ivy(g, plane(-9.8, -2, FRONT), 0, 15, 25, 0.9)
    g.finish()


# ------------------------------------------------------------------ back: keep, towers, side walls
def castle_back():
    g = Group("CastleBack", 32)
    x1, y0, y1, h, ridge = 21, 12, 37, 37, 50
    block_tower(g, -x1, x1, y0, y1, h, (FRONT, BACK, LEFT, RIGHT), False)
    cy = (y0 + y1) / 2
    g.box("StoneDark", T(0, cy, h + 0.3), (x1 * 2 + 1.6, y1 - y0 + 1.6, 0.9), 0.14)
    e = 1.7
    for a, b in ((y0 - e, 1), (y1 + e, -1)):                         # roof slopes
        g.tiles(Vector((-x1 - 1, a, h + 0.2)), Vector((x1 + 1, a, h + 0.2)), Vector((-x1 - 1, cy, ridge)), Vector((x1 + 1, cy, ridge)), Vector((0, cy, h)), 1.9, 2.4)
    g.box("RoofDark", T(0, cy, ridge + 0.2), (x1 * 2 + 2.6, 1.1, 1.0), 0.2)
    for s in (-1, 1):                                               # gable ends
        f = plane(s * x1, cy, RIGHT if s > 0 else LEFT, h + 0.7)
        hw, hh = (y1 - y0) / 2, ridge - h - 1.2
        g.prism("Mortar", f, [(-hw, 0), (hw, 0), (0, hh)], -0.6, 0.05, 0)
        g.masonry(f, -hw, hw, hh, 3.2, 1.9, top=lambda u: hh * (1 - abs(u) / hw) + 0.6)
        window(g, f, 0, 2.2, 2.4, 3)
        g.lump("Gold", (s * (x1 + 1.3), cy, ridge + 1.1), (0.8, 0.8, 0.8), 0)
        w = plane(s * x1, cy, RIGHT if s > 0 else LEFT)
        window(g, w, 0, 24, 2.4, 4)
        # low side walls that close the yard between the corner tower and the keep
        a0, a1 = sorted((s * 35.5, s * 38.5))
        block_tower(g, a0, a1, 9, 21, 18, (RIGHT if s > 0 else LEFT,), True, (LEFT, RIGHT))
        a0, a1 = sorted((s * 20.5, s * 38.5))
        block_tower(g, a0, a1, 18, 21, 18, (BACK,), True, (FRONT, BACK))
        ivy(g, plane(s * 30, 21, BACK), 0, 0.5, 13, 2.2)
    fr, bk = plane(0, y0, FRONT), plane(0, y1, BACK)
    for u in (-15.5, 15.5):
        window(g, fr, u, 27.5, 2.6, 4.2)
    for u in (-9, 0, 9):
        window(g, bk, u, 22, 2.6, 4.5)
        window(g, bk, u, 10, 2.6, 4.5)
    round_tower(g, 0, 29, 8, 63, 25, 34, ((FRONT, 52), (FRONT - 0.8, 52), (FRONT + 0.8, 52), (BACK, 52), (LEFT, 52), (RIGHT, 52)), True)
    for s in (-1, 1):
        o = RIGHT if s > 0 else LEFT
        round_tower(g, s * 23, 13, 4.8, 46, 17, 0, ((FRONT, 35), (o, 35), (FRONT, 25.5)))
        round_tower(g, s * 20, 38, 4.4, 40, 15, 0, ((BACK, 28), (o, 28)))
    g.finish()


# ------------------------------------------------------------------ portal swirls, portal steps, paving
def swirl(name, w, spring):
    g = Group(name, 5)
    f = plane(0, 0, FRONT)
    g.prism("Swirl", f, arch_poly(0, 0, w, spring, 14), -0.25, 0.25, 0)
    cv, R0 = (spring + w / 2) * 0.52, w * 0.43                       # spiral arms
    for k in range(3):
        n, pts = 16, []
        for i in range(n + 1):
            t = i / n
            a, r = k / 3 * math.tau + t * 3.9, R0 * (0.12 + 0.88 * t)
            pts.append((a, r, 0.5 * w / 12 * math.sin(math.pi * min(1, t * 1.02)) + 0.02))
        for p, q in zip(pts[:-1], pts[1:]):
            at = lambda a, r: f(math.cos(a) * r, cv + math.sin(a) * r * 1.3, 0.34)
            g.face("Spiral", [at(p[0], p[1] - p[2]), at(p[0], p[1] + p[2]), at(q[0], q[1] + q[2]), at(q[0], q[1] - q[2])], f(0, cv, -5))
    g.finish()


def ring_stones(g, cx, cy, r0, r1, z0, z1, count, roles, keep=None, spin=0.0, jitter=0.0):
    cuts = [(i + g.rng.uniform(-jitter, jitter)) / count * math.tau + spin for i in range(count)]
    f = lambda u, v, d: Vector((cx + u, cy + v, d))
    for i in range(count):
        u, v = cuts[i], cuts[(i + 1) % count] + (math.tau if i == count - 1 else 0)
        poly = []
        for r, seq in ((r0, (0, 0.5, 1)), (r1, (1, 0.5, 0))):
            e = 0.09 / r
            poly += [(math.cos(u + e + (v - u - 2 * e) * s) * r, math.sin(u + e + (v - u - 2 * e) * s) * r) for s in seq]
        if keep and not all(keep(cx + p[0], cy + p[1]) for p in poly):
            continue
        g.prism(roles[i % len(roles)] if len(roles) < 4 else g.rng.choice(roles), f, poly, z0, z1 + g.rng.uniform(-0.015, 0.03), 0.1)


def portal_step():
    g = Group("PortalStep", 6)
    ring_stones(g, 0, 0, 8.3, 10.3, 0, 0.62, 22, ("StoneDark", "Stone"))
    ring_stones(g, 0, 0, 7.1, 8.35, 0, 1.0, 16, ("StoneLight",))
    for i in range(8):                                              # inlaid gold studs
        a = (i + 0.5) / 8 * math.tau
        g.box("Gold", T(math.cos(a) * 7.72, math.sin(a) * 7.72, 1.05) @ R(a + math.pi / 4, "Z"), (0.62, 0.62, 0.16), 0.04)
    g.finish()


def court():
    g = Group("Court", 7)
    pads = [(x, PAD_Y) for x, *_ in GATES]
    ok = lambda x, y: y < -0.7 and all(math.hypot(x - a, y - b) > 10.35 for a, b in pads) and not (abs(x) > 33 and y > -2)
    r, k = 6.0, 0
    while r < 36.6:
        dark = k in (4, 9)
        r1 = min(r + (1.9 if dark else 2.9), 36.7)
        ring_stones(g, 0, COURT_Y, r + 0.09, r1 - 0.09, 0.3, 0.5, round(math.tau * r1 / (2.2 if dark else 3.3)), ("StoneDark",) if dark else ("Stone", "StoneLight", "StoneLight", "Stone"), ok, k * 0.37, 0 if dark else 0.18)
        r = r1
        k += 1
    g.finish()


castle_front()
castle_back()
swirl("SwirlBig", GATES[1][1], GATES[1][2])
swirl("SwirlSmall", GATES[0][1], GATES[0][2])
portal_step()
court()
export(argv[0])

# ------------------------------------------------------------------ preview
s = bpy.context.scene
for o in list(s.objects):
    n = o.name
    if n.endswith("_Ref"):
        o.hide_render = True
    elif n.startswith("SwirlBig"):
        o.location = (0, -2.6, 0)
    elif n.startswith("SwirlSmall") or n.startswith("PortalStep"):
        for x, *_ in GATES:
            if n.startswith("Swirl") and x == 0:
                continue
            c = o.copy()
            c.location = (x, -0.6 if n.startswith("Swirl") else PAD_Y, 0)
            s.collection.objects.link(c)
        o.hide_render = True
bpy.ops.mesh.primitive_cylinder_add(radius=50, depth=2, vertices=64, location=(0, 16, -1))
bpy.context.object.data.materials.append(MATS["Moss"])
bpy.ops.mesh.primitive_cylinder_add(radius=37, depth=0.6, vertices=64, location=(0, COURT_Y, 0))
bpy.context.object.data.materials.append(MATS["Mortar"])
preview(argv[1], (((0, -95, 12), (0, 0, 32)), ((75, -75, 60), (0, 12, 25)), ((-14, -34, 10), (-8, 0, 13)), ((-70, 95, 65), (0, 18, 25))))
