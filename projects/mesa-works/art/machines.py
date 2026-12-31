from kit import *
H = math.pi / 2
ARROW = [(0, 0.17), (0.17, 0), (0.07, 0), (0.07, -0.15), (-0.07, -0.15), (-0.07, 0), (-0.17, 0)]
HEAD = [(0, 0.1), (0.13, -0.06), (-0.13, -0.06)]

def base(o, color="steel"):
    o.box((0.95, 0.95, 0.09), (0, 0, 0.045), "dark", "M_Rubber", 0.03)
    o.box((0.9, 0.9, 0.06), (0, 0, 0.11), color, b=0.02)
    o.bolts([(x, y, 0.145) for x in (-0.4, 0.4) for y in (-0.4, 0.4)])

# The yellow way out at the front, level with a belt
def spout(o):
    o.box((0.5, 0.26, 0.07), (0, 0.36, 0.145), "yellow", b=0.015)
    for x in (-0.225, 0.225): o.box((0.07, 0.26, 0.28), (x, 0.36, 0.27), "yellow", b=0.018)
    o.box((0.52, 0.2, 0.07), (0, 0.33, 0.42), "yellow", b=0.018)
    o.box((0.38, 0.02, 0.22), (0, 0.255, 0.29), "#11171a", "M_Rubber", 0)
    for y in (0.32, 0.41): o.cyl(0.028, 0.028, 0.38, (0, y, 0.19), "light", "M_Metal", 10, rot=(0, H, 0))
    o.prism([(x * 0.62, y * 0.62) for x, y in HEAD], 0.012, (0, 0.325, 0.455), "dark")

def helix(o, r0, r1, z0, z1, turns, color, mat="M_Metal", n=30):
    t = bmesh.new(); rows = []
    for i in range(n + 1):
        f = i / n; a = f * turns * math.tau; z = z0 + (z1 - z0) * f; R = r1 * min(1, 0.25 + f * 1.8)
        rows.append([t.verts.new((r * math.cos(a), r * math.sin(a), z + dz)) for r, dz in ((r0, 0), (R, 0), (R, 0.022), (r0, 0.022))])
    for a, b in zip(rows, rows[1:]):
        for j in range(4): t.faces.new((a[j], a[(j + 1) % 4], b[(j + 1) % 4], b[j]))
    t.faces.new(rows[0]); t.faces.new(rows[-1][::-1]); bmesh.ops.recalc_face_normals(t, faces=t.faces[:]); o.put(t, color, mat)

def miner(name, ore, gem=False, glow=False):
    o = Obj(name); base(o); spout(o)
    for x in (-1, 1):
        for y in (-1, 1): # leaning legs with feet
            o.box((0.1, 0.1, 0.66), (x * 0.345, y * 0.33 - 0.02, 0.46), "orange", b=0.02, rot=(y * 0.1, -x * 0.1, 0))
            o.box((0.15, 0.15, 0.06), (x * 0.38, y * 0.36 - 0.02, 0.16), "steel", b=0.015)
        o.box((0.06, 0.6, 0.07), (x * 0.33, -0.02, 0.6), ore, b=0.015)
        o.box((0.05, 0.66, 0.05), (x * 0.36, -0.02, 0.33), "steel", b=0.01)
    o.box((0.6, 0.06, 0.07), (0, -0.33, 0.6), ore, b=0.015)
    o.box((0.8, 0.74, 0.13), (0, -0.02, 0.8), "orange", b=0.035, seg=2)
    o.box((0.84, 0.78, 0.03), (0, -0.02, 0.745), "steel", b=0.01)
    o.cyl(0.24, 0.21, 0.12, (0, -0.02, 0.92), "steel", "M_Metal", 18, 0.02) # motor
    for i in range(10): o.box((0.02, 0.05, 0.09), (0.235 * math.cos(i * 0.628), -0.02 + 0.235 * math.sin(i * 0.628), 0.915), "dark", b=0, rot=(0, 0, i * 0.628 - H))
    o.cyl(0.1, 0.09, 0.03, (0, -0.02, 0.985), ore, "M_Glow" if glow else "M_Paint", 14, 0.008)
    o.pipe([(0.3, -0.3, 0.86), (0.3, -0.3, 0.95), (0.3, -0.35, 0.99), (0.3, -0.42, 0.99)], 0.035, "dark")
    m = "M_Glow" if glow else "M_Paint" # freshly dug pile
    if gem:
        for i, (x, y, r, h) in enumerate([(-0.24, -0.24, 0.07, 0.3), (0.22, -0.26, 0.08, 0.26), (-0.1, -0.32, 0.055, 0.2), (0.27, 0.02, 0.06, 0.2), (-0.28, 0.02, 0.06, 0.22), (0.08, -0.33, 0.05, 0.24)]):
            o.shard(r, h, (x, y, 0.13), ore, m, (-y * 1.2, x * 1.2, i))
    else:
        for i, (x, y, r) in enumerate([(-0.24, -0.24, 0.12), (0.22, -0.24, 0.14), (0, -0.31, 0.1), (0.27, 0.03, 0.09), (-0.28, 0.02, 0.1), (0.1, -0.16, 0.07)]):
            o.lump(r, (x, y, 0.15 + r * 0.4), ore, sub=1, rough=0.5, seed=i)
    s = Obj(name + "_spin", False) # the drill
    s.cyl(0.05, 0.05, 0.5, (0, 0, 0.08), "light", "M_Metal", 10).cyl(0.012, 0.055, 0.1, (0, 0, -0.2), "yellow", "M_Metal", 10)
    helix(s, 0.045, 0.19, -0.2, 0.24, 2.6, "grey"); s.cyl(0.11, 0.11, 0.06, (0, 0, 0.29), "yellow", "M_Paint", 12, 0.015)
    return [o, s], 0.45

