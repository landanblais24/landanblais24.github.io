# Shared modelling helpers for lobby_castle.py and lobby_shops.py (stone blocks, tiled roofs,
# windows, banners, crystals, export and preview). Importing it clears the Blender scene.
import bpy, bmesh, math, random, sys
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)

COLORS = {"Stone": "9A93AE", "StoneLight": "B4ADC6", "StoneDark": "7A728F", "Mortar": "5F5874", "Roof": "6B3FC0", "RoofLight": "8155D6",
          "RoofDark": "4F2C96", "Gold": "F0BE33", "Banner": "5B34B0", "Window": "E2A8FF", "Glow": "FFD27A", "Iron": "4A4C58", "Moss": "6FBF45",
          "GemLight": "B9F4FF", "GemMid": "5FD4F7", "GemDark": "2E9BDD", "ShardLight": "D9B8FF", "ShardMid": "A874F0", "ShardDark": "7A48C8",
          "Swirl": "5AAAFF", "Spiral": "D8F2FF", "Ref": "FF0000",
          "Wood": "86603F", "WoodLight": "A9824F", "WoodDark": "5E412B", "Grain": "4A3120", "Rope": "CDB684", "Red": "D8433B", "Cream": "F6EBDD",
          "Pink": "F46FAE", "Green": "7FD35A", "Silver": "C4CCD8", "Bronze": "C98248", "Slate": "39405F", "Blue": "3563C9", "Parchment": "E8D5A8",
          "PortalDeep": "2A0F63", "PortalMid": "5722C0", "PortalBright": "8437EE", "PortalCore": "B463FF", "Rim": "DDAEFF", "Rune": "C98CFF",
          "VortexA": "E3BDFF", "VortexB": "A04DFF"}


