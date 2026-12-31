# Lobby path kit: wooden post lantern, plank bridge, flagstone paving, edge stones, crystal fountain.
# Run:  blender -b --factory-startup --python lobby_path_kit.py -- <out.glb> <preview.png>
# 1 unit = 1 stud. Every group is built round its own origin (ground level), front = -Y.
# Meshes are <Group>_<Role>; <Group>_Ref is a tiny cube at the group's origin, so Studio can
# find it again after import. LobbyBuilder paints by role (KIT_COLORS).
import bpy, bmesh, math, random, sys
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)

# must match LobbyBuilder: bridge length / width / rise, path width, plaza radii
BRIDGE_L, BRIDGE_W, BRIDGE_RISE = 30.0, 10.0, 2.2
PATH_W, TILE_L = 10.0, 12.0
PLAZA_R, SMALL_R = 22.0, 13.0
FOUNTAIN_R = 8.0

COLORS = {"Wood": "9A6B42", "WoodLight": "B58454", "WoodDark": "6E4A2E", "Grain": "553722", "Rope": "D9C08A", "Iron": "4A4C58",
          "Glow": "FFD27A", "Stone": "9A93AE", "StoneLight": "B4ADC6", "StoneDark": "7A728F", "Moss": "6FBF45", "Gold": "F0BE33",
          "GemLight": "B9F4FF", "GemMid": "5FD4F7", "GemDark": "2E9BDD", "ShardLight": "D9B8FF", "ShardMid": "A874F0", "ShardDark": "7A48C8",
          "Water": "57C4F2", "Ref": "FF0000"}