def smelter():
    o = Obj("smelter"); base(o); spout(o)
    o.box((0.82, 0.62, 0.46), (0, -0.08, 0.36), "cream", b=0.07, seg=2)
    o.box((0.86, 0.66, 0.06), (0, -0.08, 0.2), "steel", b=0.015).box((0.86, 0.66, 0.07), (0, -0.08, 0.57), "orange", b=0.02)
    o.box((0.66, 0.5, 0.08), (0, -0.08, 0.63), "cream", b=0.03, taper=0.8)
    o.lathe([(0.21, 0), (0.17, 0.06), (0.145, 0.24), (0.19, 0.26), (0.19, 0.31), (0.14, 0.31), (0.12, 0.27)], (0.16, -0.16, 0.65), "steel", "M_Metal", 18)
    o.torus(0.168, 0.028, (0.16, -0.16, 0.95), "orange", seg=18).cyl(0.13, 0.13, 0.01, (0.16, -0.16, 0.945), "#ff8a2a", "M_Glow", 16)
    o.cyl(0.1, 0.09, 0.08, (-0.2, -0.02, 0.7), "steel", "M_Metal", 14, 0.015).torus(0.05, 0.012, (-0.2, -0.02, 0.76), "yellow", seg=12, sub=5)
    o.pipe([(-0.24, -0.24, 0.62), (-0.24, -0.24, 0.76), (-0.18, -0.24, 0.82), (0, -0.2, 0.82), (0.06, -0.18, 0.82)], 0.042, "copper")
    for x in (-1, 1): # fire doors
        o.box((0.04, 0.4, 0.27), (x * 0.41, -0.08, 0.38), "dark", b=0.012)
        for z in (0.3, 0.38, 0.46): o.box((0.02, 0.3, 0.045), (x * 0.43, -0.08, z), "#ff9a30" if z < 0.4 else "#ffc44e", "M_Glow", 0.006)
        o.bolts([(x * 0.435, y, z) for y in (-0.255, 0.095) for z in (0.27, 0.49)], 0.016, rot=(0, H, 0))
    o.box((0.34, 0.02, 0.2), (0, -0.4, 0.38), "dark", b=0.008).box((0.24, 0.02, 0.1), (0, -0.41, 0.38), "#ff9a30", "M_Glow", 0.006)
    return [o], 0

def press():
    o = Obj("press"); base(o); spout(o)
    for x in (-1, 1):
        o.box((0.16, 0.5, 0.72), (x * 0.36, -0.1, 0.5), "teal", b=0.04, seg=2).box((0.2, 0.56, 0.08), (x * 0.36, -0.1, 0.17), "steel", b=0.02)
        o.cyl(0.032, 0.032, 0.56, (x * 0.235, -0.1, 0.5), "light", "M_Metal", 12)
        o.box((0.012, 0.3, 0.3), (x * 0.443, -0.1, 0.5), "dark", b=0.004)
        for i in range(4): o.box((0.014, 0.26, 0.03), (x * 0.449, -0.1, 0.4 + i * 0.068), "teal", b=0.004)
    o.box((0.9, 0.56, 0.17), (0, -0.1, 0.86), "teal", b=0.05, seg=2).box((0.92, 0.58, 0.035), (0, -0.1, 0.785), "yellow", b=0.01)
    o.cyl(0.15, 0.14, 0.06, (0, -0.1, 0.965), "steel", "M_Metal", 18, 0.015).cyl(0.06, 0.05, 0.03, (0, -0.1, 1.0), "yellow", seg=12, b=0.008)
    o.box((0.5, 0.42, 0.12), (0, -0.08, 0.2), "steel", "M_Metal", 0.02).box((0.4, 0.34, 0.04), (0, -0.08, 0.27), "light", "M_Metal", 0.01)
    o.pipe([(0.28, -0.36, 0.86), (0.28, -0.42, 0.84), (0.28, -0.43, 0.7), (0.28, -0.43, 0.3), (0.28, -0.38, 0.2)], 0.03, "red")
    s = Obj("press_spin", False)
    s.box((0.42, 0.36, 0.1), (0, -0.08, 0), "light", "M_Metal", 0.02).box((0.46, 0.4, 0.05), (0, -0.08, 0.07), "orange", b=0.015).cyl(0.085, 0.085, 0.26, (0, -0.1, 0.2), "cream", "M_Metal", 14)
    return [o, s], 0.47