def lin(h):
    return tuple(((int(h[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (0, 2, 4)) + (1,)


MATS = {}
for k, h in COLORS.items():
    m = bpy.data.materials.new(k)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin(h)
    b.inputs["Roughness"].default_value = 0.8
    if k in ("Glow", "Window", "Swirl", "Spiral", "PortalMid", "PortalBright", "PortalCore", "Rim", "Rune", "VortexA", "VortexB"):
        b.inputs["Emission Color"].default_value = lin(h)
        b.inputs["Emission Strength"].default_value = 0.8
    MATS[k] = m

I = Matrix.Identity(4)
T = lambda x, y, z: Matrix.Translation((x, y, z))
R = lambda a, ax: Matrix.Rotation(a, 4, ax)
UP = Vector((0, 0, 1))


def plane(x, y, ang, z=0.0):
    """Wall surface through (x, y) facing `ang` (radians, -pi/2 = front). f(u, v, d): along, up, outwards."""
    n, u = Vector((math.cos(ang), math.sin(ang), 0)), Vector((-math.sin(ang), math.cos(ang), 0))
    o = Vector((x, y, z))
    return lambda a, v, d: o + u * a + UP * v + n * d


def drum(x, y, r, z=0.0):
    """Round tower surface; u runs along the circumference."""
    def f(a, v, d):
        t = a / r
        return Vector((x + math.cos(t) * (r + d), y + math.sin(t) * (r + d), z + v))
    return f


FRONT, BACK, LEFT, RIGHT = -math.pi / 2, math.pi / 2, math.pi, 0.0


class Group:
    def __init__(self, name, seed):
        self.name, self.rng, self.bms = name, random.Random(seed), {}
        self.box("Ref", I, (0.2, 0.2, 0.2), 0)

    def bm(self, role):
        return self.bms.setdefault(role, bmesh.new())

    def add(self, role, tmp, mat=I):
        tmp.transform(mat)
        bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        me = bpy.data.meshes.new("t")
        tmp.to_mesh(me)
        self.bm(role).from_mesh(me)
        bpy.data.meshes.remove(me)
        tmp.free()

    def face(self, role, pts, away):
        """One face whose normal points away from the point `away`."""
        c = sum(pts, Vector()) / len(pts)
        n = Vector()
        for i in range(len(pts)):
            n += (pts[i] - c).cross(pts[(i + 1) % len(pts)] - c)
        if n.dot(c - away) < 0:
            pts = pts[::-1]
        bm = self.bm(role)
        bm.faces.new([bm.verts.new(p) for p in pts])

    def box(self, role, mat, size, bevel=0.1, taper=1.0):
        t = bmesh.new()
        bmesh.ops.create_cube(t, size=1)
        for v in t.verts:
            k = taper if v.co.z > 0 else 1
            v.co = Vector((v.co.x * size[0] * k, v.co.y * size[1] * k, v.co.z * size[2]))
        if bevel:
            bmesh.ops.bevel(t, geom=list(t.edges), offset=bevel, segments=1, affect="EDGES")
        self.add(role, t, mat)

    def cone(self, role, mat, r1, r2, h, n=12):
        t = bmesh.new()
        bmesh.ops.create_cone(t, cap_ends=True, segments=n, radius1=r1, radius2=r2, depth=h)
        self.add(role, t, mat)

    def lump(self, role, pos, size, rough=0.14, mat=None):
        t = bmesh.new()
        bmesh.ops.create_icosphere(t, subdivisions=1, radius=1)
        for v in t.verts:
            v.co = Vector([v.co[i] * size[i] * (1 + self.rng.uniform(-rough, rough)) for i in range(3)])
        self.add(role, t, T(*pos) @ (mat or R(self.rng.uniform(0, 6), "Z")))

    def tube(self, role, pts, r, n=6):
        t = bmesh.new()
        rings = []
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            a = d.cross(UP)
            a = a.normalized() if a.length > 1e-3 else Vector((1, 0, 0))
            b = d.cross(a)
            rings.append([t.verts.new(p + (a * math.cos(k / n * math.tau) + b * math.sin(k / n * math.tau)) * r) for k in range(n)])
        for u, v in zip(rings[:-1], rings[1:]):
            for k in range(n):
                t.faces.new((u[k], u[(k + 1) % n], v[(k + 1) % n], v[k]))
        t.faces.new(rings[0])
        t.faces.new(rings[-1])
        self.add(role, t)

    def prism(self, role, f, poly, d0, d1, lip=0.12):
        """Outline on a wall surface, pushed out from d0 to d1 with a worn front edge (no back)."""
        cu, cv = sum(p[0] for p in poly) / len(poly), sum(p[1] for p in poly) / len(poly)
        def ring(d, k):
            out = []
            for u, v in poly:
                ln = math.hypot(u - cu, v - cv)
                s = max(0.4, 1 - k / max(ln, 0.01))
                out.append(f(cu + (u - cu) * s, cv + (v - cv) * s, d))
            return out
        a, b, t = ring(d0, 0), ring(d1 - lip, 0), ring(d1, lip * 1.3)
        inside = f(cu, cv, d0 - 0.5)
        n = len(poly)
        for u, v in ((a, b), (b, t)) if lip else ((a, t),):
            for i in range(n):
                self.face(role, [u[i], u[(i + 1) % n], v[(i + 1) % n], v[i]], inside)
        self.face(role, t, inside)

    def tone(self):
        return self.rng.choice(("Stone", "Stone", "Stone", "StoneLight", "StoneLight", "StoneDark"))

    def masonry(self, f, u0, u1, h, bw=3.6, bh=2.2, wrap=False, top=None):
        """Running-bond blocks over a wall surface from v = 0 to h. `top(u)` cuts them off (gables)."""
        rows = max(1, round(h / bh))
        bh = h / rows
        g = 0.09
        n = max(1, round((u1 - u0) / bw))
        w = (u1 - u0) / n
        for r in range(rows):
            cuts = [u0 + w * (i + (0.5 if r % 2 else 0)) for i in range(n + 1)]
            cuts = [c + self.rng.uniform(-0.12, 0.12) * w for c in cuts]
            if wrap:
                cuts[-1] = cuts[0] + (u1 - u0)
            else:
                cuts = [u0] + [c for c in cuts if u0 + 0.6 < c < u1 - 0.6] + [u1]
            for a, b in zip(cuts[:-1], cuts[1:]):
                v0, v1 = r * bh, (r + 1) * bh
                if top and v1 > min(top(a), top(b)):
                    continue
                out = 0.26 + self.rng.choice((0, 0, 0.05, 0.16))
                x0, x1, y0, y1 = a + g, b - g, v0 + g, v1 - g
                e = 0.14
                back = [f(x0, y0, 0), f(x1, y0, 0), f(x1, y1, 0), f(x0, y1, 0)]
                fr = [f(x0 + e, y0 + e, out), f(x1 - e, y0 + e, out), f(x1 - e, y1 - e, out), f(x0 + e, y1 - e, out)]
                c = f((x0 + x1) / 2, (y0 + y1) / 2, -0.5)
                role = self.tone()
                self.face(role, fr, c)
                for i in range(4):
                    self.face(role, [back[i], back[(i + 1) % 4], fr[(i + 1) % 4], fr[i]], c)

    def crystal(self, tone, pos, r, h, tilt=0.0, rz=0.0, n=6):
        mat = T(*pos) @ R(rz, "Z") @ R(tilt, "X")
        sh = h * 0.68
        tip, mid = mat @ Vector((r * 0.12, 0, h)), mat @ Vector((0, 0, h * 0.4))
        roles = [tone + s for s in ("Light", "Mid", "Dark", "Mid", "Light", "Dark")]
        rad = [r * self.rng.uniform(0.85, 1.1) for _ in range(n)]
        pt = lambda i, k, z: mat @ Vector((math.cos(i / n * math.tau) * rad[i % n] * k, math.sin(i / n * math.tau) * rad[i % n] * k, z))
        for i in range(n):
            self.face(roles[i], [pt(i, 0.75, 0), pt(i + 1, 0.75, 0), pt(i + 1, 1, sh), pt(i, 1, sh)], mid)
            self.face(roles[(i + 1) % n], [pt(i, 1, sh), pt(i + 1, 1, sh), tip], mid)

    def tiles(self, bl, br, tl, tr, inside, step=1.7, tw=2.0):
        """Overlapping roof tiles over a sloping four-cornered (or three-cornered) patch."""
        rows = max(2, round(((tl + tr) / 2 - (bl + br) / 2).length / step))
        nrm = (br - bl).cross(tl - bl).normalized()
        if nrm.dot((bl + br) / 2 - inside) < 0:
            nrm = -nrm
        P = lambda s, t: bl.lerp(br, s).lerp(tl.lerp(tr, s), t)
        self.face("RoofDark", [bl, br, tr, tl] if (tl - tr).length > 0.01 else [bl, br, tl], inside)
        for r in range(rows):
            t0, t1 = r / rows, (r + 1) / rows
            n = max(1, round((P(1, t0) - P(0, t0)).length / tw))
            cuts = [0] + [(i + (0.5 if r % 2 else 0)) / n for i in range(n) if 0.02 < (i + (0.5 if r % 2 else 0)) / n < 0.98] + [1]
            for a, b in zip(cuts[:-1], cuts[1:]):
                e = 0.06 / max((br - bl).length, 1)
                lift = 0.34 + self.rng.uniform(-0.04, 0.08)
                q = [P(a + e, t0) + nrm * lift, P(b - e, t0) + nrm * lift, P(b - e, t1) + nrm * 0.08, P(a + e, t1) + nrm * 0.08]
                if (q[2] - q[3]).length < 0.05:
                    q = q[:3]
                role = self.rng.choice(("Roof", "Roof", "RoofLight", "RoofDark"))
                self.face(role, q, inside)
                self.face(role, [P(a + e, t0), P(b - e, t0), q[1], q[0]], P((a + b) / 2, t1))

    def spire(self, x, y, z, r, h, n=10, flag=False):
        """Tiled witch-hat roof with a gold ball on top."""
        rows = max(5, round(h / 1.9))
        prof = lambda t: r * ((1 - t) ** 1.18 * 0.93 + 0.07 * (1 - t) ** 5) + 0.05
        P = lambda i, t, d: Vector((x + math.cos(i / n * math.tau) * (prof(t) + d), y + math.sin(i / n * math.tau) * (prof(t) + d), z + t * h))
        for k in range(rows):
            t0, t1 = k / rows, (k + 1) / rows
            c = Vector((x, y, z + t0 * h))
            for i in range(n):
                a, b = i + (k % 2) * 0.5, i + (k % 2) * 0.5 + 1
                role = self.rng.choice(("Roof", "Roof", "Roof", "RoofLight", "RoofDark"))
                q = [P(a, t0, 0.32), P(b, t0, 0.32), P(b, t1, 0), P(a, t1, 0)]
                self.face(role, q, c)
                self.face(role, [P(a, t0, -0.3), P(b, t0, -0.3), q[1], q[0]], c + UP * 3)
        self.cone("RoofDark", T(x, y, z - 0.25), r * 0.85, r + 0.1, 0.5, n)
        top = z + h
        self.cone("Gold", T(x, y, top - 0.3), 0.5, 0.3, 0.7, 8)
        self.lump("Gold", (x, y, top + 0.6), (0.75, 0.75, 0.75), 0)
        self.cone("Gold", T(x, y, top + 2.0), 0.22, 0.02, 2.0, 6)
        if flag:
            self.cone("Gold", T(x, y, top + 3.4), 0.14, 0.12, 5.5, 6)
            f = plane(x, y, FRONT, top + 3.2)
            self.prism("Banner", f, [(0.1, 0), (4.6, 0.5), (3.3, 1.4), (4.6, 2.4), (0.1, 2.8)], -0.1, 0.1, 0)
            self.prism("Banner", plane(x, y, BACK, top + 3.2), [(-0.1, 0), (-4.6, 0.5), (-3.3, 1.4), (-4.6, 2.4), (-0.1, 2.8)], -0.1, 0.1, 0)

    def finish(self):
        total = 0
        for role, bm in self.bms.items():
            me = bpy.data.meshes.new(f"{self.name}_{role}")
            bm.to_mesh(me)
            bm.free()
            me.materials.append(MATS[role])
            o = bpy.data.objects.new(me.name, me)
            bpy.context.scene.collection.objects.link(o)
            n = sum(len(p.vertices) - 2 for p in me.polygons)
            total += n
            if n > 9000:
                print("BIG", me.name, n)
        print("TRIS", self.name, total, "meshes", len(self.bms))


# ------------------------------------------------------------------ building pieces
def arch_stones(g, f, cu, w, spring, thick, d0, d1, n, roles, v0=0.0, course=2.2):
    """Stones up both sides of an opening and round its half-circle top."""
    r = w / 2
    rows = max(1, round(spring / course))
    for s in (-1, 1):
        for k in range(rows):
            t = thick + (0.55 if k % 2 == 0 else 0) * min(1, thick / 2)
            a, b = v0 + spring * k / rows + 0.05, v0 + spring * (k + 1) / rows - 0.05
            us = sorted((cu + s * r, cu + s * (r + t)))
            g.prism(roles[k % len(roles)], f, [(us[0], a), (us[1], a), (us[1], b), (us[0], b)], d0, d1)
    for i in range(n):
        a0, a1 = math.pi * i / n + 0.012, math.pi * (i + 1) / n - 0.012
        key = i == n // 2
        t = thick + (0.9 * min(1, thick / 2) if key else (0.35 if i % 2 else 0) * min(1, thick / 2))
        poly = [(cu + math.cos(a) * q, v0 + spring + math.sin(a) * q) for a, q in ((a0, r), (a0, r + t), (a1, r + t), (a1, r))]
        g.prism("StoneLight" if key else roles[i % len(roles)], f, poly, d0, d1 + (0.35 if key else 0))


def arch_poly(cu, v0, w, spring, n=10):
    r = w / 2
    return [(cu - r, v0), (cu + r, v0)] + [(cu + math.cos(math.pi * i / n) * r, v0 + spring + math.sin(math.pi * i / n) * r) for i in range(n + 1)]


def window(g, f, u, v, w=2.0, h=3.4):
    g.prism("Window", f, arch_poly(u, v, w, h, 6), 0.0, 0.42, 0)
    arch_stones(g, f, u, w, h, 0.6, 0.0, 0.8, 5, ("StoneDark", "Stone"), v, 1.2)
    g.prism("StoneLight", f, [(u - w / 2 - 0.9, v - 0.6), (u + w / 2 + 0.9, v - 0.6), (u + w / 2 + 0.9, v), (u - w / 2 - 0.9, v)], 0, 1.05)
    g.prism("Iron", f, [(u - 0.12, v), (u + 0.12, v), (u + 0.12, v + h + w / 2), (u - 0.12, v + h + w / 2)], 0.4, 0.56, 0)
    g.prism("Iron", f, [(u - w / 2, v + h * 0.55), (u + w / 2, v + h * 0.55), (u + w / 2, v + h * 0.55 + 0.24), (u - w / 2, v + h * 0.55 + 0.24)], 0.4, 0.56, 0)


def battlement(g, f, u0, u1, z, deep=1.4):
    """Corbels, ledge and merlons along the top edge of a wall surface."""
    n = max(2, round((u1 - u0) / 2.6))
    for i in range(n):
        u = u0 + (i + 0.5) / n * (u1 - u0)
        g.prism("StoneDark", f, [(u - 0.5, z - 1.7), (u + 0.5, z - 1.7), (u + 0.5, z), (u - 0.5, z)], 0, 1.0)
    m = max(2, round((u1 - u0 + 1.8) / 4))
    step = (u1 - u0 + 1.8 - 2.3) / (m - 1)
    for i in range(m):
        u = u0 - 0.9 + 1.15 + i * step
        c = f(u, z + 2.05, 0.9 - deep / 2)
        n0 = f(u, 0, 1) - f(u, 0, 0)
        rot = R(math.atan2(n0.y, n0.x) + math.pi / 2, "Z")
        g.box(("Stone", "StoneLight")[i % 2], T(*c) @ rot, (2.3, deep, 2.3), 0.16)
        g.box("StoneDark", T(c.x, c.y, z + 3.35) @ rot, (2.6, deep + 0.3, 0.42), 0.1)


def block_tower(g, x0, x1, y0, y1, h, sides, crown=True, crown_sides=None):
    """Square stone building: dark core, blocks on the given sides, corner stones, plinth, battlements."""
    cx, cy, w, d = (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0
    g.box("Mortar", T(cx, cy, h / 2), (w, d, h), 0)
    faces = {FRONT: (plane(cx, y0, FRONT), w), BACK: (plane(cx, y1, BACK), w), LEFT: (plane(x0, cy, LEFT), d), RIGHT: (plane(x1, cy, RIGHT), d)}
    for s in sides:
        f, ln = faces[s]
        g.masonry(f, -ln / 2, ln / 2, h)
        g.prism("StoneDark", f, [(-ln / 2 - 0.6, 0), (ln / 2 + 0.6, 0), (ln / 2 + 0.6, 1.5), (-ln / 2 - 0.6, 1.5)], 0, 0.75, 0.2)
    k, z = 0, 1.5
    while z < h - 1:                                                # long-and-short corner stones
        hh = min(1.95, h - z)
        for sx, x in ((-1, x0), (1, x1)):
            for sy, y in ((-1, y0), (1, y1)):
                a, b = (2.5, 1.6) if k % 2 else (1.6, 2.5)
                g.box("StoneLight" if k % 2 else "Stone", T(x - sx * (a / 2 - 0.45), y - sy * (b / 2 - 0.45), z + hh / 2), (a, b, hh - 0.12), 0.12)
        z += hh
        k += 1
    if crown:
        g.box("StoneDark", T(cx, cy, h + 0.45), (w + 1.8, d + 1.8, 0.9), 0.14)
        for s in crown_sides or (FRONT, BACK, LEFT, RIGHT):
            f, ln = faces[s]
            battlement(g, f, -ln / 2, ln / 2, h)


def round_tower(g, x, y, r, h, sp, z0=0.0, windows=(), flag=False):
    n = max(8, round(math.tau * r / 3.2))
    g.cone("Mortar", T(x, y, z0 + (h - z0) / 2), r * 0.965, r * 0.965, h - z0, 20)
    f = drum(x, y, r, z0)
    g.masonry(f, 0, math.tau * r, h - z0, math.tau * r / n, 2.2, True)
    if z0 == 0:
        g.cone("StoneDark", T(x, y, 0.9), r + 0.95, r + 0.6, 1.8, 16)
    g.cone("StoneDark", T(x, y, h - 1.0), r + 0.2, r + 1.1, 1.4, 16)
    g.cone("StoneLight", T(x, y, h + 0.1), r + 1.15, r + 1.15, 0.8, 16)
    band = z0 + (h - z0) * 0.62
    g.cone("StoneDark", T(x, y, band), r + 0.6, r + 0.6, 0.8, 16)
    for ang, v in windows:
        window(g, plane(x + math.cos(ang) * r * 0.985, y + math.sin(ang) * r * 0.985, ang), 0, v, 1.7, 2.8)
    g.spire(x, y, h + 0.5, r + 1.6, sp, 10 if r < 6 else 14, flag)


def ivy(g, f, u, v0, v1, spread):
    v = v0
    while v < v1:
        k = 1 - 0.6 * (v - v0) / (v1 - v0)
        for _ in range(2):
            p = f(u + g.rng.uniform(-spread, spread) * k, v + g.rng.uniform(-0.4, 0.4), 0.3)
            g.lump("Moss", p, (g.rng.uniform(0.7, 1.15) * k + 0.2, 0.45, g.rng.uniform(0.6, 1.0) * k + 0.2), 0.2, I if abs(f(0, 0, 1).x - f(0, 0, 0).x) < 0.5 else R(math.pi / 2, "Z"))
        v += 1.15


def banner(g, f, u, top, w, h):
    g.prism("Gold", f, [(u - w / 2 - 0.6, top), (u + w / 2 + 0.6, top), (u + w / 2 + 0.6, top + 0.5), (u - w / 2 - 0.6, top + 0.5)], 0.3, 1.0, 0.1)
    shape = lambda k: [(u - w / 2 + k, top - h + k * 1.2), (u, top - h - w * 0.45 + k * 1.6), (u + w / 2 - k, top - h + k * 1.2), (u + w / 2 - k, top - k), (u - w / 2 + k, top - k)]
    g.prism("Gold", f, shape(0), 0.4, 0.65, 0)
    g.prism("Banner", f, shape(0.4), 0.4, 0.74, 0)
    c = top - h * 0.52                                              # four-pointed star
    star = [(u + math.sin(i / 8 * math.tau) * q, c + math.cos(i / 8 * math.tau) * q * 1.35) for i, q in enumerate((w * 0.33, w * 0.1) * 4)]
    for i in range(8):
        g.prism("Gold", f, [(u, c), star[i], star[(i + 1) % 8]], 0.6, 0.88, 0)


def wall_lamp(g, f, u, v):
    """Iron bracket with a small glowing lantern."""
    a, b = f(u, v + 1.5, 0.2), f(u, v + 1.5, 1.6)
    g.tube("Iron", [a, b], 0.13)
    c = f(u, v, 1.6)
    g.cone("Iron", T(c.x, c.y, v + 1.2), 0.85, 0.12, 0.7, 4)
    g.box("Glow", T(c.x, c.y, v + 0.2), (0.85, 0.85, 1.3), 0.12)
    for s in ((-1, -1), (-1, 1), (1, -1), (1, 1)):
        g.box("Iron", T(c.x + s[0] * 0.46, c.y + s[1] * 0.46, v + 0.2), (0.14, 0.14, 1.4), 0)
    g.box("Iron", T(c.x, c.y, v - 0.55), (1.2, 1.2, 0.2), 0.04)


def gem(g, x, y, cz, k):
    n = 8
    rings = [(1.25, 3.7), (2.75, 2.2), (3.1, 1.1), (1.75, -2.2)]
    c0, tip = Vector((x, y, cz)), Vector((x, y, cz - 5.6 * k))
    P = [[Vector((x + math.cos((i + (q % 2) * 0.5) / n * math.tau) * r * k, y + math.sin((i + (q % 2) * 0.5) / n * math.tau) * r * k, cz + z * k)) for i in range(n)] for q, (r, z) in enumerate(rings)]
    tones = ("GemLight", "GemMid", "GemDark")
    g.face("GemLight", P[0], c0)
    for q in range(3):
        for i in range(n):
            j = (i + 1) % n
            lo, hi = P[q + 1], P[q]
            if q % 2 == 0:
                g.face(tones[(i + q) % 3], [hi[i], hi[j], lo[i]], c0)
                g.face(tones[(i + q + 1) % 3], [lo[i], lo[j], hi[j]], c0)
            else:
                g.face(tones[(i + q) % 3], [hi[i], hi[j], lo[j]], c0)
                g.face(tones[(i + q + 2) % 3], [lo[i], lo[j], hi[i]], c0)
    for i in range(n):
        g.face(tones[i % 3], [P[3][i], P[3][(i + 1) % n], tip], c0)


def export(path):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True)


def preview(path, shots):
    """Render one picture per (camera position, look-at) pair."""
    s = bpy.context.scene
    w = bpy.data.worlds.new("w")
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.4, 0.6, 0.9, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.6
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN"))
    sun.data.energy = 2.6
    sun.rotation_euler = (0.75, 0.35, 0.3)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    cam.data.clip_end = 1000
    for o in (sun, cam):
        s.collection.objects.link(o)
    s.camera = cam
    s.render.engine = "BLENDER_EEVEE"
    s.render.resolution_x, s.render.resolution_y = 1200, 850
    s.view_settings.view_transform = "Standard"
    for i, (p, t) in enumerate(shots):
        cam.location = p
        cam.rotation_euler = (Vector(t) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
        s.render.filepath = path.replace(".png", f"_{i + 1}.png")
        bpy.ops.render.render(write_still=True)