def lin(h):
    return tuple(((int(h[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (0, 2, 4)) + (1,)


MATS = {}
for k, h in COLORS.items():
    m = bpy.data.materials.new(k)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin(h)
    b.inputs["Roughness"].default_value = 0.8
    if k == "Glow":
        b.inputs["Emission Color"].default_value = lin(h)
        b.inputs["Emission Strength"].default_value = 2
    MATS[k] = m

I = Matrix.Identity(4)
T = lambda x, y, z: Matrix.Translation((x, y, z))
R = lambda a, ax: Matrix.Rotation(a, 4, ax)


class Group:
    def __init__(self, name, seed, offset):
        self.name, self.rng, self.offset, self.bms = name, random.Random(seed), offset, {}
        self.box("Ref", I, (0.2, 0.2, 0.2), 0)

    def bm(self, role):
        return self.bms.setdefault(role, bmesh.new())

    def add(self, role, tmp, mat=I):
        tmp.transform(mat)
        me = bpy.data.meshes.new("t")
        tmp.to_mesh(me)
        self.bm(role).from_mesh(me)
        bpy.data.meshes.remove(me)
        tmp.free()

    def box(self, role, mat, size, bevel=0.06, jitter=0.0, taper=1.0):
        t = bmesh.new()
        bmesh.ops.create_cube(t, size=1)
        for v in t.verts:
            k = taper if v.co.z > 0 else 1
            v.co = Vector([v.co[i] * size[i] * (k if i < 2 else 1) + self.rng.uniform(-jitter, jitter) for i in range(3)])
        if bevel:
            bmesh.ops.bevel(t, geom=list(t.edges), offset=bevel, segments=1, affect="EDGES")
        self.add(role, t, mat)

    def rock(self, role, pos, size, rz=0.0, rough=0.1):
        """Worn block: bevelled cube with nudged corners."""
        t = bmesh.new()
        bmesh.ops.create_cube(t, size=1)
        for v in t.verts:
            v.co = Vector([v.co[i] * size[i] * (1 + self.rng.uniform(-rough, rough)) for i in range(3)])
            if v.co.z > 0:
                v.co.x *= 0.86
                v.co.y *= 0.86
        bmesh.ops.bevel(t, geom=list(t.edges), offset=0.2 * min(size), segments=2, affect="EDGES", profile=0.6)
        self.add(role, t, T(*pos) @ R(rz, "Z"))

    def lump(self, role, pos, size, rough=0.14):
        t = bmesh.new()
        bmesh.ops.create_icosphere(t, subdivisions=1, radius=1)
        for v in t.verts:
            v.co = Vector([v.co[i] * size[i] * (1 + self.rng.uniform(-rough, rough)) for i in range(3)])
        self.add(role, t, T(*pos) @ R(self.rng.uniform(0, 6), "Z"))

    def cone(self, role, mat, r1, r2, h, n=8):
        t = bmesh.new()
        bmesh.ops.create_cone(t, cap_ends=True, segments=n, radius1=r1, radius2=r2, depth=h)
        self.add(role, t, mat)

    def tube(self, role, pts, r, n=5):
        """Round bar through a list of points."""
        bm = self.bm(role)
        rings = []
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            a = d.cross(Vector((0, 0, 1)))
            a = a.normalized() if a.length > 1e-3 else Vector((1, 0, 0))
            b = d.cross(a)
            rings.append([bm.verts.new(p + (a * math.cos(k / n * math.tau) + b * math.sin(k / n * math.tau)) * r) for k in range(n)])
        for u, v in zip(rings[:-1], rings[1:]):
            for k in range(n):
                bm.faces.new((u[k], u[(k + 1) % n], v[(k + 1) % n], v[k]))
        bm.faces.new(rings[0])
        bm.faces.new(rings[-1])

    def ring(self, role, mat, r, thick, n=28, k=5):
        """Torus."""
        bm = self.bm(role)
        rs = []
        for i in range(n):
            a = i / n * math.tau
            c = Vector((math.cos(a), math.sin(a), 0))
            rs.append([bm.verts.new(mat @ (c * (r + math.cos(j / k * math.tau) * thick) + Vector((0, 0, math.sin(j / k * math.tau) * thick)))) for j in range(k)])
        for i in range(n):
            u, v = rs[i], rs[(i + 1) % n]
            for j in range(k):
                bm.faces.new((u[j], v[j], v[(j + 1) % k], u[(j + 1) % k]))

    def slab(self, role, poly, z0, z1, lip=0.13):
        """Paving stone from a 2D outline: walls, a worn edge and a flat top (no underside)."""
        bm = self.bm(role)
        c = sum((Vector(p) for p in poly), Vector((0, 0))) / len(poly)
        def ring(z, inset):
            out = []
            for p in poly:
                d = Vector(p) - c
                q = c + d * max(0.3, 1 - inset / max(d.length, 0.01))
                out.append(bm.verts.new((q.x, q.y, z)))
            return out
        a, b, t = ring(z0, 0), ring(z1 - lip * 0.55, 0), ring(z1, lip)
        n = len(poly)
        for u, v in ((a, b), (b, t)):
            for i in range(n):
                bm.faces.new((u[i], u[(i + 1) % n], v[(i + 1) % n], v[i]))
        bm.faces.new(t)

    def crystal(self, tone, pos, r, h, tilt=0.0, rz=0.0, n=6):
        """Six-sided shard; its faces alternate three tones so it reads as cut crystal."""
        mat = T(*pos) @ R(rz, "Z") @ R(tilt, "X")
        shoulder = h * 0.68
        tip = mat @ Vector((r * 0.12, 0, h))
        roles = [tone + s for s in ("Light", "Mid", "Dark", "Mid", "Light", "Dark")]
        rad = [r * self.rng.uniform(0.85, 1.1) for _ in range(n)]
        for i in range(n):
            a0, a1 = i / n * math.tau, (i + 1) / n * math.tau
            r0, r1 = rad[i], rad[(i + 1) % n]
            bl, br = Vector((math.cos(a0) * r0 * 0.75, math.sin(a0) * r0 * 0.75, 0)), Vector((math.cos(a1) * r1 * 0.75, math.sin(a1) * r1 * 0.75, 0))
            tl, tr = Vector((math.cos(a0) * r0, math.sin(a0) * r0, shoulder)), Vector((math.cos(a1) * r1, math.sin(a1) * r1, shoulder))
            for role, vs in ((roles[i], (bl, br, tr, tl)), (roles[(i + 1) % n], (tl, tr, None))):
                bm = self.bm(role)
                bm.faces.new([bm.verts.new(tip if v is None else mat @ v) for v in vs])

    def finish(self, recalc=True):
        tris = 0
        for role, bm in self.bms.items():
            if not role.startswith(("Gem", "Shard")):
                bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            me = bpy.data.meshes.new(f"{self.name}_{role}")
            bm.to_mesh(me)
            bm.free()
            me.materials.append(MATS[role])
            o = bpy.data.objects.new(me.name, me)
            o.location = self.offset
            bpy.context.scene.collection.objects.link(o)
            tris += sum(len(p.vertices) - 2 for p in me.polygons)
        print("TRIS", self.name, tris, "meshes", len(self.bms))


# ------------------------------------------------------------------ wood helpers
def grain(g, mat, length, width, z, count, knots=0.35):
    """Dark grain lines (and sometimes a knot) lying on a board's top face. Runs along X."""
    for _ in range(count):
        ln = g.rng.uniform(0.2, 0.55) * length
        x = g.rng.uniform(-(length - ln) / 2, (length - ln) / 2) * 0.92
        y = g.rng.uniform(-0.36, 0.36) * width
        bm = g.bm("Grain")
        w = g.rng.uniform(0.025, 0.05)
        vs = [(x - ln / 2, y), (x - ln * 0.2, y - w), (x + ln * 0.25, y - w), (x + ln / 2, y), (x + ln * 0.2, y + w), (x - ln * 0.25, y + w)]
        bm.faces.new([bm.verts.new(mat @ Vector((p[0], p[1], z + 0.02))) for p in vs])
        lift = mat.to_3x3() @ Vector((0, 0, 1))
        bm.faces.ensure_lookup_table()
        bm.faces[-1].normal_update()
        if bm.faces[-1].normal.dot(lift) < 0:
            bm.faces[-1].normal_flip()
    if g.rng.random() < knots:
        x, y = g.rng.uniform(-0.38, 0.38) * length, g.rng.uniform(-0.2, 0.2) * width
        g.cone("Grain", mat @ T(x, y, z + 0.005), 0.17, 0.13, 0.05, 7)


# ------------------------------------------------------------------ lantern post
def lantern():
    g = Group("Lantern", 5, (0, 0, 0))
    for i in range(6):                                              # stones packed round the foot
        a = i / 6 * math.tau + g.rng.uniform(-0.2, 0.2)
        s = g.rng.uniform(0.75, 1.1)
        g.rock(g.rng.choice(("Stone", "StoneDark", "StoneLight")), (math.cos(a) * 0.85, math.sin(a) * 0.85, 0.22), (s, s * 0.85, s * 0.9), a)
    g.lump("Moss", (0.7, 0.75, 0.6), (0.5, 0.42, 0.2))
    g.box("Wood", T(0, 0, 4.7), (0.95, 0.95, 9.4), 0.13, taper=0.82)
    for face in range(4):                                           # grain up all four sides
        grain(g, R(face * math.pi / 2, "Z") @ T(0, -0.41, 4.6) @ R(math.pi / 2, "X") @ R(math.pi / 2, "Z"), 7.5, 0.75, 0.03, 4, 0.5)
    for z, w in ((1.35, 1.08), (7.3, 0.98)):
        g.box("Iron", T(0, 0, z), (w, w, 0.28), 0.04)
    g.box("WoodDark", T(0, 0, 9.5), (1.25, 1.25, 0.32), 0.08)       # little cap
    g.cone("WoodDark", T(0, 0, 9.95) @ R(math.pi / 4, "Z"), 0.8, 0.06, 0.62, 4)
    arm = T(0, -1.15, 8.45)
    g.box("WoodLight", arm, (0.55, 4.1, 0.6), 0.09)                 # arm, reaching over the path (-Y)
    for s in (1, -1):
        grain(g, arm @ R(s * math.pi / 2, "Y") @ R(math.pi / 2, "Z"), 3.6, 0.5, 0.27, 2, 0)
    a, b = Vector((0, -0.35, 6.3)), Vector((0, -2.0, 8.2))         # brace
    d = b - a
    g.box("Wood", T(*((a + b) / 2)) @ R(math.atan2(-d.y, d.z), "X"), (0.42, 0.42, d.length), 0.07)
    y = -2.65                                                       # hanging lantern
    g.box("Iron", T(0, y, 8.45), (0.68, 0.24, 0.74), 0.03)
    g.tube("Iron", [Vector((0, y, 8.2)), Vector((0, y, 7.55))], 0.07)
    g.ring("Iron", T(0, y, 7.62) @ R(math.pi / 2, "X"), 0.22, 0.06, 8, 4)
    g.cone("WoodDark", T(0, y, 7.2) @ R(math.pi / 4, "Z"), 1.2, 0.22, 0.62, 4)
    g.box("Iron", T(0, y, 6.86), (1.5, 1.5, 0.14), 0.03)
    g.box("Iron", T(0, y, 5.2), (1.4, 1.4, 0.2), 0.04)
    g.cone("Iron", T(0, y, 5.0), 0.15, 0.45, 0.22, 6)
    for sx in (-1, 1):
        for sy in (-1, 1):
            g.box("Iron", T(sx * 0.58, y + sy * 0.58, 6.03), (0.15, 0.15, 1.6), 0.02)
    g.box("Glow", T(0, y, 6.03), (0.98, 0.98, 1.5), 0.14)
    g.finish()


# ------------------------------------------------------------------ bridge
def bridge():
    g = Group("Bridge", 9, (30, 15, 0))
    L, W, rise = BRIDGE_L, BRIDGE_W, BRIDGE_RISE
    h = lambda t: 0.25 + math.sin(math.pi * t) * rise
    slope = lambda t: math.atan(math.cos(math.pi * t) * math.pi * rise / L)
    at = lambda t, x=0.0, dz=0.0: T(x, -t * L, h(t) + dz) @ R(-slope(t), "X")   # frame on the deck
    y = 0.0
    while y < L - 0.3:                                              # planks, each a bit different
        w = min(g.rng.uniform(1.15, 1.6), L - y)
        t = (y + w / 2) / L
        role = g.rng.choice(("Wood", "Wood", "WoodLight", "WoodLight", "WoodDark"))
        ln = W + g.rng.uniform(0.0, 1.0)
        m = at(t, g.rng.uniform(-0.2, 0.2), -0.21 + g.rng.uniform(-0.03, 0.03)) @ R(g.rng.uniform(-0.012, 0.012), "Z")
        g.box(role, m, (ln, w - 0.13, 0.42), 0.07)
        grain(g, m, ln, w, 0.21, 3)
        for s in (-1, 1):                                           # nails over the beams
            for dy in (-0.22, 0.22):
                g.cone("Iron", m @ T(s * (W / 2 - 0.75), dy * w, 0.225), 0.11, 0.08, 0.06, 6)
        y += w
    n = 10
    for s in (-1, 0, 1):                                            # arched beams underneath
        for i in range(n):
            p0, p1 = [Vector((s * (W / 2 - 0.75), -k / n * L, h(k / n) - 0.86)) for k in (i, i + 1)]
            d = p1 - p0
            g.box("WoodDark", T(*((p0 + p1) / 2)) @ R(math.atan2(d.z, -d.y) * -1, "X"), (0.8, d.length + 0.12, 0.9), 0.08)
    for i in range(1, 6):                                           # cross ties with pegged ends
        g.box("Wood", at(i / 6, 0, -1.35), (W + 1.5, 0.6, 0.5), 0.08)
    posts = 6
    for s in (-1, 1):
        x = s * (W / 2 + 0.3)
        tops = []
        for i in range(posts):
            t = 0.02 + 0.96 * i / (posts - 1)
            big = i in (0, posts - 1)
            r, ph = (0.62, 5.0) if big else (0.44, 4.1)
            base = T(x, -t * L, h(t))
            g.cone("Wood", base @ T(0, 0, ph / 2 - 0.9), r, r * 0.86, ph + 1.2, 8)
            for k in range(5):                                      # grain on the posts
                grain(g, base @ R(k / 5 * math.tau, "Z") @ T(0, -r * 0.93, ph / 2) @ R(math.pi / 2, "X") @ R(math.pi / 2, "Z"), ph * 0.75, 0.1, 0.0, 1, 0)
            g.cone("Iron", base @ T(0, 0, ph - 0.75), r * 1.04, r * 1.02, 0.28, 8)
            g.cone("WoodLight", base @ T(0, 0, ph - 0.2), r * 1.2, r * 1.2, 0.24, 8)
            g.cone("WoodLight", base @ T(0, 0, ph + 0.12), r * 1.15, r * 0.35, 0.42, 8)
            pts = []
            for z in (3.15, 1.75):
                g.cone("Rope", base @ T(0, 0, z), r * 1.22, r * 1.22, 0.42, 8)
                pts.append(Vector((x, -t * L, h(t) + z)))
            tops.append(pts)
        for a, b in zip(tops[:-1], tops[1:]):                       # sagging ropes
            for k, rr in ((0, 0.17), (1, 0.14)):
                pts = []
                for j in range(7):
                    u = j / 6
                    p = a[k].lerp(b[k], u)
                    p.z -= math.sin(math.pi * u) * 0.5
                    pts.append(p)
                g.tube("Rope", pts, rr)
        for t in (0.0, 1.0):                                        # stones where it meets the grass
            yy = -t * L + (0.7 if t == 0 else -0.7)
            g.rock("Stone", (s * (W / 2 + 0.5), yy, 0.3), (1.9, 1.5, 1.5), g.rng.uniform(-0.3, 0.3))
            g.rock("StoneDark", (s * (W / 2 + 1.7), yy + g.rng.uniform(-0.5, 0.5), 0.15), (1.2, 1.1, 1.0), g.rng.uniform(0, 3))
            g.lump("Moss", (s * (W / 2 + 0.6), yy, 1.02), (0.7, 0.55, 0.2))
    for _ in range(7):                                              # moss creeping over the plank ends
        t, s = g.rng.uniform(0.05, 0.95), g.rng.choice((-1, 1))
        g.lump("Moss", at(t, s * (W / 2 - 0.1), 0.0).translation, (0.55, g.rng.uniform(0.5, 0.9), 0.13))
    g.finish()


# ------------------------------------------------------------------ paving
def clip(poly, n, c):
    """Keep the part of a polygon where p.n <= c."""
    out = []
    for i, p in enumerate(poly):
        q = poly[(i + 1) % len(poly)]
        dp, dq = p.dot(n) - c, q.dot(n) - c
        if dp <= 0:
            out.append(p)
        if (dp < 0 < dq) or (dq < 0 < dp):
            out.append(p + (q - p) * (dp / (dp - dq)))
    return out


FLAGS = ("Stone", "Stone", "StoneLight", "StoneLight", "StoneDark")


def path_tile(name, seed, offset):
    """Crazy paving that repeats along Y, so tiles lock together without a straight seam."""
    g = Group(name, seed, offset)
    W, L, gap = PATH_W - 0.7, TILE_L, 0.2
    pts, tries = [], 0
    while tries < 4000:
        tries += 1
        p = Vector((g.rng.uniform(-W / 2 + 0.7, W / 2 - 0.7), g.rng.uniform(-L / 2, L / 2)))
        if all(min((p - q - Vector((0, k * L))).length for k in (-1, 0, 1)) > 1.95 for q in pts):
            pts.append(p)
    every = [q + Vector((0, k * L)) for q in pts for k in (-1, 0, 1)]
    for p in pts:
        poly = [Vector(v) for v in ((-W / 2, p.y - 4), (W / 2, p.y - 4), (W / 2, p.y + 4), (-W / 2, p.y + 4))]
        for q in every:
            d = q - p
            if 1e-4 < d.length < 8:
                n = d.normalized()
                poly = clip(poly, n, (p + d / 2).dot(n) - gap / 2)
        if len(poly) >= 3:
            g.slab(g.rng.choice(FLAGS), poly, 0.1, 0.3 + g.rng.uniform(-0.02, 0.05))
    g.finish()


def round_paving(name, seed, offset, r0, r1, dark):
    """Rings of wedge stones from r0 to r1. `dark`: ring numbers laid in one dark tone."""
    g = Group(name, seed, offset)
    n = max(1, round((r1 - r0) / 2.6))
    gap = 0.2
    for k in range(n):
        a0, a1 = r0 + (r1 - r0) * k / n + gap / 2, r0 + (r1 - r0) * (k + 1) / n - gap / 2
        mid = (a0 + a1) / 2
        count = max(6, round(math.tau * mid / (2.0 if k in dark else 3.1)))
        cuts = [(i + (0 if k in dark else g.rng.uniform(-0.2, 0.2))) / count * math.tau + k * 0.37 for i in range(count)]
        for i in range(count):
            u, v = cuts[i], cuts[(i + 1) % count] + (math.tau if i == count - 1 else 0)
            poly = []
            for rr, seq in ((a0, (0, 0.5, 1)), (a1, (1, 0.5, 0))):
                e = gap / 2 / max(rr, 0.5)
                for s in seq:
                    a = (u + e) + (v - u - 2 * e) * s
                    poly.append((math.cos(a) * rr, math.sin(a) * rr))
            g.slab("StoneDark" if k in dark else g.rng.choice(("Stone", "StoneLight", "StoneLight")), poly, 0.1, 0.3 + g.rng.uniform(-0.02, 0.04))
    if r0 < 3:                                                      # round stone in the middle
        g.slab("StoneDark", [(math.cos(i / 14 * math.tau) * (r0 - gap / 2), math.sin(i / 14 * math.tau) * (r0 - gap / 2)) for i in range(14)], 0.1, 0.34)
    g.finish()


def edge_stones():
    for i in range(5):
        g = Group(f"Edge{i + 1}", 40 + i, (60 + i * 3, 24, 0))
        g.rock("Stone", (0, 0, 0.3), (g.rng.uniform(1.7, 2.2), g.rng.uniform(1.0, 1.25), g.rng.uniform(0.95, 1.25)), 0, 0.14)
        g.finish()


# ------------------------------------------------------------------ crystal fountain
def fountain():
    g = Group("Fountain", 21, (0, 50, 0))
    RR = FOUNTAIN_R
    for k in range(24):                                             # low step of worn blocks
        a = (k + 0.5) / 24 * math.tau
        g.rock(("StoneDark", "Stone")[k % 2], (math.cos(a) * (RR - 0.2), math.sin(a) * (RR - 0.2), 0.35), (2.05, 1.9, 0.9), a + math.pi / 2, 0.05)
    for k in range(16):                                             # basin wall
        a = k / 16 * math.tau
        g.rock(("Stone", "StoneLight")[k % 2], (math.cos(a) * (RR - 1.6), math.sin(a) * (RR - 1.6), 1.3), (2.6, 1.3, 2.0), a + math.pi / 2, 0.04)
        if k % 4 == 0:                                              # four small pillars carrying shards
            p = Vector((math.cos(a) * (RR - 1.5), math.sin(a) * (RR - 1.5), 0))
            g.box("StoneDark", T(p.x, p.y, 1.75) @ R(a, "Z"), (1.7, 1.7, 3.3), 0.16)
            g.box("Gold", T(p.x, p.y, 3.45) @ R(a, "Z"), (1.95, 1.95, 0.3), 0.07)
            g.crystal("Shard", (p.x, p.y, 3.5), 0.55, 2.5, 0.0, a)
            for s in (-1, 1):
                g.crystal("Shard", (p.x, p.y, 3.45), 0.32, 1.45, s * 0.5, a + math.pi / 2)
    g.cone("Water", T(0, 0, 1.5), RR - 2.1, RR - 2.1, 0.5, 32)
    # rock island in the water, crystals growing out of it
    g.lump("StoneDark", (0, 0, 1.7), (3.5, 3.4, 1.7), 0.1)
    g.lump("Stone", (0.3, -0.2, 2.7), (2.4, 2.3, 1.5), 0.12)
    g.lump("Moss", (-1.7, 1.0, 2.9), (0.9, 0.8, 0.3))
    g.lump("Moss", (1.9, 1.3, 2.6), (0.8, 0.7, 0.3))
    for i in range(9):
        a = i / 9 * math.tau + g.rng.uniform(-0.15, 0.15)
        d, big = g.rng.uniform(1.4, 2.3), i % 3 == 0
        g.crystal("Shard" if i % 2 else "Gem", (math.cos(a) * d, math.sin(a) * d, 2.4), 0.62 if big else 0.42,
                  g.rng.uniform(3.6, 4.4) if big else g.rng.uniform(1.9, 2.8), -g.rng.uniform(0.35, 0.6), a - math.pi / 2)
    # the big cut gem, floating: crown, girdle and a long point
    n, cz = 8, 11.0
    rings = [(1.25, 3.7), (2.75, 2.2), (3.1, 1.1), (1.75, -2.2)]    # radius, height above the centre
    tip = Vector((0, 0, cz - 5.6))
    P = [[Vector((math.cos((i + (k % 2) * 0.5) / n * math.tau) * r, math.sin((i + (k % 2) * 0.5) / n * math.tau) * r, cz + z)) for i in range(n)] for k, (r, z) in enumerate(rings)]
    tones = ("GemLight", "GemMid", "GemDark")

    def tri(role, *vs):
        bm = g.bm(role)
        c = sum(vs, Vector()) / len(vs) - Vector((0, 0, cz))
        nrm = (vs[1] - vs[0]).cross(vs[2] - vs[0])
        if nrm.dot(c) < 0:
            vs = vs[::-1]
        bm.faces.new([bm.verts.new(v) for v in vs])

    tri("GemLight", *P[0])
    for k in range(3):
        for i in range(n):
            j = (i + 1) % n
            lo, hi = P[k + 1], P[k]
            if k % 2 == 0:
                tri(tones[(i + k) % 3], hi[i], hi[j], lo[i])
                tri(tones[(i + k + 1) % 3], lo[i], lo[j], hi[j])
            else:
                tri(tones[(i + k) % 3], hi[i], hi[j], lo[j])
                tri(tones[(i + k + 2) % 3], lo[i], lo[j], hi[i])
    for i in range(n):
        tri(tones[i % 3], P[3][i], P[3][(i + 1) % n], tip)
    # two gold rings round it
    for tilt, spin, r in ((0.32, 0.3, 4.5), (-0.38, 1.9, 5.15)):
        m = T(0, 0, cz + 0.3) @ R(spin, "Z") @ R(tilt, "X")
        g.ring("Gold", m, r, 0.17, 36, 6)
        for k in range(4):
            a = k / 4 * math.tau
            g.crystal("Gem" if tilt > 0 else "Shard", m @ Vector((math.cos(a) * r, math.sin(a) * r, -0.55)), 0.3, 1.1)
    g.finish()


lantern()
bridge()
path_tile("PathTile1", 3, (46, 0, 0))
path_tile("PathTile2", 14, (58, 0, 0))
round_paving("PlazaBig", 7, (0, 50, 0), FOUNTAIN_R + 0.7, PLAZA_R - 0.4, (1, 4))
round_paving("PlazaSmall", 8, (50, 50, 0), 1.6, SMALL_R - 0.4, (1, 3))
edge_stones()
fountain()
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=argv[0], export_format="GLB", use_selection=True, export_yup=True)

s = bpy.context.scene
for o in list(s.objects):
    if o.name.endswith("_Ref"):
        o.hide_render = True
bpy.ops.mesh.primitive_plane_add(size=300, location=(0, 0, 0.02))
bpy.context.object.data.materials.append(MATS["Moss"])
w = bpy.data.worlds.new("w")
s.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.4, 0.6, 0.9, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = 0.6
sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN"))
sun.data.energy = 2.6
sun.rotation_euler = (0.7, 0.4, 0.3)
cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
for o in (sun, cam):
    s.collection.objects.link(o)
s.camera = cam
s.render.engine = "BLENDER_EEVEE"
s.render.resolution_x, s.render.resolution_y = 1100, 750
s.view_settings.view_transform = "Standard"
for i, (p, t) in enumerate((((9, -9, 8), (0, -1, 5)), ((49, 22, 13), (30, 0, 1)), ((52, -20, 16), (53, 0, 0)), ((20, 24, 17), (0, 50, 5)))):
    cam.location = p
    cam.rotation_euler = (Vector(t) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
    s.render.filepath = argv[1].replace(".png", f"_{i + 1}.png")
    bpy.ops.render.render(write_still=True)