def forge():
    o = Obj("forge"); base(o, "dark"); spout(o)
    o.box((0.88, 0.64, 0.34), (0, -0.09, 0.31), "steel", b=0.05, seg=2).box((0.92, 0.68, 0.06), (0, -0.09, 0.47), "red", b=0.02)
    o.box((0.8, 0.56, 0.16), (0, -0.09, 0.56), "red", b=0.03, taper=0.82)
    o.lathe([(0.2, 0), (0.24, 0.05), (0.25, 0.13), (0.21, 0.13), (0.2, 0.08)], (0, 0.0, 0.62), "dark", "M_Metal", 20).cyl(0.205, 0.205, 0.01, (0, 0, 0.725), "#ff7a22", "M_Glow", 20)
    for x in (-0.29, 0.29):
        o.lathe([(0.12, 0), (0.095, 0.05), (0.085, 0.3), (0.115, 0.32), (0.115, 0.36), (0.08, 0.36), (0.07, 0.33)], (x, -0.28, 0.6), "steel", "M_Metal", 14)
        o.torus(0.09, 0.014, (x, -0.28, 0.76), "yellow", seg=14, sub=5).cyl(0.075, 0.075, 0.01, (x, -0.28, 0.94), "#ff6a1e", "M_Glow", 12)
    for x in (-1, 1):
        for i in range(4): o.box((0.02, 0.07, 0.15), (x * 0.445, -0.28 + i * 0.125, 0.3), "#ff6a1e", "M_Glow", 0.008)
        o.bolts([(x * 0.445, -0.36, 0.42), (x * 0.445, 0.18, 0.42)], 0.018, rot=(0, H, 0))
    o.box((0.5, 0.02, 0.12), (0, -0.415, 0.3), "#ff6a1e", "M_Glow", 0.008)
    return [o], 0

def assembler():
    o = Obj("assembler"); base(o); spout(o)
    o.box((0.86, 0.68, 0.3), (0, -0.08, 0.28), "cream", b=0.05, seg=2).box((0.9, 0.72, 0.05), (0, -0.08, 0.45), "green", b=0.02).box((0.72, 0.54, 0.02), (0, -0.08, 0.475), "dark", "M_Rubber", 0.005)
    for x in (-0.4, 0.4):
        for y in (-0.39, 0.23): o.box((0.065, 0.065, 0.5), (x, y, 0.7), "steel", b=0.012)
        o.box((0.09, 0.72, 0.08), (x, -0.08, 0.94), "green", b=0.025)
    for y in (-0.39, 0.23): o.box((0.88, 0.09, 0.08), (0, y, 0.94), "green", b=0.025)
    o.box((0.6, 0.03, 0.02), (0, 0.23, 0.89), "#dffcff", "M_Glow", 0.004).box((0.6, 0.03, 0.02), (0, -0.39, 0.89), "#dffcff", "M_Glow", 0.004)
    for x in (-1, 1):
        o.box((0.02, 0.32, 0.16), (x * 0.43, -0.1, 0.29), "dark", b=0.008).box((0.012, 0.18, 0.1), (x * 0.442, -0.14, 0.29), "#7fe3a0", "M_Glow", 0.004)
        for i in range(3): o.cyl(0.018, 0.018, 0.02, (x * 0.443, 0.0, 0.25 + i * 0.045), ["red", "yellow", "light"][i], seg=8, rot=(0, H, 0))
    for i, x in enumerate((-0.24, 0.24)): o.box((0.13, 0.13, 0.07), (x, -0.27, 0.51), ["orange", "teal"][i], b=0.015)
    s = Obj("assembler_spin", False)
    s.cyl(0.15, 0.13, 0.07, (0, 0, 0), "steel", "M_Metal", 16, 0.012).box((0.11, 0.13, 0.12), (0, 0, 0.09), "orange", b=0.025)
    s.box((0.08, 0.08, 0.24), (0.05, 0, 0.21), "orange", b=0.02, rot=(0, 0.45, 0)).cyl(0.06, 0.06, 0.12, (0.1, 0, 0.32), "dark", seg=12, b=0.01, rot=(H, 0, 0))
    s.box((0.22, 0.07, 0.07), (0.19, 0, 0.29), "orange", b=0.018, rot=(0, 0.3, 0)).cyl(0.035, 0.03, 0.09, (0.28, 0, 0.21), "light", "M_Metal", 10)
    for y in (-0.03, 0.03): s.box((0.02, 0.015, 0.07), (0.28, y, 0.14), "light", "M_Metal", 0.004)
    return [o, s], 0.51

