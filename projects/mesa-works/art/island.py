from kit import *
PLATES = [14, 20, 28, 36, 48, 60, 80, 100]
GRASS = ["#7cc653", "#6fbb4c", "#8bd05c", "#69b34a"]; ROCK = ["#8f8076", "#7d7069", "#a0917f", "#6d625f"]; DIRT = ["#9a6b45", "#87593a"]

def nz(x, y, z=0.0, s=1.0): return noise.noise(Vector((x * s + 11.3, y * s - 4.7, z)))

def tree(o, x, y, z, k, rnd):
    kind = rnd.random(); top = lambda c, f: 0.72 + 0.4 * max(0, f.normal.z)
    o.cyl(0.11 * k, 0.07 * k, 0.9 * k, (x, y, z + 0.4 * k), "#8a5a3a", "M_Nature", 6)
    if kind < 0.42: # pine
        for i, (r, h) in enumerate(((0.62, 0.8), (0.48, 0.7), (0.32, 0.6))): o.cyl(r * k, 0.02, h * k, (x, y, z + (0.85 + i * 0.42) * k), ["#3f8f55", "#4a9f5c", "#57ae66"][i], "M_Nature", 7, rot=(0, 0, rnd.random() * 3))
    else:
        col = rnd.choice(["#5fb04a", "#74bf4f", "#4fa24c"]) if kind < 0.86 else "#f4a6c4"
        for dx, dy, dz, r in ((0, 0, 1.2, 0.52), (0.3, 0.12, 1.0, 0.36), (-0.27, -0.16, 1.05, 0.38)): o.lump(r * k, (x + dx * k, y + dy * k, z + dz * k), col, "M_Nature", 1, 0.35, (1, 1, 0.85), rnd.random() * 9, top)