def cutter():
    o = Obj("cutter"); base(o); spout(o)
    o.box((0.86, 0.68, 0.26), (0, -0.08, 0.27), "light", b=0.05, seg=2).cyl(0.22, 0.2, 0.04, (0, 0, 0.42), "dark", "M_Metal", 20, 0.01)
    o.box((0.84, 0.16, 0.6), (0, -0.33, 0.62), "teal", b=0.05, seg=2).box((0.3, 0.46, 0.15), (0, -0.14, 0.88), "teal", b=0.04, seg=2)
    o.cyl(0.075, 0.05, 0.1, (0, 0, 0.77), "steel", "M_Metal", 14, 0.01).cyl(0.012, 0.012, 0.2, (0, 0, 0.66), "#8ffcff", "M_Glow", 8)
    o.box((0.62, 0.02, 0.05), (0, -0.243, 0.68), "#8ffcff", "M_Glow", 0.008).box((0.2, 0.02, 0.012), (0, 0.095, 0.88), "#8ffcff", "M_Glow", 0)
    for x in (-1, 1):
        o.pipe([(x * 0.33, -0.24, 0.8), (x * 0.33, -0.12, 0.84), (x * 0.2, -0.06, 0.88), (x * 0.14, -0.05, 0.88)], 0.025, "dark")
        o.box((0.03, 0.42, 0.24), (x * 0.4, 0.02, 0.52), "#9fe9f2", "M_Glass", 0.008)
    s = Obj("cutter_spin", False); s.shard(0.1, 0.24, (0, 0, -0.06), "#7fe9f5", "M_Glow")
    for i in range(3): s.shard(0.05, 0.14, (0.08 * math.cos(i * 2.1), 0.08 * math.sin(i * 2.1), -0.06), "#4fc3dc", rot=(-0.4 * math.sin(i * 2.1), 0.4 * math.cos(i * 2.1), 0))
    return [o, s], 0.5

def enricher():
    o = Obj("enricher"); base(o); spout(o)
    o.box((0.88, 0.68, 0.1), (0, -0.08, 0.18), "yellow", b=0.02)
    for x in (-1, 1):
        o.prism([(-0.32, 0), (0.32, 0), (0.24, 0.42), (0.14, 0.56), (-0.14, 0.56), (-0.24, 0.42)], 0.1, (x * 0.4 - 0.05, -0.08, 0.2), "steel", rot=(H, 0, H), b=0.018)
        o.cyl(0.13, 0.12, 0.04, (x * 0.46, -0.08, 0.56), "yellow", seg=16, b=0.01, rot=(0, H, 0)).cyl(0.06, 0.06, 0.06, (x * 0.465, -0.08, 0.56), "light", "M_Metal", 10, rot=(0, H, 0))
        o.box((0.02, 0.26, 0.09), (x * 0.455, -0.08, 0.31), "#a6f25a", "M_Glow", 0.01)
    o.pipe([(-0.25, -0.4, 0.2), (-0.25, -0.44, 0.28), (0, -0.45, 0.31), (0.25, -0.44, 0.28), (0.25, -0.4, 0.2)], 0.035, "#8ee04a", "M_Glow")
    s = Obj("enricher_spin", False)
    s.lathe([(0.1, -0.32), (0.25, -0.31), (0.3, -0.25), (0.31, 0), (0.3, 0.25), (0.25, 0.31), (0.1, 0.32)], (0, 0, 0), "light", "M_Metal", 20, (0, H, 0))
    for x in (-0.18, 0, 0.18): s.torus(0.312, 0.02, (x, 0, 0), "green", seg=20, sub=5, rot=(0, H, 0))
    for i in range(4): a = i * H; s.box((0.24, 0.12, 0.03), (0, 0.31 * math.cos(a), 0.31 * math.sin(a)), "#a6f25a", "M_Glow", 0.008, (a - H, 0, 0))
    return [o, s], 0.56

def fabricator():
    o = Obj("fabricator"); base(o, "dark"); spout(o)
    o.box((0.84, 0.68, 0.22), (0, -0.08, 0.25), "purple", b=0.05, seg=2).box((0.88, 0.72, 0.045), (0, -0.08, 0.38), "cream", b=0.018)
    o.lathe([(0.28, 0), (0.26, 0.04), (0.16, 0.06), (0.12, 0.1)], (0, -0.06, 0.4), "steel", "M_Metal", 20).torus(0.22, 0.014, (0, -0.06, 0.45), "#c79bff", "M_Glow", 20, 5)
    for x in (-1, 1):
        o.box((0.09, 0.14, 0.5), (x * 0.39, -0.06, 0.64), "purple", b=0.025, rot=(0, x * 0.08, 0)).lump(0.055, (x * 0.41, -0.06, 0.93), "#c79bff", "M_Glow", 2, 0)
        for z in (0.5, 0.59, 0.68): o.torus(0.075, 0.018, (x * (0.375 + (z - 0.5) * 0.1), -0.06, z), "copper", "M_Metal", 12, 5)
    o.lump(0.12, (0, -0.06, 0.72), "#d6b4ff", "M_Glow", 2, 0)
    s = Obj("fabricator_spin", False); s.torus(0.25, 0.03, (0, -0, 0), "cream", seg=26, rot=(H, 0, 0)).torus(0.19, 0.022, (0, 0, 0), "gold", "M_Metal", 24, 6, (0.5, 0.3, 0))
    for i in range(4): s.box((0.05, 0.08, 0.05), (0.25 * math.cos(i * H), 0, 0.25 * math.sin(i * H)), "purple", b=0.012, rot=(0, -i * H, 0))
    return [o, s], 0.72

def dollar(o, y, col="#a8660c"):
    for z in (-0.065, 0, 0.065): o.box((0.11, 0.03, 0.028), (0, y, z), col, b=0.006)
    x = 0.042 if y > 0 else -0.042; o.box((0.028, 0.03, 0.07), (x, y, 0.034), col, b=0.004).box((0.028, 0.03, 0.07), (-x, y, -0.034), col, b=0.004).box((0.024, 0.03, 0.2), (0, y, 0), col, b=0.004)

def seller():
    o = Obj("seller"); o.box((0.95, 0.95, 0.09), (0, 0, 0.045), "dark", "M_Rubber", 0.03).box((0.86, 0.86, 0.44), (0, 0, 0.32), "green", b=0.05, seg=2)
    for i in range(4): # a hatch and striped awning on every side
        a = i * H; R = Matrix.Rotation(a, 4, "Z"); p = lambda x, y, z: tuple(R @ Vector((x, y, z)))
        o.box((0.5, 0.03, 0.27), p(0, 0.425, 0.27), "cream", b=0.012, rot=(0, 0, a)).box((0.42, 0.02, 0.2), p(0, 0.437, 0.265), "#11171a", "M_Rubber", 0.006, (0, 0, a)).box((0.44, 0.02, 0.025), p(0, 0.44, 0.39), "#ffd24a", "M_Glow", 0.006, (0, 0, a))
        for k in range(6): o.box((0.146, 0.15, 0.03), p(-0.365 + k * 0.146, 0.415, 0.54), "cream" if k % 2 else "red", b=0.008, rot=(0.0 if False else -0.42, 0, 0) if i == 0 else tuple((R.to_3x3() @ Euler((-0.42, 0, 0)).to_matrix()).to_euler()))
    o.box((0.8, 0.8, 0.08), (0, 0, 0.61), "cream", b=0.025).box((0.62, 0.62, 0.03), (0, 0, 0.655), "steel", b=0.01).cyl(0.17, 0.12, 0.05, (0, 0, 0.685), "yellow", seg=18, b=0.012)
    s = Obj("seller_spin", False); s.cyl(0.2, 0.2, 0.055, (0, 0, 0), "gold", "M_Metal", 24, 0.012, (H, 0, 0)).torus(0.172, 0.016, (0, 0.024, 0), "#ffdf7a", "M_Metal", 24, 5, (H, 0, 0)).torus(0.172, 0.016, (0, -0.024, 0), "#ffdf7a", "M_Metal", 24, 5, (H, 0, 0))
    dollar(s, 0.022); dollar(s, -0.022)
    return [o, s], 0.91

def belt():
    o = Obj("belt"); o.box((0.78, 1, 0.1), (0, 0, 0.12), "dark", "M_Rubber", 0)
    for x in (-1, 1):
        o.box((0.09, 1, 0.15), (x * 0.44, 0, 0.165), "light", b=0.02).box((0.012, 1, 0.035), (x * 0.488, 0, 0.17), "orange", b=0)
        o.box((0.11, 0.12, 0.1), (x * 0.43, 0, 0.05), "steel", b=0.012).cyl(0.022, 0.022, 0.012, (x * 0.44, 0.25, 0.243), "steel", "M_Metal", 6).cyl(0.022, 0.022, 0.012, (x * 0.44, -0.25, 0.243), "steel", "M_Metal", 6)
    return [o], 0

def lift():
    o = Obj("lift"); o.box((0.94, 0.94, 0.05), (0, 0, 0.025), "steel", b=0.012)
    for x in (-1, 1):
        for y in (-1, 1): o.box((0.1, 0.1, 1), (x * 0.42, y * 0.42, 0.5), "steel", b=0.015).box((0.115, 0.115, 0.07), (x * 0.42, y * 0.42, 0.5), "yellow", b=0.012)
        o.box((0.06, 0.76, 0.06), (x * 0.43, 0, 0.965), "yellow", b=0.015)
        o.cyl(0.016, 0.016, 1, (x * 0.4, 0, 0.5), "light", "M_Metal", 8)
        for i in range(8): o.box((0.02, 0.05, 0.02), (x * 0.42, 0, 0.0625 + i * 0.125), "dark", "M_Metal", 0)
        for y in (-0.2, 0.2):
            for z in (0.42, 0.6): o.prism([(a * 0.6, b * 0.6) for a, b in HEAD], 0.02, (x * 0.44 - 0.01, y, z), "#6fe88a", "M_Glow", (H, 0, H))
    o.box((0.76, 0.06, 0.06), (0, 0.43, 0.965), "orange", b=0.015).box((0.76, 0.06, 0.06), (0, -0.43, 0.965), "yellow", b=0.015)
    for y in (-0.24, -0.08, 0.08, 0.24): o.cyl(0.035, 0.035, 0.7, (0, y, 0.12), "light", "M_Metal", 10, rot=(0, H, 0))
    return [o], 0