# n = base plate size (or 0 for a small island far away with radius rad)
def island(name, n, rad, seed, water=False):
    rnd = random.Random(seed); o = Obj(name, False, True); half = n / 2
    a0 = half * 1.13 + 1.9 if n else rad
    def R(t):
        c, s = abs(math.cos(t)), abs(math.sin(t))
        base = a0 / (c ** 6 + s ** 6) ** (1 / 6) if n else a0
        w = (0.9 + 0.035 * n) if n else rad * 0.3
        return base + w * (0.5 + 0.5 * nz(math.cos(t) * 2.1, math.sin(t) * 2.1, seed)) + w * 0.35 * nz(math.cos(t) * 6, math.sin(t) * 6, seed + 5)
    seg = int(44 + n * 1.5) if n else 26; depth = 5 + n * 0.42 if n else rad * 1.25
    out = lambda x, y: max(abs(x), abs(y)) - half if n else 9
    def topz(x, y):
        d = min(1, max(0, (out(x, y) - 0.7) / 2)); return -0.42 + d * (0.17 + 0.17 * nz(x, y, seed, 0.6)) if n else 0.4 * nz(x, y, seed, 0.3)
    t = bmesh.new(); rows = []; kinds = []
    def ring(f): rows.append([t.verts.new(f(i * math.tau / seg)) for i in range(seg)])
    def top(k): return lambda q: (lambda x, y: (x, y, topz(x, y)))(R(q) * k * math.cos(q), R(q) * k * math.sin(q))
    def low(dr, dz, jz=0.0):
        def f(q):
            r = R(q) + dr; x, y = r * math.cos(q), r * math.sin(q); return (x, y, topz(x, y) - dz - jz * abs(nz(x * 1.9, y * 1.9, seed + 2)))
        return f
    def under(k):
        def f(q):
            r = (R(q) - 0.5) * k; j = 0.16 * nz(math.cos(q) * 5 * k, math.sin(q) * 5 * k, seed + k * 9); x, y = r * (1 + j) * math.cos(q), r * (1 + j) * math.sin(q)
            sc = 0.32 if not n else max(0.09, 2.4 / n); m = 0.62 + 0.85 * abs(nz(x, y, seed + 3, sc)) + 0.35 * nz(x, y, seed + 4, sc * 2.6)
            return (x, y, -1.7 - depth * (1 - k ** 1.7) * max(0.25, m))
        return f
    for k in ((0.35, 0.72, 0.84, 0.92, 0.97, 1.0) if n else (0.4, 0.75, 1.0)): ring(top(k)); kinds.append("g")
    for q in ((0.12, 0.2, 0.0, "g"), (0.02, 0.42, 0.9, "g"), (-0.3, 0.75, 0.5, "d"), (-0.42, 1.35, 0.4, "d")): ring(low(*q[:3])); kinds.append(q[3])
    for k in ([0.95, 0.88, 0.8, 0.71, 0.61, 0.5, 0.39, 0.28, 0.17, 0.07] if n else [0.9, 0.74, 0.55, 0.36, 0.16]): ring(under(k)); kinds.append("r")
    c0 = t.verts.new((0, 0, topz(0, 0))); c1 = t.verts.new((0, 0, -1.7 - depth * 1.12)); face = {}
    for i in range(seg):
        j = (i + 1) % seg; face[t.faces.new((c0, rows[0][i], rows[0][j]))] = "g"; face[t.faces.new((c1, rows[-1][j], rows[-1][i]))] = "r"
        for a, b, k in zip(rows, rows[1:], kinds[1:]):
            for tri in ((a[i], b[i], b[j]), (a[i], b[j], a[j])): face[t.faces.new(tri)] = k
    t.normal_update()
    groups = {}
    for f, k in face.items(): # group the faces by color so each can be painted
        c = f.calc_center_median()
        col = GRASS[int((nz(c.x, c.y, 3, 0.35) * 0.5 + 0.5) * 3.99)] if k == "g" else DIRT[rnd.random() < 0.4] if k == "d" else ROCK[int(abs(math.sin(c.z * 0.55 + nz(c.x, c.y, 1, 0.2) * 2)) * 2.5 + rnd.random() * 1.2)]
        groups.setdefault(col, []).append(f)
    for col, fs in groups.items():
        s = bmesh.new(); m = {}
        for f in fs: s.faces.new([m.setdefault(v, None) or m.__setitem__(v, s.verts.new(v.co)) or m[v] for v in f.verts])
        s.normal_update(); o.put(s, col, "M_Nature")
    t.free()
    # a spring that pours off the back corner
    ang = math.radians(135); w = None; spot = None
    if water:
        r1 = R(ang); inner = half * 1.4142 if n else rad * 0.3; pr = min(3.2, (r1 - inner) * 0.36); pc = r1 - pr - 0.25; spot = (pc * math.cos(ang), pc * math.sin(ang), pr)
        zt = topz(spot[0], spot[1]) + 0.07; w = Obj(name + "_water", False, False); w.cyl(pr, pr, 0.04, (spot[0], spot[1], zt), "#ffffff", "M_Water", 18)
        for i in range(15):
            a = ang + (i - 7) * 0.37
            if abs(i - 7) > 1: o.lump(0.22 + rnd.random() * 0.16, (spot[0] + (pr + 0.05) * math.cos(a), spot[1] + (pr + 0.05) * math.sin(a), zt), ROCK[i % 4], "M_Nature", 1, 0.5, seed=i)
        t = bmesh.new(); prev = None; d = Vector((math.cos(ang), math.sin(ang), 0)); sd = Vector((-d.y, d.x, 0)); hw = pr * 0.62; start = d * (pc + pr * 0.7); L = 9 + n * 0.3 if n else rad * 1.6
        for i in range(26):
            f = i / 25; fwd = (r1 + 0.35 - (pc + pr * 0.7)) * min(1, f * 6) + f * 1.4; z = zt + 0.02 - max(0, f - 0.12) ** 1.25 * L * 1.15
            row = [t.verts.new(start + d * (fwd + (0.12 if k % 2 else 0)) + sd * hw * (k / 2 - 1) * (1 + f * 0.45) + Vector((0, 0, z))) for k in range(5)]
            if prev:
                for k in range(4): t.faces.new((prev[k], row[k], row[k + 1], prev[k + 1]))
            prev = row
        bmesh.ops.recalc_face_normals(t, faces=t.faces[:]); w.put(t, "#ffffff", "M_Water", shade=lambda c, f: 1.0)
    # plants and stones on the grass around the plate
    count = int(26 + n * 3.4) if n else int(rad * 3); trees = []
    for i in range(count * 6):
        if count <= 0: break
        q = rnd.random() * math.tau; r = R(q) * (rnd.uniform(0.7, 0.96) if n else rnd.uniform(0, 0.85)); x, y = r * math.cos(q), r * math.sin(q)
        if out(x, y) < 0.55 or r > R(q) - 0.5 or (spot and math.hypot(x - spot[0], y - spot[1]) < spot[2] + 0.7): continue
        z = topz(x, y) - 0.04; k = rnd.random(); count -= 1
        if k < 0.24 and out(x, y) > 1.15 and all(math.hypot(x - a, y - b) > 1.5 for a, b in trees): trees.append((x, y)); tree(o, x, y, z, rnd.uniform(0.75, 1.25), rnd)
        elif k < 0.4: o.lump(rnd.uniform(0.15, 0.42), (x, y, z + 0.05), rnd.choice(ROCK), "M_Nature", 1, 0.5, (1, 1, 0.75), i)
        elif k < 0.52: o.lump(rnd.uniform(0.22, 0.38), (x, y, z + 0.1), rnd.choice(["#5fb04a", "#4fa24c"]), "M_Nature", 1, 0.4, (1, 1, 0.75), i)
        elif k < 0.8:
            for j in range(4): o.cyl(0.035, 0.004, rnd.uniform(0.2, 0.38), (x + rnd.uniform(-0.1, 0.1), y + rnd.uniform(-0.1, 0.1), z + 0.13), "#93d65f", "M_Nature", 4, rot=(rnd.uniform(-0.4, 0.4), rnd.uniform(-0.4, 0.4), 0))
        else:
            c = rnd.choice(["#ffffff", "#ffd84a", "#ff8fb0", "#b59bff"])
            for j in range(3): dx, dy = rnd.uniform(-0.25, 0.25), rnd.uniform(-0.25, 0.25); o.cyl(0.012, 0.012, 0.18, (x + dx, y + dy, z + 0.09), "#5fae48", "M_Nature", 4).cyl(0.02, 0.06, 0.05, (x + dx, y + dy, z + 0.2), c, "M_Nature", 6)
    return [o] + ([w] if w else [])

def cloud(name, seed, wide):
    rnd = random.Random(seed); o = Obj(name, False, False)
    for i in range(9):
        f = i / 8 * 2 - 1; r = (1 - abs(f) ** 1.6 * 0.62) * rnd.uniform(0.85, 1.15); x = f * wide
        o.lump(r, (x, rnd.uniform(-0.6, 0.6), r * 0.35), "#ffffff", "M_Cloud", 2, 0.18, (1.15, 1, 0.72), i + seed, lambda c, f: 0.8 + 0.2 * min(1, max(0, c.z + 0.6)))
    return [o]

def everything():
    out = [island(f"island_{n}", n, 0, 40 + n, True) for n in PLATES]
    out += [island(f"islet_{i}", 0, r, 7 + i * 5, i == 2) for i, r in enumerate((3.2, 5.0, 8.5, 6.2))]
    return out + [cloud(f"cloud_{i}", i * 13 + 2, w) for i, w in enumerate((2.6, 3.6, 1.8, 4.4))]