def dropper():
    o = Obj("dropper")
    for x in (-1, 1):
        for y in (-1, 1): o.box((0.1, 0.1, 0.86), (x * 0.42, y * 0.42, 0.46), "steel", b=0.015).cyl(0.05, 0.05, 0.03, (x * 0.42, y * 0.42, 0.985), "yellow", seg=10, b=0.008)
        o.box((0.13, 0.94, 0.12), (x * 0.4, 0, 0.09), "orange", b=0.025).box((0.68, 0.13, 0.12), (0, x * 0.4, 0.09), "orange", b=0.025)
        o.box((0.03, 0.62, 0.17), (x * 0.3, 0, -0.0 + 0.1), "yellow", b=0.008, rot=(0, x * 0.35, 0)).box((0.62, 0.03, 0.17), (0, x * 0.3, 0.1), "yellow", b=0.008, rot=(-x * 0.35, 0, 0))
        o.prism([(a, b) for a, b in HEAD], 0.02, (x * 0.47 - 0.01, 0, 0.62), "#ff9a4a", "M_Glow", (-H, 0, H)).box((0.02, 0.05, 0.1), (x * 0.47, 0, 0.72), "#ff9a4a", "M_Glow", 0.004)
    o.box((0.94, 0.94, 0.09), (0, 0, 0.915), "orange", b=0.03, seg=2).box((0.6, 0.6, 0.04), (0, 0, 0.97), "steel", b=0.015).cyl(0.14, 0.12, 0.03, (0, 0, 0.995), "yellow", seg=16, b=0.008)
    return [o], 0

def gate(name, col, sort):
    o = Obj(name); o.box((0.98, 0.98, 0.14), (0, 0, 0.08), "dark", "M_Rubber", 0.02)
    for x in (-1, 1):
        for y in (-1, 1): o.box((0.17, 0.17, 0.46), (x * 0.4, y * 0.4, 0.37), col, b=0.03)
    for i in range(4): a = i * H; o.cyl(0.03, 0.03, 0.6, (0.43 * math.cos(a), 0.43 * math.sin(a), 0.165), "light", "M_Metal", 10, rot=(H, 0, a))
    o.box((0.98, 0.98, 0.13), (0, 0, 0.62), col, b=0.045, seg=2).box((0.8, 0.8, 0.02), (0, 0, 0.69), "dark", b=0.008)
    for k, a in enumerate((0, H, -H)):
        d = Vector((-math.sin(a), math.cos(a), 0)) * 0.22
        o.prism([(x * 0.85, y * 0.85) for x, y in ARROW], 0.02, (d.x, d.y, 0.695), "yellow" if sort and k == 0 else "cream", rot=(0, 0, a), b=0.004)
    if sort: o.lathe([(0.1, 0), (0.1, 0.03), (0.07, 0.07), (0.02, 0.09)], (0, -0.12, 0.69), "#ff5a78", "M_Glow", 14)
    else: o.cyl(0.08, 0.07, 0.04, (0, -0.1, 0.71), "light", "M_Metal", 14, 0.01)
    return [o], 0

def blocks():
    b = Obj("block", False); b.box((1, 1, 1), (0, 0, 0.5), "#ffffff", b=0.025) # panels on each face
    for i in range(4): a = i * H; b.box((0.78, 0.02, 0.78), (0.497 * math.sin(a), 0.497 * math.cos(a), 0.5), "#f4f4f4", b=0.009, rot=(0, 0, -a))
    b.box((0.78, 0.78, 0.02), (0, 0, 0.997), "#f4f4f4", b=0.009)
    g = Obj("glass", False); g.box((0.93, 0.93, 0.93), (0, 0, 0.5), "#ffffff", "M_Glass", 0)
    l = Obj("light", False); l.box((0.94, 0.94, 0.94), (0, 0, 0.5), "#ffffff", "M_Glow", 0.03)
    for o, c in ((g, "#ffffff"), (l, "#8a8a8a")):
        for x in (-1, 1):
            for y in (-1, 1):
                o.box((0.06, 0.06, 1), (x * 0.47, y * 0.47, 0.5), c, b=0.01)
                o.box((0.88, 0.06, 0.06), (0, x * 0.47, 0.5 + y * 0.47), c, b=0.01).box((0.06, 0.88, 0.06), (x * 0.47, 0, 0.5 + y * 0.47), c, b=0.01)
    return [([b], 0), ([g], 0), ([l], 0)]

def all_parts():
    ores = dict(iron="#b06a4c", copper="#e8853c", coal="#33383c", gold="#ffc830", crystal="#6fe4ee", titanium="#93a3c8", uranium="#86e03c", void="#7a46ea")
    out = [miner("miner_" + k, c, k in ("crystal", "uranium", "void"), k in ("crystal", "uranium", "void")) for k, c in ores.items()]
    return out + [f() for f in (smelter, press, forge, assembler, cutter, enricher, fabricator, seller, belt, lift, dropper)] + [gate("splitter", "teal", False), gate("sorter", "purple", True)] + blocks()

# ---------------------------------------------------------------- items
def items():
    out = []
    def new(n): o = Obj("item_" + n, False); out.append(o); return o
    for n, c, c2 in (("iron_ore", "#a8644a", "#8b5a48"), ("coal", "#2f3438", "#454c51"), ("copper_ore", "#e8853c", "#8f6a55"), ("gold_ore", "#ffc830", "#8d7a63"), ("titanium_ore", "#93a3c8", "#6d7690")):
        o = new(n); o.flat = True; o.lump(0.125, (0, 0, 0.1), c2, sub=1, rough=0.6, seed=len(out)).lump(0.075, (0.09, 0.06, 0.08), c, sub=1, rough=0.5, seed=3).lump(0.065, (-0.08, -0.05, 0.13), c, sub=1, rough=0.5, seed=5).lump(0.06, (0.03, -0.09, 0.07), c, sub=1, rough=0.5, seed=8)
    for n, c in (("iron_ingot", "#c3ccd1"), ("copper_ingot", "#ee8242"), ("steel", "#728a9b"), ("gold_bar", "#ffd040"), ("titanium_bar", "#cddaf5")):
        o = new(n); o.box((0.3, 0.17, 0.1), (0, 0, 0.05), c, "M_Metal", 0.014, taper=0.78).box((0.17, 0.07, 0.012), (0, 0, 0.1), c, "M_Metal", 0.004)
        if n == "steel": o.box((0.05, 0.172, 0.05), (0, 0, 0.055), "orange", b=0.006)
    o = new("iron_plate"); o.box((0.3, 0.3, 0.035), (0, 0, 0.02), "#d3dce0", "M_Metal", 0.01).box((0.2, 0.2, 0.012), (0, 0, 0.04), "#aebac0", "M_Metal", 0.005).bolts([(x, y, 0.042) for x in (-0.12, 0.12) for y in (-0.12, 0.12)], 0.014)
    o = new("copper_wire"); o.cyl(0.05, 0.05, 0.16, (0, 0, 0.09), "dark", seg=12)
    for z in (0.01, 0.17): o.cyl(0.13, 0.13, 0.018, (0, 0, z), "cream", seg=16, b=0.004)
    for i in range(4): o.torus(0.082, 0.02, (0, 0, 0.037 + i * 0.035), "#f0884a", "M_Metal", 16, 6)
    def cog(o, r, h, z, c, teeth=10, mat="M_Metal"):
        pts = []
        for i in range(teeth):
            for da, rr in ((-0.32, 0.8), (-0.18, 1), (0.18, 1), (0.32, 0.8)): a = (i + da) * math.tau / teeth; pts.append((rr * r * math.cos(a), rr * r * math.sin(a)))
        o.prism(pts, h, (0, 0, z), c, mat, b=0.004)
    o = new("gear"); cog(o, 0.16, 0.065, 0.01, "#a9b9c1"); o.cyl(0.06, 0.055, 0.09, (0, 0, 0.055), "orange", seg=12, b=0.008).cyl(0.03, 0.03, 0.095, (0, 0, 0.057), "dark", seg=8)
    o = new("circuit"); o.box((0.3, 0.24, 0.025), (0, 0, 0.02), "#2f9a52", b=0.006).box((0.1, 0.1, 0.035), (0.03, 0, 0.05), "dark", b=0.006).box((0.05, 0.03, 0.04), (-0.1, 0.06, 0.05), "gold", "M_Metal", 0.004)
    for x in (-0.11, -0.07): o.cyl(0.017, 0.017, 0.05, (x, -0.06, 0.055), "teal", seg=8)
    for y in (-0.03, 0, 0.03): o.box((0.16, 0.008, 0.006), (0.03, y, 0.036), "gold", "M_Metal", 0)
    o = new("processor"); o.box((0.27, 0.27, 0.04), (0, 0, 0.035), "#6b43a8", b=0.008).box((0.17, 0.17, 0.03), (0, 0, 0.068), "light", "M_Metal", 0.01).box((0.08, 0.08, 0.01), (0, 0, 0.085), "#c79bff", "M_Glow", 0.003)
    for i in range(4):
        for k in (-0.08, 0, 0.08): a = i * H; o.box((0.02, 0.04, 0.02), (k * math.cos(a) - 0.145 * math.sin(a), k * math.sin(a) + 0.145 * math.cos(a), 0.02), "gold", "M_Metal", 0, (0, 0, a))
    R = (0, H, 0)
    o = new("motor"); o.cyl(0.1, 0.1, 0.2, (0, 0, 0.115), "teal", seg=16, b=0.015, rot=R).cyl(0.03, 0.03, 0.34, (0, 0, 0.115), "light", "M_Metal", 10, rot=R).box((0.16, 0.18, 0.025), (0, 0, 0.013), "steel", b=0.005)
    for x in (-0.06, 0, 0.06): o.torus(0.1, 0.012, (x, 0, 0.115), "copper", "M_Metal", 16, 5, R)
    o = new("laser"); o.cyl(0.075, 0.075, 0.2, (-0.03, 0, 0.1), "red", seg=14, b=0.012, rot=R).cyl(0.055, 0.045, 0.08, (0.1, 0, 0.1), "light", "M_Metal", 14, 0.008, R).cyl(0.03, 0.03, 0.02, (0.145, 0, 0.1), "#ff5a78", "M_Glow", 10, rot=R).box((0.1, 0.1, 0.03), (-0.03, 0, 0.018), "dark", b=0.006)
    o = new("lens"); o.torus(0.13, 0.022, (0, 0, 0.05), "light", "M_Metal", 20, 6).lathe([(0.12, -0.012), (0.12, 0.0), (0.09, 0.02), (0.03, 0.03)], (0, 0, 0.05), "#9ff0f5", "M_Glow", 16)
    o = new("fuel_rod")
    for x, y in ((-0.05, -0.03), (0.05, -0.03), (0, 0.055)): o.cyl(0.035, 0.035, 0.24, (x, y, 0.14), "#a6f25a", "M_Glow", 10)
    for z in (0.02, 0.26): o.cyl(0.115, 0.115, 0.03, (0, 0.0, z), "steel", "M_Metal", 14, 0.006)
    o = new("reactor"); cog(o, 0.17, 0.05, 0.0, "steel", 8); o.lathe([(0.12, 0), (0.12, 0.1), (0.08, 0.15), (0.03, 0.16)], (0, 0, 0.05), "#5ff08a", "M_Glow", 14)
    for i in range(4): a = i * H + 0.785; o.box((0.03, 0.03, 0.16), (0.12 * math.cos(a), 0.12 * math.sin(a), 0.12), "light", "M_Metal", 0.006, (0, 0, a))
    o.cyl(0.07, 0.05, 0.03, (0, 0, 0.215), "yellow", seg=12, b=0.006)
    for n, c, c2 in (("crystal", "#6fe4ee", "#a8f4f8"), ("uranium_ore", "#7ed034", "#b6f56a"), ("void_ore", "#6a3ae0", "#a57cff")):
        o = new(n); o.shard(0.065, 0.28, (0, 0, 0), c2, "M_Glow", (0.08, 0, 0))
        for i in range(4): a = i * 1.57 + 0.5; o.shard(0.045, 0.17, (0.05 * math.cos(a), 0.05 * math.sin(a), 0), c, rot=(-0.6 * math.sin(a), 0.6 * math.cos(a), 0))
    o = new("quantum_core"); o.lump(0.085, (0, 0, 0.15), "#d6b4ff", "M_Glow", 2, 0).torus(0.13, 0.016, (0, 0, 0.15), "gold", "M_Metal", 20, 6, (0.5, 0, 0)).torus(0.13, 0.016, (0, 0, 0.15), "cream", seg=20, sub=6, rot=(-0.9, 0.5, 0)).cyl(0.07, 0.05, 0.03, (0, 0, 0.018), "purple", seg=12, b=0.006)
    for n, body, trim in (("robot", "orange", "cream"), ("android", "#f4f0fa", "#ff6fae")):
        o = new(n); o.box((0.19, 0.14, 0.14), (0, 0, 0.15), body, b=0.025).box((0.16, 0.13, 0.11), (0, 0, 0.285), trim, b=0.03, seg=2).box((0.12, 0.015, 0.05), (0, 0.063, 0.287), "dark", b=0.01)
        for x in (-1, 1):
            o.cyl(0.014, 0.014, 0.012, (x * 0.03, 0.073, 0.29), "#7fe9ff", "M_Glow", 8, rot=(H, 0, 0)).box((0.06, 0.09, 0.075), (x * 0.05, 0.008, 0.038), "steel", b=0.014).box((0.045, 0.06, 0.13), (x * 0.125, 0, 0.15), trim, b=0.016)
        o.cyl(0.008, 0.008, 0.06, (0, 0, 0.36), "steel", "M_Metal", 6).lump(0.02, (0, 0, 0.395), "red" if n == "robot" else "#c79bff", "M_Glow", 1, 0)
    return out
