# Detailed GUI icons, version 2 (glass potions, cut-gem runes, plank chests, metal symbols).
# Units and towers are NOT here: they keep their pictures from gui_icons.py.
# Run:  blender -b --factory-startup --python gui_icons_v2.py -- <out folder> [Name,Name... or part/parts, e.g. 0/3]
# Then: py gui_atlas_v2.py <out folder>    (adds the dark outline and packs the sheets)
# Front of everything = -Y, Z up.
import bmesh, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
ARGS = sys.argv[sys.argv.index("--") + 1:]
sys.argv = sys.argv[:sys.argv.index("--") + 2]                       # gui_icons.py reads these too
from gui_icons import *
from mathutils import Matrix
OUT, ONLY = ARGS[0], ARGS[1].split(",") if len(ARGS) > 1 else None



# ---------------------------------------------------------------- materials
def lin(c):
    v = [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return (*[(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in v], 1)


def mix(a, b, t):
    return "".join("%02X" % round(int(a[i:i + 2], 16) * (1 - t) + int(b[i:i + 2], 16) * t) for i in (0, 2, 4))


def shade(c, t):                                                    # t < 0 darker (towards purple ink), t > 0 lighter
    return mix(c, "FFFFFF", t) if t > 0 else mix(c, "1A0A3A", -t)


def M(top, low=None, metal=0.0, rough=0.3, emit=0.0, coat=0.6, grain=None, bump=0.25, rim=0.25):
    """Top-to-bottom gradient, brighter edges, optional wood / stone grain."""
    low = low or shade(top, -0.45)
    key = f"v2{top}{low}{metal}{rough}{emit}{coat}{grain}{bump}{rim}"
    m = bpy.data.materials.get(key)
    if m:
        return m
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    b = N["Principled BSDF"]
    tc, sep, ramp = N.new("ShaderNodeTexCoord"), N.new("ShaderNodeSeparateXYZ"), N.new("ShaderNodeValToRGB")
    L.new(tc.outputs["Generated"], sep.inputs[0])
    L.new(sep.outputs["Z"], ramp.inputs[0])
    e = ramp.color_ramp.elements
    e[0].color, e[1].color, e[0].position, e[1].position = lin(low), lin(top), 0.05, 0.85
    col = ramp.outputs[0]
    if grain:
        mp, nz = N.new("ShaderNodeMapping"), N.new("ShaderNodeTexNoise")
        mp.inputs["Scale"].default_value = grain
        nz.inputs["Scale"].default_value, nz.inputs["Detail"].default_value = 2.2, 5
        L.new(tc.outputs["Object"], mp.inputs[0])
        L.new(mp.outputs[0], nz.inputs["Vector"])
        cr = N.new("ShaderNodeValToRGB")
        cr.color_ramp.elements[0].position, cr.color_ramp.elements[1].position = 0.38, 0.62
        cr.color_ramp.elements[0].color, cr.color_ramp.elements[1].color = (0.45, 0.42, 0.5, 1), (1.0, 1.0, 1.0, 1)
        L.new(nz.outputs[0], cr.inputs[0])
        mx = N.new("ShaderNodeMix")
        mx.data_type, mx.blend_type = "RGBA", "MULTIPLY"
        mx.inputs[0].default_value = 0.75
        L.new(col, mx.inputs[6])
        L.new(cr.outputs[0], mx.inputs[7])
        col = mx.outputs[2]
        bp = N.new("ShaderNodeBump")
        bp.inputs["Strength"].default_value, bp.inputs["Distance"].default_value = bump, 0.08
        L.new(nz.outputs[0], bp.inputs["Height"])
        L.new(bp.outputs[0], b.inputs["Normal"])
    if rim:
        lw, mx = N.new("ShaderNodeLayerWeight"), N.new("ShaderNodeMix")
        lw.inputs[0].default_value = 0.25
        mx.data_type = "RGBA"
        mu = N.new("ShaderNodeMath")
        mu.operation = "MULTIPLY"
        mu.inputs[1].default_value = rim * 2
        L.new(lw.outputs["Facing"], mu.inputs[0])
        L.new(mu.outputs[0], mx.inputs[0])
        L.new(col, mx.inputs[6])
        mx.inputs[7].default_value = lin(shade(top, 0.35))
        col = mx.outputs[2]
    L.new(col, b.inputs["Base Color"])
    L.new(col, b.inputs["Emission Color"])
    b.inputs["Emission Strength"].default_value = emit
    b.inputs["Metallic"].default_value, b.inputs["Roughness"].default_value = metal, rough
    b.inputs["Coat Weight"].default_value, b.inputs["Coat Roughness"].default_value = coat, 0.08
    return m


def gold():
    return M("FFDC4A", "FF9A12", 0.38, 0.22, 0.2)


def steel():
    return M("F4F8FF", "93A4D4", 0.4, 0.22, 0.12)


def iron():
    return M("6B7396", "2C3050", 0.5, 0.35)


def wood(c):
    return M(c, shade(c, -0.3), rough=0.55, coat=0.15, grain=(0.7, 5, 6), bump=0.5, rim=0.1)


def stone(c):
    return M(c, shade(c, -0.4), rough=0.7, coat=0, grain=(1.6, 1.6, 1.6), bump=0.6, rim=0.15)


WHITE = lambda: M("FFFFFF", "D3DCF6", rough=0.25, emit=0.25)


def GLASS(c="DDF0FF"):
    m = bpy.data.materials.get("glass" + c)
    if m:
        return m
    m = bpy.data.materials.new("glass" + c)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    N.remove(N["Principled BSDF"])
    tr, gl, em, a, c2, lw, rmp = N.new("ShaderNodeBsdfTransparent"), N.new("ShaderNodeBsdfGlossy"), N.new("ShaderNodeEmission"), N.new("ShaderNodeMixShader"), N.new("ShaderNodeMixShader"), N.new("ShaderNodeLayerWeight"), N.new("ShaderNodeValToRGB")
    gl.inputs["Roughness"].default_value = 0.04
    em.inputs[0].default_value, em.inputs[1].default_value = lin(c), 0.9
    lw.inputs[0].default_value = 0.3
    rmp.color_ramp.elements[0].position, rmp.color_ramp.elements[1].position = 0.35, 0.95
    rmp.color_ramp.elements[0].color, rmp.color_ramp.elements[1].color = (0.05,) * 3 + (1,), (0.85,) * 3 + (1,)
    L.new(lw.outputs["Facing"], rmp.inputs[0])
    L.new(gl.outputs[0], c2.inputs[1])
    L.new(em.outputs[0], c2.inputs[2])
    L.new(rmp.outputs[0], a.inputs[0])
    L.new(tr.outputs[0], a.inputs[1])
    L.new(c2.outputs[0], a.inputs[2])
    L.new(a.outputs[0], N["Material Output"].inputs[0])
    return m


def SHINE(alpha=0.8, c="FFFFFF"):
    k = f"shine{alpha}{c}"
    m = bpy.data.materials.get(k)
    if m:
        return m
    m = bpy.data.materials.new(k)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    N.remove(N["Principled BSDF"])
    tr, em, a = N.new("ShaderNodeBsdfTransparent"), N.new("ShaderNodeEmission"), N.new("ShaderNodeMixShader")
    em.inputs[0].default_value, a.inputs[0].default_value = lin(c), alpha
    L.new(tr.outputs[0], a.inputs[1])
    L.new(em.outputs[0], a.inputs[2])
    L.new(a.outputs[0], N["Material Output"].inputs[0])
    return m


def use(o, m):
    o.data.materials.clear()
    o.data.materials.append(m)
    return o


# ---------------------------------------------------------------- shapes
def mesh(v, f, m, smooth=False, bev=0.0, segs=3):
    me = bpy.data.meshes.new("m")
    me.from_pydata(v, [], f)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    o = bpy.data.objects.new("m", me)
    S.collection.objects.link(o)
    me.materials.append(m)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    if bev:
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments, b.limit_method, b.angle_limit = bev, segs, "ANGLE", 0.5
    return o


def P(pts, depth, m, y=0.0, bev=0.06):                              # flat shape facing the camera
    return use(poly(pts, depth, "FFFFFF", y, bev), m)


def curve(pts, k=8):                                                # smooth line through points
    out = []
    p = [pts[0]] + list(pts) + [pts[-1]]
    for i in range(1, len(p) - 2):
        for j in range(k):
            t = j / k
            out.append(tuple(0.5 * (2 * p[i][n] + (p[i + 1][n] - p[i - 1][n]) * t + (2 * p[i - 1][n] - 5 * p[i][n] + 4 * p[i + 1][n] - p[i + 2][n]) * t * t + (3 * p[i][n] - p[i - 1][n] - 3 * p[i + 1][n] + p[i + 2][n]) * t ** 3) for n in (0, 1)))
    return out + [pts[-1]]


def lathe(prof, m, n=56, a0=0.0, a1=math.tau, smooth=True, turn=0.0, grow=0.0):
    full = a1 - a0 > math.tau - 0.01
    cols = n if full else n + 1
    v = [(math.cos(a0 + (a1 - a0) * i / n + turn) * max(r + grow, 0.001), math.sin(a0 + (a1 - a0) * i / n + turn) * max(r + grow, 0.001), z) for i in range(cols) for r, z in prof]
    k = len(prof)
    f = [(i * k + j, ((i + 1) % cols) * k + j, ((i + 1) % cols) * k + j + 1, i * k + j + 1) for i in range(n) for j in range(k - 1)]
    return mesh(v, f, m, smooth)


def inflate(outline, depth, m, k=1.0, rows=20, cz=0.0, power=0.55):  # pillow with this outline
    n = len(outline)
    v = []
    for r in range(rows + 1):
        a = r / rows * pi
        s = math.sin(a) ** power * k
        v += [(x * s, -math.cos(a) * depth * k, cz + (z - cz) * s) for x, z in outline]
    f = [(r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i) for r in range(rows) for i in range(n)]
    return mesh(v, f, m, True)


def frame(outer, inner, depth, m, y=0.0, bev=0.05):                  # ring between two outlines
    n = len(outer)
    v = [(x, y + s * depth / 2, z) for s in (-1, 1) for pts in (outer, inner) for x, z in pts]
    f = []
    for i in range(n):
        j = (i + 1) % n
        f += [(i, j, n + j, n + i), (2 * n + i, 3 * n + i, 3 * n + j, 2 * n + j), (i, 2 * n + i, 2 * n + j, j), (n + i, n + j, 3 * n + j, 3 * n + i)]
    return mesh(v, f, m, bev=bev)


def cut_gem(outline, m, y0, y1, k=0.62):                             # faceted stone: sloped sides, flat table
    n = len(outline)
    v = [(x, y0, z) for x, z in outline] + [(x * k, y1, z * k) for x, z in outline] + [(0, y1, 0)]
    f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [(n + i, n + (i + 1) % n, 2 * n) for i in range(n)]
    return mesh(v, f, m)


def sc(pts, k, dx=0, dz=0, kz=None):
    return [(x * k + dx, z * (kz or k) + dz) for x, z in pts]


def jewel(x, y, z, r, c):
    use(cyl((x, y, z), r * 1.35, r * 0.7, "FFFFFF", (pi / 2, 0, 0), bev=r * 0.2), gold())
    use(ball((x, y - r * 0.4, z), (r, r * 0.6, r), "FFFFFF"), M(shade(c, 0.25), shade(c, -0.2), emit=0.25, rough=0.12, coat=1))
    use(ball((x - r * 0.3, y - r * 0.92, z + r * 0.35), (r * 0.25, r * 0.1, r * 0.2), "FFFFFF"), SHINE())


def rivet(x, y, z, r=0.07, m=None):
    use(ball((x, y, z), r, "FFFFFF"), m or gold())


def spark(x, z, r, y=-2.0):
    P([(x + math.sin(i * pi / 4) * (r if i % 2 == 0 else r * 0.2), z + math.cos(i * pi / 4) * (r if i % 2 == 0 else r * 0.2)) for i in range(8)], 0.03, SHINE(1), y, 0)


FONT = None


def label(t, size, x, y, z, c="FFE45A", c2="FF9A1E"):
    global FONT
    FONT = bpy.data.fonts.load("C:/Windows/Fonts/ariblk.ttf")
    for m, off, dy in ((M("1C1240", "1C1240", rim=0, coat=0), 0.085, 0.12), (M(c, c2, emit=0.55, rim=0), 0.015, 0)):
        cu = bpy.data.curves.new("t", "FONT")
        cu.font, cu.body, cu.align_x, cu.align_y, cu.size, cu.extrude, cu.offset, cu.bevel_depth = FONT, t, "CENTER", "CENTER", size, 0.08, off, 0.02
        o = bpy.data.objects.new("t", cu)
        S.collection.objects.link(o)
        o.rotation_euler, o.location = (pi / 2, 0, 0), (x, y + dy, z)
        o.data.materials.append(m)


def put(make, at, scale, tilt=0, lean=0):
    old = set(S.objects)
    make()
    bpy.context.view_layer.update()
    m = Matrix.Translation(at) @ Matrix.Rotation(tilt, 4, "Y") @ Matrix.Rotation(lean, 4, "X") @ Matrix.Scale(scale, 4)
    for o in set(S.objects) - old:
        o.matrix_world = m @ o.matrix_world


# ---------------------------------------------------------------- symbols shared by runes and potion charms
BOLT = [(0.35, 1.5), (-0.85, -0.15), (-0.12, -0.15), (-0.45, -1.5), (0.9, 0.35), (0.12, 0.35), (0.75, 1.5)]
SHLD = [(0, 1.35), (0.55, 1.12), (1.15, 1.0), (1.1, -0.2), (0.7, -0.95), (0, -1.45), (-0.7, -0.95), (-1.1, -0.2), (-1.15, 1.0), (-0.55, 1.12)]
HEART = [(0.085 * 16 * math.sin(t) ** 3, 0.085 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))) for t in [i / 64 * math.tau for i in range(64)]]


def sym(kind, k, y, m, d=0.16):
    p = lambda pts, bev=0.025: P(sc(pts, k), d, m, y, bev * k * 1.5)
    if kind == "sword":
        p([(-0.17, -0.45), (0.17, -0.45), (0.17, 1.1), (0, 1.45), (-0.17, 1.1)])
        p([(-0.62, -0.72), (0.62, -0.72), (0.62, -0.48), (-0.62, -0.48)])
        p([(-0.12, -1.3), (0.12, -1.3), (0.12, -0.7), (-0.12, -0.7)])
        use(ball((0, y, -1.32 * k), 0.2 * k, "FFFFFF"), m)
    elif kind == "heart":
        p(sc(HEART, 0.88))
    elif kind == "cross":
        w = 0.36
        p([(-w, 1.1), (w, 1.1), (w, w), (1.1, w), (1.1, -w), (w, -w), (w, -1.1), (-w, -1.1), (-w, -w), (-1.1, -w), (-1.1, w), (-w, w)])
    elif kind == "hammer":
        p([(-1.05, 0.25), (-0.9, 1.1), (0.9, 1.1), (1.05, 0.25)], 0.06)
        p([(-0.18, -1.4), (0.18, -1.4), (0.18, 0.3), (-0.18, 0.3)])
    elif kind == "target":
        frame(ring(0.98 * k, 40), ring(0.7 * k, 40), d, m, y, 0.02)
        for a in range(4):
            x, z = math.cos(a * pi / 2), math.sin(a * pi / 2)
            p([(x * 1.0 + i * 0.12 * z + j * 0.42 * x, z * 1.0 + i * 0.12 * x + j * 0.42 * z) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        use(ball((0, y, 0), 0.22 * k, "FFFFFF"), m)
    elif kind == "burst":
        p(star(1.4, 0.45, 8))
    elif kind == "shield":
        frame(sc(SHLD, k), sc(SHLD, k * 0.72), d, m, y, 0.03 * k)
        p(sc(SHLD, 0.5))
    elif kind == "claws":
        for x, s in ((-0.62, 0.85), (0, 1.15), (0.62, 0.85)):
            p([(x + 0.42 * s, 1.15 * s), (x + 0.16 * s, -0.1), (x - 0.42 * s, -1.15 * s), (x - 0.1 * s, 0.1)])
    elif kind == "drop":
        p([(0, 1.45)] + ring(0.8, 24, 0, -0.4, 0.5, -pi - 0.5))
    elif kind == "thorns":
        for x, h, l in ((-0.75, 0.55, -0.35), (0, 1.35, 0), (0.75, 0.55, 0.35)):
            p([(x - 0.3, -0.75), (x + 0.3, -0.75), (x + l, h)])
        p([(-1.25, -1.12), (1.25, -1.12), (1.12, -0.7), (-1.12, -0.7)])
    elif kind == "phoenix":                                          # a flame between two raised wings
        fl = curve([(0, -1.35), (0.5, -0.95), (0.52, -0.3), (0.18, 0.35), (0.12, 1.45), (-0.3, 0.75), (-0.32, 0.2), (-0.55, -0.25), (-0.48, -0.95), (0, -1.35)], 5)[:-1]
        P(sc(fl, k), d, m, y, 0.02)
        for s in (-1, 1):
            for x0, z0, x1, z1 in ((0.72, -0.85, 1.05, -0.1), (0.78, -0.35, 1.32, 0.5), (0.62, 0.15, 1.3, 1.15)):
                p([(s * x, z) for x, z in ((x0, z0 - 0.22), (x1, z1), (x0 - 0.05, z0 + 0.32))][::s], 0.02)
    elif kind == "chevrons":
        for z in (-1.05, -0.2):
            p([(-0.95, z), (0, z + 0.85), (0.95, z), (0.95, z + 0.5), (0, z + 1.35), (-0.95, z + 0.5)])
    elif kind == "coin":
        frame(ring(1.15 * k, 40), ring(0.9 * k, 40), d, m, y, 0.02)
        p(star(0.72, 0.5))
    elif kind == "bolt":
        p(BOLT)
    elif kind == "star":
        p(star(1.35, 0.5))
    elif kind == "boot":
        p([(-0.65, 1.1), (0.15, 1.1), (0.2, -0.05), (1.1, -0.4), (1.25, -1.0), (-0.7, -1.0)], 0.08)
        for i in range(3):
            p([(-0.75, 0.75 - i * 0.42), (-1.45 + i * 0.15, 0.9 - i * 0.42), (-0.75, 0.45 - i * 0.42)])
    elif kind == "rays":
        p(star(1.35, 0.62, 12))


# ---------------------------------------------------------------- potions
def neck(c, z=0.95, r=0.36, cork=True):
    lathe(curve([(r * 0.98, z - 0.35), (r * 0.92, z), (r * 1.05, z + 0.2)], 5), M(shade(c, 0.72), shade(c, 0.35), rough=0.1, emit=0.2, coat=1))
    P([(-0.2, z - 0.2), (-0.1, z - 0.2), (-0.1, z + 0.08), (-0.2, z + 0.08)], 0.02, SHINE(0.8), -r * 1.05, 0)
    use(tor((0, 0, z - 0.33), r * 1.12, 0.085, "FFFFFF", (0, 0, 0)), gold())
    use(tor((0, 0, z + 0.2), r * 1.12, 0.1, "FFFFFF", (0, 0, 0)), gold())
    for i in range(10):
        a = i / 10 * math.tau
        rivet(math.cos(a) * r * 1.28, math.sin(a) * r * 1.28, z - 0.33, 0.05, M(shade(c, 0.4), c, emit=0.3))
    if cork:
        use(cyl((0, 0, z + 0.42), r * 0.86, 0.5, "FFFFFF", r2=r * 1.02, n=28, bev=0.07), M("D9975A", "8A4B22", rough=0.7, coat=0, grain=(4, 4, 4), bump=0.8))


def charm(kind, c, y, z=-0.45, r=0.52, k=0.27):                      # gold medal on the bottle
    r, k = r * 1.16, k * 1.24
    use(cyl((0, y, z), r, 0.14, "FFFFFF", (pi / 2, 0, 0), n=48, bev=0.05), gold())
    use(cyl((0, y - 0.05, z), r * 0.8, 0.1, "FFFFFF", (pi / 2, 0, 0), n=48, bev=0.02), M(shade(c, -0.15), shade(c, -0.6), rough=0.2))
    put(lambda: sym(kind, k, 0, M("FFF6CF", "FFD45A", 0.2, 0.2, 0.35), 0.12), (0, y - 0.12, z), 1)
    for i in range(8):
        a = i / 8 * math.tau + pi / 8
        rivet(math.cos(a) * r * 0.9, y - 0.07, z + math.sin(a) * r * 0.9, 0.035)


def bubbles(c, spots):
    for x, y, z, r in spots:
        use(ball((x, y, z), r, "FFFFFF"), M(shade(c, 0.65), shade(c, 0.35), emit=0.5, coat=1))
        use(ball((x - r * 0.3, y - r * 0.85, z + r * 0.35), r * 0.28, "FFFFFF"), SHINE())


def flask(prof, top, low, kind, fill=0.5, n=56, foot=True, front=None, spots=(), cz=-0.45, r=0.5, k=0.26, nz=0.95, nr=0.36, smooth=True, turn=0.0):
    pr = curve(prof, 8) if smooth else prof
    R = lambda z: next((a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1] + 1e-9) for a, b in zip(pr, pr[1:]) if a[1] <= z <= b[1]), 0)
    liq = [(q * 0.93, z + 0.03) for q, z in pr if z < fill]
    lathe([(0, liq[0][1])] + liq + [(R(fill) * 0.93, fill)], M(top, low, rough=0.2, emit=0.55, rim=0.3), n, smooth=smooth, turn=turn)
    lathe([(0, fill + 0.02), (R(fill) * 0.93, fill + 0.01)], M(shade(top, 0.55), shade(top, 0.4), emit=0.6), n, turn=turn)
    lathe(pr, GLASS(shade(top, 0.75)), n, smooth=smooth, turn=turn)
    zs = [(q, z) for q, z in pr if -0.75 < z < 0.42]
    if smooth and len(zs) > 1:                                       # curved window shine on the left, thin one on the right
        lathe(zs[len(zs) // 3:], SHINE(0.72), 8, math.radians(207), math.radians(222), grow=0.02)
        lathe(zs[len(zs) // 2:], SHINE(0.45), 6, math.radians(228), math.radians(233), grow=0.02)
        lathe(zs[:len(zs) // 2], SHINE(0.4, shade(top, 0.7)), 6, math.radians(322), math.radians(334), grow=0.02)
    if foot:
        z = pr[0][1]
        use(tor((0, 0, z + 0.06), max(q for q, h in pr if h < z + 0.12) * 0.98, 0.09, "FFFFFF", (0, 0, 0)), gold())
    y = front or -(R(cz) + 0.07)
    charm(kind, low, y, cz, r, k)
    bubbles(top, spots)
    neck(top, nz, nr)


def pillow(outline, top, low, kind, depth=0.72, cz=0.0, nz=1.0, mz=-0.15, spots=(), r=0.48, k=0.25, hl=((-0.62, 0.5),)):
    inflate(outline, depth, M(top, low, rough=0.18, emit=0.5, rim=0.35), 0.93, cz=cz)
    inflate(outline, depth, GLASS(shade(top, 0.75)), 1.0, cz=cz)
    for x, z in hl:
        use(ball((x, -depth * 0.82, z), (0.12, 0.05, 0.25), "FFFFFF", (0, 0.55, 0)), SHINE(0.85))
        use(ball((x - 0.12, -depth * 0.72, z - 0.36), (0.06, 0.04, 0.09), "FFFFFF"), SHINE(0.7))
    charm(kind, low, -depth - 0.02, mz, r, k)
    bubbles(top, spots)
    neck(top, nz)


ROUND = [(0.62, -1.3), (1.02, -0.95), (1.18, -0.4), (0.98, 0.15), (0.5, 0.5), (0.36, 0.65)]
BUB = ((0.62, -0.85, 0.05, 0.1), (0.72, -0.78, -0.25, 0.06), (0.45, -0.85, 0.3, 0.06), (-0.55, -0.95, -0.85, 0.07))


def potion_round(top, low, kind):
    flask(ROUND, top, low, kind, 0.25, spots=BUB)


def p_damage():                                                      # spiked red flask
    flask(ROUND, "FF4A4A", "A80A2A", "sword", 0.25, spots=BUB, k=0.29)
    for i in range(9):                                               # iron spikes around the belly
        a = i / 9 * math.tau + 0.17
        if math.sin(a) < -0.8:
            continue
        d = Vector((math.cos(a), math.sin(a), 0.0))
        use(cyl(d * 1.27 + Vector((0, 0, -0.4)), 0.17, 0.4, "FFFFFF", d.to_track_quat("Z", "Y").to_euler(), 0.01, 10, 0), steel())
    use(tor((0, 0, -0.4), 1.17, 0.07, "FFFFFF", (0, 0, 0)), gold())


def p_health():
    pillow(sc(HEART, 0.98, 0, -0.35), "4AB4FF", "1246C8", "cross", 0.8, -0.35, 1.0, -0.28, ((0.75, -0.66, 0.2, 0.1), (0.62, -0.68, -0.55, 0.07), (-0.55, -0.7, -0.6, 0.06)), k=0.3, hl=((-0.85, 0.32),))


def p_speed():                                                       # tall cone flask with wings
    flask([(1.02, -1.3), (1.12, -1.1), (0.92, -0.6), (0.62, 0.0), (0.38, 0.5), (0.34, 0.65)], "5CF07A", "0E8A3E", "boot", 0.1, spots=((0.5, -0.62, -0.2, 0.08), (0.7, -0.72, -0.85, 0.1), (-0.72, -0.72, -0.95, 0.06)), cz=-0.68, r=0.5, k=0.27)
    for s in (-1, 1):
        for i in range(4):
            a = 0.15 + i * 0.3
            L = 1.0 - i * 0.16
            bx, bz = 0.55 + i * 0.05, 0.12 - i * 0.16
            c_, d_ = math.cos(a), math.sin(a) * 0.9 + 0.25
            P([(s * (bx + u * c_ - v * d_), bz + u * d_ + v * c_) for u, v in ((0, 0.13), (L * 0.7, 0.18), (L, 0.0), (L * 0.7, -0.13), (0, -0.13))][::s], 0.12, WHITE(), 0.05 + i * 0.05, 0.04)


def p_crit():                                                        # star bottle
    o = curve(star(1.5, 0.66) + [star(1.5, 0.66)[0]], 5)[:-1]
    pillow(sc(o, 0.95, 0, -0.35), "FFD83E", "E07A00", "target", 0.7, -0.35, 1.05, -0.35, ((0.82, -0.42, -0.08, 0.08), (-0.6, -0.42, -1.0, 0.07), (0.62, -0.42, -1.05, 0.06)), k=0.28, hl=((-0.52, 0.12),))


def p_haste():                                                       # flame-shaped drop
    flask([(0.45, -1.3), (0.95, -1.0), (1.12, -0.55), (0.85, -0.02), (0.52, 0.32), (0.36, 0.65)], "FF9A3C", "C8280A", "bolt", 0.15, spots=((0.66, -0.75, -0.1, 0.09), (0.8, -0.7, -0.5, 0.06), (-0.62, -0.85, -0.98, 0.07)), cz=-0.55, k=0.27)
    for s in (-1, 1):                                                # flames licking up the sides
        for k_, dx, y in ((1.0, 0, 0.12), (0.62, 0.12, 0.0)):
            P([(s * (dx + x * (1 if k_ == 1 else 0.85)), -1.2 + z * k_) for x, z in ((0.55, 0), (1.1, 0.12), (1.42, 0.7), (1.32, 1.25), (1.58, 1.85), (1.02, 1.35), (0.98, 0.8), (0.8, 0.5))][::s], 0.16, M("FFD23A", "FF4A0A", emit=0.7) if k_ == 1 else M("FFF3A0", "FFB01E", emit=0.8), y, 0.05)


def p_shield():
    pillow(sc(SHLD, 1.0, 0, -0.35), "93A4FF", "3A34C8", "shield", 0.62, -0.35, 1.12, -0.3, ((0.72, -0.5, 0.18, 0.08), (0.45, -0.5, -1.0, 0.07), (-0.66, -0.52, -0.75, 0.06)), k=0.28, hl=((-0.72, 0.35),))
    frame(sc(SHLD, 1.1, 0, -0.35), sc(SHLD, 0.98, 0, -0.35), 0.3, steel(), 0, 0.05)
    for x, z in ((1.12, 0.62), (-1.12, 0.62), (0.98, -0.95), (-0.98, -0.95), (0, -1.86)):
        rivet(x, -0.2, z, 0.08)


def p_energy():                                                      # tall hex can with glowing rings
    flask([(0.78, -1.45), (0.9, -1.3), (0.9, 0.28), (0.72, 0.5), (0.36, 0.65)], "4AF0FF", "0A6AC8", "bolt", 0.2, 6, spots=((0.5, -0.85, -0.05, 0.08), (0.3, -0.86, 0.1, 0.05), (-0.45, -0.85, 0.05, 0.06)), front=-0.86, cz=-0.55, smooth=False, turn=0, foot=False)
    for z in (-1.32, 0.3):
        use(cyl((0, 0, z), 0.98, 0.18, "FFFFFF", n=6, bev=0.05), gold())
    P([(-0.62, 0.05), (-0.48, 0.05), (-0.48, -1.05), (-0.62, -1.05)], 0.02, SHINE(0.75), -0.82, 0)
    P([(-0.4, 0.05), (-0.34, 0.05), (-0.34, -0.1), (-0.4, -0.1)], 0.02, SHINE(0.6), -0.82, 0)


def p_gold():                                                        # squat flask full of coins
    flask([(0.85, -1.2), (1.28, -0.85), (1.32, -0.45), (1.0, 0.05), (0.52, 0.38), (0.36, 0.65)], "FFE35A", "D88A00", "coin", 0.0, spots=((0.7, -0.95, -0.12, 0.07),), cz=-0.5, r=0.52, k=0.3)
    for x, y, z, a in ((-0.95, -0.95, -1.05, 0.3), (0.85, -1.05, -1.1, -0.35), (1.25, -0.6, -1.0, 0.6), (-1.35, -0.4, -1.1, 0.2)):
        put(lambda: v_coin(0.34), (x, y, z), 1, a, -0.3)


# ---------------------------------------------------------------- runes
DIA = [(0, 1.5), (0.62, 0.78), (1.2, 0), (0.62, -0.78), (0, -1.5), (-0.62, -0.78), (-1.2, 0), (-0.62, 0.78)]


def rune(c, kind, rank, k=0.48):
    m = steel() if rank == 0 else gold()
    if rank == 3:                                                    # Legendary: sun rays behind
        for i in range(16):
            a = i / 16 * math.tau
            r0, r1, w_ = 1.0, 1.75 if i % 2 == 0 else 1.5, 0.13
            P([(math.sin(a) * r0 + math.cos(a) * w_, math.cos(a) * r0 - math.sin(a) * w_), (math.sin(a) * r1, math.cos(a) * r1), (math.sin(a) * r0 - math.cos(a) * w_, math.cos(a) * r0 + math.sin(a) * w_)], 0.18, M("FFE98A", "FFA51E", 0.3, 0.25, 0.35), 0.35, 0.03)
    if rank == 2:                                                    # Epic: crystal shards on the sides
        for s in (-1, 1):
            for a, L, z in ((0.55, 0.95, 0.42), (1.15, 0.8, 0.0), (0.5, 0.75, -0.42)):
                a_ = a if z >= 0 else pi - a
                put(lambda: crystal2(0.17, L, c), (s * (0.98 - abs(z) * 0.6), 0.2, z), 1, s * a_)
    if rank == 1:                                                    # Rare: metal points
        for s in (-1, 1):
            for z in (-0.62, 0.62):
                P([(s * 0.62, z * 1.35), (s * 1.18, z * 1.75), (s * 0.98, z * 0.6)], 0.24, m, 0.1, 0.05)
    P(sc(DIA, 1.0), 0.35, stone(shade(c, -0.68)), 0.12, 0.08)
    frame(sc(DIA, 1.06), sc(DIA, 0.82), 0.46, m, 0, 0.07)
    frame(sc(DIA, 0.86), sc(DIA, 0.79), 0.3, M(shade(c, -0.7), shade(c, -0.8), rim=0), -0.12, 0.02)
    cut_gem(sc(DIA, 0.8), M(shade(c, 0.12), shade(c, -0.42), rough=0.12, emit=0.38, coat=1, rim=0.1), -0.16, -0.44, 0.74)
    P([(-0.42, 0.52), (-0.08, 0.94), (-0.02, 0.8), (-0.32, 0.44)], 0.02, SHINE(0.55), -0.44, 0)
    # the sign: dark cut-out behind, bright raised one in front
    sym(kind, k * 1.0, -0.62, M("FFFFFF", shade(c, 0.78), rough=0.2, emit=0.55, rim=0), 0.18)
    put(lambda: sym(kind, k * 1.13, 0, M(shade(c, -0.6), shade(c, -0.72), rim=0, coat=0), 0.06), (0.02, -0.47, -0.03), 1)
    for x, z in ((0, 1.5), (0, -1.5), (1.2, 0), (-1.2, 0)):
        jewel(x * 0.98, -0.24, z * 0.98, 0.15 if rank else 0.12, c if rank else "9FE0FF")
    for x, z in ((0.6, 0.76), (-0.6, 0.76), (0.6, -0.76), (-0.6, -0.76)):
        rivet(x * 0.95, -0.24, z * 0.95, 0.07, m)


def crystal2(r, h, c, n=6, emit=0.4):                               # faceted, brighter at the tip, dark at the root
    random.seed(int(r * 1000 + h * 77))
    prof = ((r * 0.7, 0), (r, h * 0.28), (r * 0.86, h * 0.7), (0.001, h))
    v = [(math.cos(i / n * math.tau + 0.3) * q, math.sin(i / n * math.tau + 0.3) * q, z + (0.08 * h * random.uniform(-1, 1) if 0 < j < 3 else 0)) for i in range(n) for j, (q, z) in enumerate(prof)]
    f = [(i * 4 + j, ((i + 1) % n) * 4 + j, ((i + 1) % n) * 4 + j + 1, i * 4 + j + 1) for i in range(n) for j in range(3)]
    mesh(v, f, M(shade(c, 0.22), shade(c, -0.42), rough=0.1, emit=emit, coat=1, rim=0.1), bev=0.012, segs=1)


def shards(c, rock, deco=None):
    for x, y, z, r, h, a in ((0, 0.1, 0, 0.5, 2.7, 0.04), (-0.55, 0.0, 0, 0.36, 1.95, -0.4), (0.58, 0.0, 0, 0.38, 2.05, 0.38), (-0.85, -0.15, 0, 0.26, 1.35, -0.85), (0.9, -0.15, 0, 0.26, 1.4, 0.85), (0.22, -0.45, 0, 0.3, 1.25, 0.16), (-0.32, -0.5, 0, 0.22, 0.9, -0.22)):
        put(lambda: crystal2(r, h, c), (x, y, z), 1, a)
    random.seed(6)
    for i in range(11):
        a = i / 11 * math.tau
        use(ball((math.cos(a) * 1.0, math.sin(a) * 0.55, -0.05 + random.uniform(-0.08, 0.06)), (0.42, 0.36, 0.3), "FFFFFF", (random.random(), random.random(), i), low=True), stone(rock if i % 2 else shade(rock, -0.2)))
    if deco:
        deco()
    spark(-0.95, 1.85, 0.3)
    spark(1.15, 1.75, 0.2)


# ---------------------------------------------------------------- crates
def chest(wd, metal, gem, opened=False, lockc="keyhole"):
    W, D = 2.6, 1.7
    use(box((0, 0, -0.3), (W - 0.16, D - 0.16, 1.2), "FFFFFF"), M(shade(wd, -0.75), rim=0))
    for i in range(4):                                               # planks
        z = -0.76 + i * 0.31
        use(box((0, 0, z), (W, D, 0.28), "FFFFFF", bev=0.05), wood(shade(wd, (0.08, -0.08, 0.12, 0.0)[i]) if i != 1 else shade(wd, -0.12)))
    hinge = (0, D / 2 - 0.05, 0.42)

    def lid():
        R = D / 2
        for i in range(7):
            a = (i + 0.5) / 7 * pi
            y, z = -math.cos(a) * (R - 0.09), math.sin(a) * (R - 0.09) * 0.92
            o = use(box((0, y, z), (W, 0.4, 0.2), "FFFFFF", (pi / 2 - a + 0.0 + pi, 0, 0), 0.05), wood(shade(wd, (0.1, -0.1, 0.06, -0.04, 0.14, -0.1, 0.05)[i]) if i % 2 == 0 else shade(wd, -0.12)))
            o.rotation_euler = (-(pi / 2 - a), 0, 0)
        for s in (-1, 1):
            o = use(cyl((s * (W / 2 - 0.1), 0, 0), R - 0.08, 0.14, "FFFFFF", (0, pi / 2, 0), n=40, bev=0.02), wood(shade(wd, -0.2)))
        for x in (-1.12, 0, 1.12):
            pts = ring(R + 0.07, 24, 0, 0, 0, pi)
            inn = ring(R - 0.12, 24, 0, 0, 0, pi)
            v = [(x + sx * 0.17, py, pz * 0.94) for sx in (-1, 1) for ps in (pts, inn) for py, pz in ps]
            n = len(pts)
            f = []
            for i in range(n - 1):
                f += [(i, i + 1, n + i + 1, n + i), (2 * n + i, 2 * n + i + 1, 3 * n + i + 1, 3 * n + i), (i, i + 1, 2 * n + i + 1, 2 * n + i)]
            mesh(v, f, metal, True, 0.03, 2)
            for t in (0.18, 0.4, 0.62, 0.82):
                a = pi - t * pi
                rivet(x, math.cos(a) * (R + 0.08), math.sin(a) * (R + 0.08) * 0.94, 0.06, metal)
        use(box((0, 0, 0.0), (W + 0.12, D + 0.1, 0.16), "FFFFFF", bev=0.05), metal)

    if opened:
        put(lid, (0, D / 2 + 0.35, 1.05), 1, 0, -1.25)
        use(box((0, 0, 0.36), (W - 0.3, D - 0.3, 0.12), "FFFFFF"), M(shade(gem, 0.75), gem, emit=2.2))
    else:
        put(lid, (0, 0, 0.42), 1)
    use(box((0, 0, 0.3), (W + 0.1, D + 0.08, 0.16), "FFFFFF", bev=0.05), metal)
    use(box((0, 0, -0.93), (W + 0.12, D + 0.1, 0.18), "FFFFFF", bev=0.05), metal)
    for x in (-1.12, 1.12):
        use(box((x, 0, -0.3), (0.36, D + 0.12, 1.3), "FFFFFF", bev=0.05), metal)
        for z in (-0.72, -0.3, 0.1):
            rivet(x, -D / 2 - 0.07, z, 0.065, metal)
    for x in (-1.15, 1.15):
        use(ball((x, -D / 2 + 0.1, -1.08), (0.2, 0.2, 0.14), "FFFFFF"), metal)
    z = 0.12 if opened else 0.3
    P(sc(SHLD, 0.4, 0, z), 0.2, metal, -D / 2 - 0.08, 0.05)
    P(sc(SHLD, 0.29, 0, z), 0.12, M(shade(gem, 0.3), shade(gem, -0.35), rough=0.12, emit=0.7, coat=1), -D / 2 - 0.17, 0.04)
    use(ball((0, -D / 2 - 0.25, z + 0.07), (0.075, 0.04, 0.075), "FFFFFF"), M("1A1030", rim=0))
    P([(-0.035, z + 0.05), (0.035, z + 0.05), (0.06, z - 0.16), (-0.06, z - 0.16)], 0.04, M("1A1030", rim=0), -D / 2 - 0.25, 0)


def leaf(x, y, z, r, a, c="5DD04A"):
    P([(x + math.cos(a) * u * r - math.sin(a) * v * r, z + math.sin(a) * u * r + math.cos(a) * v * r) for u, v in ((-1, 0), (-0.4, 0.42), (0.35, 0.4), (1.1, 0), (0.35, -0.4), (-0.4, -0.42))], 0.07, M(shade(c, 0.2), shade(c, -0.35)), y, 0.03)


def c_moss():
    chest("8A5A34", M("B9C48A", "5E6B3A", 0.3, 0.4), "8CFF4A")
    random.seed(12)
    for i in range(26):                                              # moss along the lid and base
        x = random.uniform(-1.3, 1.3)
        a = random.uniform(0.25, 0.75) * pi
        use(ball((x, -math.cos(a) * 0.82, 0.42 + math.sin(a) * 0.86), (0.24, 0.2, 0.11), "FFFFFF", (a - pi / 2, 0, 0), low=True), M("7BE04E", "3A8A2A", rough=0.8, coat=0))
    for x, z, a in ((-0.75, 0.25, 0.5), (-0.55, -0.1, -0.7), (-0.8, -0.45, 0.4), (-0.5, -0.75, -0.4), (0.62, 0.2, 2.4), (0.8, -0.15, 3.6), (0.55, -0.55, 2.7)):
        leaf(x, -0.98, z, 0.22, a)
    for x, y, r in ((-1.05, -0.95, 0.3), (-0.72, -1.05, 0.2), (1.2, -0.95, 0.24)):   # mushrooms
        use(cyl((x, y, -0.95), r * 0.35, r * 1.4, "FFFFFF", bev=0.03), M("FFF3DC", "D8B88A"))
        use(ball((x, y, -0.95 + r * 0.75), (r, r, r * 0.7), "FFFFFF"), M("FF5A4A", "B0141E"))
        for dx, dz in ((-0.4, 0.95), (0.3, 1.15), (0.55, 0.75)):
            use(ball((x + dx * r, y - r * 0.8, -0.95 + r * dz), r * 0.17, "FFFFFF"), WHITE())


def c_sun():
    chest("D98A3E", gold(), "FFB01E")
    P([(math.sin(i / 24 * math.tau) * (0.62 if i % 2 == 0 else 0.44), 0.98 + math.cos(i / 24 * math.tau) * (0.62 if i % 2 == 0 else 0.44)) for i in range(24)], 0.16, gold(), -0.62, 0.03)
    use(ball((0, -0.7, 0.98), (0.34, 0.16, 0.34), "FFFFFF"), M("FF6A3A", "C8180A", emit=0.4, coat=1))
    use(ball((-0.12, -0.87, 1.1), (0.08, 0.03, 0.06), "FFFFFF"), SHINE())
    for x in (-0.58, 0.58):
        jewel(x, -0.92, -0.32, 0.14, "2AD0E8")
    random.seed(5)
    for i in range(16):                                              # sand and spilled coins
        a = i / 16 * math.tau
        use(ball((math.cos(a) * 1.45, math.sin(a) * 0.9 - 0.1, -1.1), (0.45, 0.4, 0.16), "FFFFFF"), M("FFE0A0", "D9A050", rough=0.8, coat=0))
    for x, y, t, l in ((-1.15, -1.25, 0.2, -0.9), (-0.7, -1.35, -0.4, -0.5), (1.1, -1.25, 0.5, -0.6)):
        put(lambda: v_coin(0.27), (x, y, -0.92), 1, t, l)


def c_rime():
    chest("4A86D8", M("F2FAFF", "8FB6E8", 0.4, 0.2, 0.05), "5AE8FF")
    random.seed(8)
    for i in range(26):                                              # snow cap
        x, a = random.uniform(-1.25, 1.25), random.uniform(0.38, 0.62) * pi
        use(ball((x, -math.cos(a) * 0.8, 0.45 + math.sin(a) * 0.86), (0.34, 0.3, 0.15), "FFFFFF"), M("FFFFFF", "C2DCFF", rough=0.6, emit=0.1))
    for i in range(12):                                              # icicles under the rim
        x = -1.25 + i * 0.227
        if abs(x) < 0.4:
            continue
        h = (0.34, 0.55, 0.42, 0.62)[i % 4]
        use(cyl((x, -0.95, 0.24 - h / 2), 0.09, h, "FFFFFF", (pi, 0, 0), 0.005, 8, 0), M("F4FDFF", "7FD0FF", rough=0.1, emit=0.3))
    for x, h, a in ((-1.35, 1.1, -0.35), (-1.1, 0.8, 0.1), (1.35, 1.2, 0.35), (1.12, 0.8, -0.05)):
        put(lambda: crystal2(0.2, h, "4AC8FF"), (x, -1.0, -1.1), 1, a)


def c_rune():
    chest("7A48D8", gold(), "D07AFF", True)
    put(lambda: rune("FF3E9A", "burst", 1), (-0.88, 0.15, 1.15), 0.5, -0.38)
    put(lambda: rune("3FA8FF", "shield", 1), (0.88, 0.15, 1.15), 0.5, 0.38)
    put(lambda: rune("FFC21E", "target", 3), (0, -0.1, 1.45), 0.6)


def c_potion():
    chest("D8489E", gold(), "8AF6FF", True)
    put(p_damage, (-0.86, 0.1, 1.05), 0.5, -0.3)
    put(p_speed, (0.88, 0.1, 1.1), 0.5, 0.3)
    put(p_health, (0, -0.15, 1.3), 0.6)


# ---------------------------------------------------------------- symbols
def v_coin(r=1.3):
    use(cyl((0, 0, 0), r, r * 0.26, "FFFFFF", (pi / 2, 0, 0), n=60, bev=0.05 * r), gold())
    for i in range(36):
        a = i / 36 * math.tau
        use(box((math.cos(a) * r, 0, math.sin(a) * r), (0.05 * r, r * 0.2, 0.07 * r), "FFFFFF", (0, -a, 0), 0.01), gold())
    use(tor((0, -r * 0.13, 0), r * 0.86, r * 0.07, "FFFFFF"), M("FFEFA0", "FFB62E", 0.4, 0.2, 0.15))
    use(cyl((0, -r * 0.12, 0), r * 0.78, r * 0.06, "FFFFFF", (pi / 2, 0, 0), n=48), M("FFB62E", "D8740A", 0.4, 0.3, 0.1))
    P(sc(star(1, 0.5), r * 0.56), r * 0.14, M("FFF6BE", "FFC83A", 0.3, 0.2, 0.25), -r * 0.17, r * 0.05)


def v_coin_shine():
    v_coin()
    P([(-0.95, 0.25), (-0.25, 0.95), (-0.08, 0.95), (-0.95, 0.08)], 0.02, SHINE(0.4), -0.32, 0)
    spark(0.85, 0.95, 0.36)


def v_gem():
    c = "D04CFF"
    n = 8
    rings = [(0.001, -1.35), (0.72, -0.35), (1.32, 0.42), (1.05, 0.82), (0.7, 0.98), (0.001, 0.98)]
    v = [(math.cos((i + (0.5 if j % 2 else 0)) / n * math.tau) * r, math.sin((i + (0.5 if j % 2 else 0)) / n * math.tau) * r, z) for j, (r, z) in enumerate(rings) for i in range(n)]
    f = []
    for j in range(len(rings) - 1):
        for i in range(n):
            a, b, c_, d = j * n + i, j * n + (i + 1) % n, (j + 1) * n + i, (j + 1) * n + (i + 1) % n
            f += [(a, b, c_), (b, d, c_)] if j % 2 else [(a, b, d), (a, d, c_)]
    o = mesh(v, f, M("F0A8FF", "7A18D8", rough=0.08, emit=0.3, coat=1, rim=0))
    for k in (M("FFD8FF", "C85CFF", rough=0.08, emit=0.45, coat=1, rim=0), M("C04CFF", "5A0EB8", rough=0.08, emit=0.25, coat=1, rim=0)):
        o.data.materials.append(k)
    random.seed(2)
    for p in o.data.polygons:
        p.material_index = random.choice((0, 0, 1, 2))
    spark(-0.72, 0.72, 0.42)
    spark(0.8, -0.35, 0.22)


def v_gear():
    n = 9
    pts = []
    for i in range(n):
        a = i / n * math.tau
        for da, r in ((-0.23, 1.05), (-0.15, 1.45), (0.15, 1.45), (0.23, 1.05)):
            pts.append((math.sin(a + da) * r, math.cos(a + da) * r))
    m = len(pts)
    frame(pts, [(math.sin(math.atan2(x, z)) * 0.5, math.cos(math.atan2(x, z)) * 0.5) for x, z in pts], 0.5, steel(), 0, 0.07)
    use(tor((0, -0.24, 0), 0.92, 0.06, "FFFFFF"), M("A8B6DC", "5C6A98", 0.5, 0.3))
    use(tor((0, -0.2, 0), 0.52, 0.15, "FFFFFF"), gold())
    for i in range(n):
        a = (i + 0.5) / n * math.tau
        rivet(math.sin(a) * 0.76, -0.25, math.cos(a) * 0.76, 0.06, iron())


def v_crown(vip=False):
    n = 60
    out = []
    for i in range(n):
        a = i / n * math.tau - pi / 2
        t = (i / n * 6) % 1
        h = 0.55 + 1.15 * abs(1 - 2 * t) ** 1.3
        out.append((a, h))
    v, f = [], []
    for g in (0, 1):
        for a, h in out:
            for z in (0, 0.35, h):
                r = 1.12 + z * 0.24 - g * 0.13
                v.append((math.cos(a) * r, math.sin(a) * r, z))
    for g in (0, 1):
        for i in range(n):
            for j in (0, 1):
                a, b = g * n * 3 + i * 3 + j, g * n * 3 + ((i + 1) % n) * 3 + j
                f.append((a, b, b + 1, a + 1))
    for i in range(n):
        j = (i + 1) % n
        f.append((i * 3 + 2, j * 3 + 2, n * 3 + j * 3 + 2, n * 3 + i * 3 + 2))
    mesh(v, f, gold(), True)
    use(ball((0, 0, 0.35), (1.02, 1.02, 0.85), "FFFFFF"), M("E8385A", "7A0A2E", rough=0.7, coat=0))
    for z, r in ((0.0, 0.11), (0.42, 0.075)):
        use(tor((0, 0, z), 1.16 + z * 0.24, r, "FFFFFF", (0, 0, 0)), M("FFE98A", "FFA51E", 0.45, 0.22, 0.12))
    cols = ("FF3A5A", "3AB4FF", "4AE070", "FF3A5A", "3AB4FF", "4AE070")
    for i in range(6):
        a = i / 6 * math.tau - pi / 2
        use(ball((math.cos(a) * 1.55, math.sin(a) * 1.55, 1.82), 0.17, "FFFFFF"), M("FFF6D0", "FFC04A", 0.2, 0.15, 0.2))
        for b in (a, a + pi / 6):
            big = b == a
            use(ball((math.cos(b) * 1.24, math.sin(b) * 1.24, 0.21), (0.15 if big else 0.08,) * 3, "FFFFFF"), M(shade(cols[i], 0.3), shade(cols[i], -0.25), emit=0.35, coat=1, rough=0.1) if big else WHITE())
    spark(-0.95, 1.35, 0.3)


def v_play():
    o = [(-0.85, -1.2), (1.2, 0), (-0.85, 1.2)]
    P(sc(o, 1.0), 0.6, M("FFFFFF", "A8E8B8", emit=0.25), 0, 0.22)
    P(sc(o, 0.66, -0.02), 0.2, M("FFFFFF", "D8FFE0", emit=0.6), -0.26, 0.1)


def v_backpack():
    lt, dk = M("F79A44", "B8501A", rough=0.5, coat=0.2, grain=(3, 3, 3), bump=0.15), M("C8641E", "7A2E0E", rough=0.55, coat=0.1, grain=(3, 3, 3), bump=0.15)
    use(box((0, 0, 0), (1.9, 1.1, 2.0), "FFFFFF", bev=0.4), dk)
    use(box((0, -0.12, 0.62), (2.0, 1.15, 0.95), "FFFFFF", bev=0.32), lt)
    use(box((0, -0.55, -0.42), (1.35, 0.55, 0.95), "FFFFFF", bev=0.2), lt)
    use(box((0, -0.62, -0.08), (1.42, 0.55, 0.3), "FFFFFF", bev=0.12), dk)
    for x in (-0.5, 0.5):
        use(box((x, -0.7, 0.42), (0.2, 0.1, 0.9), "FFFFFF", bev=0.04), M("7A3A1A", "4A1E0E", rough=0.6, coat=0.1))
        frame([(x - 0.2, 0.2), (x + 0.2, 0.2), (x + 0.2, -0.12), (x - 0.2, -0.12)], [(x - 0.11, 0.12), (x + 0.11, 0.12), (x + 0.11, -0.04), (x - 0.11, -0.04)], 0.1, gold(), -0.93, 0.03)
    jewel(0, -0.86, -0.45, 0.17, "3AB4FF")
    use(cyl((0, 0.05, 1.25), 0.3, 2.1, "FFFFFF", (0, pi / 2, 0), n=28, bev=0.1), M("6AC8F0", "2A6AB8", rough=0.6, coat=0))   # bedroll
    for x in (-0.62, 0.62):
        use(tor((x, 0.05, 1.25), 0.31, 0.06, "FFFFFF", (0, pi / 2, 0)), M("7A3A1A", "4A1E0E"))
    for s in (-1, 1):
        use(box((s * 1.02, 0, -0.45), (0.42, 0.75, 0.85), "FFFFFF", bev=0.17), lt)


def v_skull():
    bone = M("FFFFFF", "B8B6DC", rough=0.45, coat=0.3)
    use(ball((0, 0, 0.4), (1.2, 1.05, 1.05), "FFFFFF"), bone)
    use(box((0, -0.3, -0.62), (1.25, 0.95, 0.75), "FFFFFF", bev=0.25), bone)
    for s in (-1, 1):
        use(ball((s * 0.72, -0.55, -0.15), (0.38, 0.35, 0.27), "FFFFFF"), bone)
        use(ball((s * 0.46, -0.86, 0.25), (0.37, 0.22, 0.38), "FFFFFF", (0, s * 0.25, 0)), M("2A1A4A", "0C0820", rim=0, rough=0.6))
        use(ball((s * 0.44, -1.06, 0.2), (0.13, 0.08, 0.14), "FFFFFF"), M("FF6AF0", "C020FF", emit=2.5))
        P([(s * x, z) for x, z in ((0.12, 0.62), (0.85, 0.88), (0.9, 0.72), (0.2, 0.45))][::s], 0.25, bone, -0.88, 0.05)
    P([(-0.15, -0.38), (0, -0.28), (0.15, -0.38), (0, -0.02)], 0.2, M("1A1030", rim=0), -1.02, 0.02)
    for x in (-0.45, -0.15, 0.15, 0.45):
        use(box((x, -0.72, -0.98), (0.26, 0.26, 0.36), "FFFFFF", bev=0.07), bone)


def v_cart():
    for x, y, r, h, a, c in ((-0.25, 0.1, 0.3, 1.5, -0.2, "D04CFF"), (0.35, 0.1, 0.34, 1.7, 0.1, "3FC8FF"), (0.85, 0.1, 0.26, 1.3, 0.35, "5FE04A")):
        put(lambda: crystal2(r, h, c), (x, y, 0.35), 1, a)
    put(lambda: v_coin(0.42), (0.05, -0.3, 0.85), 1, -0.2)
    P([(-0.95, 0.8), (1.4, 0.8), (1.08, -0.42), (-0.68, -0.42)], 0.95, M("FFB83E", "D8600A", 0.25, 0.3, 0.1), 0, 0.12)
    P([(-1.05, 0.92), (1.5, 0.92), (1.45, 0.66), (-1.0, 0.66)], 1.1, gold(), 0, 0.08)
    for x in (-0.45, 0.05, 0.55, 1.0):
        k = (x - 0.2) * 0.12
        P([(x - 0.08 + k, 0.6), (x + 0.08 + k, 0.6), (x + 0.06 - k, -0.3), (x - 0.06 - k, -0.3)], 0.05, M("9A3E0A", "7A2A0A", rim=0), -0.5, 0.02)
    P([(-1.75, 1.35), (-1.75, 1.08), (-1.2, 1.08), (-0.78, -0.85), (-0.5, -0.78), (-0.98, 1.35)], 0.22, steel(), 0, 0.07)
    use(cyl((-1.7, 0, 1.22), 0.17, 0.9, "FFFFFF", (pi / 2, 0, 0), bev=0.06), M("E8385A", "8A0A2E"))
    use(box((0.15, 0, -0.8), (1.75, 0.5, 0.2), "FFFFFF"), steel())
    for x in (-0.42, 0.88):
        use(cyl((x, -0.25, -1.22), 0.36, 0.26, "FFFFFF", (pi / 2, 0, 0), bev=0.07), M("4A4A70", "20203C"))
        use(cyl((x, -0.36, -1.22), 0.2, 0.16, "FFFFFF", (pi / 2, 0, 0), bev=0.04), steel())


def turned(pts, a, o=(0, 0)):
    return [(o[0] + x * math.cos(a) + z * math.sin(a), o[1] - x * math.sin(a) + z * math.cos(a)) for x, z in pts]


def v_tools():
    for s in (1, -1):
        a = s * pi / 4
        y = 0.28 * s
        f = lambda pts: turned(pts, a)
        hd = M("C8803E", "7A3E1A", rough=0.55, coat=0.2, grain=(5, 2, 2), bump=0.4)
        P(f([(-0.14, -1.6), (0.14, -1.6), (0.12, 1.2), (-0.12, 1.2)]), 0.28, hd, y, 0.07)
        for z in (-1.35, -1.15, -0.95):
            P(f([(-0.18, z - 0.07), (0.18, z - 0.07), (0.18, z + 0.07), (-0.18, z + 0.07)]), 0.36, M("3A6AD8" if s > 0 else "D83A5A"), y, 0.05)
        P(f([(-0.2, -1.78), (0.2, -1.78), (0.2, -1.55), (-0.2, -1.55)]), 0.4, gold(), y, 0.07)
        if s > 0:
            P(f([(-0.72, 0.82), (0.6, 0.82), (0.78, 0.95), (0.78, 1.45), (0.6, 1.58), (-0.72, 1.58)]), 0.78, steel(), y, 0.1)
            P(f([(-0.92, 0.74), (-0.6, 0.74), (-0.6, 1.66), (-0.92, 1.66)]), 0.9, M("AEBBE0", "5A6690", 0.5, 0.3), y, 0.08)
            P(f([(-0.2, 0.7), (0.2, 0.7), (0.2, 1.7), (-0.2, 1.7)]), 0.86, gold(), y, 0.06)
        else:
            P(f([(-1.35, 0.55), (-0.85, 1.15), (-0.25, 1.48), (0.25, 1.48), (0.85, 1.15), (1.35, 0.55), (0.75, 0.95), (0.22, 1.08), (-0.22, 1.08), (-0.75, 0.95)]), 0.36, steel(), y, 0.07)
            P(f([(-0.24, 0.98), (0.24, 0.98), (0.24, 1.6), (-0.24, 1.6)]), 0.5, gold(), y, 0.06)


ARROW = [(0, 1.45), (1.3, 0.12), (0.56, 0.12), (0.56, -1.3), (-0.56, -1.3), (-0.56, 0.12), (-1.3, 0.12)]


def v_uparrow(c="A64CFF"):
    P(ARROW, 0.6, gold(), 0, 0.13)
    P([(0, 1.12), (0.88, 0.28), (0.4, 0.28), (0.4, -1.12), (-0.4, -1.12), (-0.4, 0.28), (-0.88, 0.28)], 0.3, M(shade(c, 0.3), shade(c, -0.35), rough=0.12, emit=0.5, coat=1), -0.24, 0.08)
    P([(-0.62, 0.42), (-0.05, 0.98), (0.02, 0.86), (-0.42, 0.42)], 0.02, SHINE(0.7), -0.41, 0)


def v_upgrades():                                                    # green arrow above two steps, gold star
    for i, z in enumerate((-1.55, -0.95)):
        k = 1.0 - i * 0.0
        pts = [(-1.2, z), (0, z + 0.85), (1.2, z), (1.2, z + 0.42), (0, z + 1.27), (-1.2, z + 0.42)]
        P(pts, 0.5, M("7CFFA0" if i else "3FD870", "0E8A44" if i else "0A6A38", emit=0.35, coat=1), 0.1 * (1 - i), 0.1)
    put(lambda: v_uparrow("3FE070"), (0, -0.1, 0.72), 0.82)


def fstar(r, k, n, m, d, y=0, cz=0):                                 # star with ridges
    p = star(r, k, n)
    v = [(x, y, z + cz) for x, z in p] + [(0, y - d, cz), (0, y + d, cz)]
    N = len(p)
    mesh(v, [(i, (i + 1) % N, N) for i in range(N)] + [(i, (i + 1) % N, N + 1) for i in range(N)], m)


def v_star():
    P(star(1.6, 0.55), 0.45, gold(), 0.05, 0.14)
    fstar(1.32, 0.52, 5, M("FFF3A0", "FFB01E", 0.1, 0.15, 0.4, coat=1), 0.42, -0.2)
    spark(-0.42, 0.62, 0.32)


def v_person(c="3FD870", plus=False):
    m = M(shade(c, 0.35), shade(c, -0.35), emit=0.15)
    use(ball((0, 0, 0.78), 0.62, "FFFFFF"), m)
    inflate([(-1.15, -1.25), (-1.12, -0.6), (-0.8, -0.12), (-0.3, 0.05), (0.3, 0.05), (0.8, -0.12), (1.12, -0.6), (1.15, -1.25)], 0.5, m, cz=-0.6)
    use(ball((-0.22, -0.55, 1.02), (0.14, 0.06, 0.1), "FFFFFF"), SHINE(0.8))
    use(tor((0, 0, 0.12), 0.34, 0.09, "FFFFFF", (0, 0, 0)), gold())
    if plus:
        use(cyl((1.0, -0.6, -0.75), 0.62, 0.22, "FFFFFF", (pi / 2, 0, 0), bev=0.06), gold())
        use(cyl((1.0, -0.68, -0.75), 0.5, 0.18, "FFFFFF", (pi / 2, 0, 0), bev=0.04), M("5CF07A", "0E8A3E", emit=0.3))
        for z in ((0.62, 0.2), (0.2, 0.62)):
            use(box((1.0, -0.82, -0.75), (z[0], 0.12, z[1]), "FFFFFF", bev=0.03), WHITE())


def v_leave():                                                       # wooden door with an arrow going out
    frame([(-1.45, -1.4), (0.45, -1.4), (0.45, 1.4), (-1.45, 1.4)], [(-1.2, -1.4), (0.2, -1.4), (0.2, 1.15), (-1.2, 1.15)], 0.5, stone("AEB4D8"), 0.1, 0.08)
    use(box((-0.5, 0.2, -0.12), (1.45, 0.1, 2.5), "FFFFFF"), M("FFE98A", "FFB03A", emit=0.8, rim=0))
    P([(-1.2, 1.15), (-0.55, 0.92), (-0.55, -1.62), (-1.2, -1.4)], 0.14, wood("B8703A"), -0.18, 0.04)
    rivet(-0.68, -0.3, -0.25, 0.09)
    P([(-0.25, 0.27), (0.62, 0.27), (0.62, 0.75), (1.62, 0), (0.62, -0.75), (0.62, -0.27), (-0.25, -0.27)], 0.36, M("FFFFFF", "D8DCF6", emit=0.45), -0.5, 0.1)


def v_sword(k=1):
    a = pi / 4
    f = lambda pts: turned(pts, a)
    P(f([(-0.3, -0.45), (0, -0.45), (0, 2.1), (-0.3, 1.65)]), 0.2, M("FFFFFF", "B8CCF4", 0.35, 0.15, 0.15), 0, 0.03)
    P(f([(0, -0.45), (0.3, -0.45), (0.3, 1.65), (0, 2.1)]), 0.2, M("A8BCE8", "5A6CA8", 0.35, 0.15, 0.05), 0, 0.03)
    P(f([(-0.07, -0.4), (0.07, -0.4), (0.05, 1.35), (-0.05, 1.35)]), 0.08, M("8AF0FF", "3AB4FF", emit=0.9), -0.12, 0.01)
    P(f([(-0.95, -0.52), (-0.75, -0.9), (0.75, -0.9), (0.95, -0.52), (0.5, -0.5), (-0.5, -0.5)]), 0.42, gold(), 0, 0.08)
    P(f([(-0.15, -1.6), (0.15, -1.6), (0.15, -0.85), (-0.15, -0.85)]), 0.3, M("8A3A6A", "4A1440"), 0, 0.06)
    for z in (-1.42, -1.2, -0.98):
        P(f([(-0.19, z - 0.05), (0.19, z - 0.05), (0.19, z + 0.05), (-0.19, z + 0.05)]), 0.38, gold(), 0, 0.04)
    x, z = f([(0, -0.7)])[0]
    jewel(x, -0.22, z, 0.15, "FF3A5A")
    x, z = f([(0, -1.78)])[0]
    use(ball((x, 0, z), 0.27, "FFFFFF"), gold())
    jewel(x, -0.2, z, 0.1, "FF3A5A")


def v_heart():
    inflate(sc(HEART, 1.1), 0.5, gold())
    inflate(sc(HEART, 0.95), 0.72, M("FF6A7E", "B80A34", rough=0.12, emit=0.3, coat=1))
    use(ball((-0.62, -0.62, 0.55), (0.3, 0.08, 0.17), "FFFFFF", (0, -0.6, 0)), SHINE(0.9))
    use(ball((-0.95, -0.5, 0.15), (0.09, 0.05, 0.12), "FFFFFF"), SHINE(0.7))


def v_bolt():
    P(BOLT, 0.55, gold(), 0, 0.09)
    P(sc(BOLT, 0.74, 0.0, 0), 0.24, M("FFFBC8", "FFC81E", emit=0.7), -0.22, 0.05)


def v_rook():
    st, dk = stone("A9B4EE"), stone("7480C8")
    lathe([(0, -1.55), (1.12, -1.55), (1.12, -1.25), (0.95, -1.12), (0.74, -0.85), (0.66, 0.45), (0.92, 0.72), (0.92, 1.0), (0, 1.0)], st, 40)
    for i in range(3):                                               # bricks
        for j in range(9):
            a = (j + 0.5 * (i % 2)) / 9 * math.tau
            r = 0.75 - i * 0.03
            use(box((math.cos(a) * r, math.sin(a) * r, -0.68 + i * 0.4), (0.12, 0.42, 0.26), "FFFFFF", (0, 0, a), 0.05), dk if (i + j) % 3 else st)
    for z, r in ((-1.2, 1.04), (0.72, 0.95)):
        use(tor((0, 0, z), r, 0.09, "FFFFFF", (0, 0, 0)), gold())
    for i in range(7):
        a = i / 7 * math.tau - pi / 2
        use(box((math.cos(a) * 0.76, math.sin(a) * 0.76, 1.18), (0.32, 0.44, 0.5), "FFFFFF", (0, 0, a), 0.06), st)
    P([(-0.2, -0.45), (0.2, -0.45), (0.2, 0.05), (0, 0.28), (-0.2, 0.05)], 0.2, M("FFE98A", "FF9A1E", emit=1.0), -0.76, 0.03)


def v_lock():
    v = []
    for i in range(33):
        t = i / 32
        x, z = (-0.6, -0.1 + t * 3 * 0.8) if t < 1 / 3 else (0.6, 0.7 - (t - 2 / 3) * 3 * 0.8) if t > 2 / 3 else (-math.cos((t - 1 / 3) * 3 * pi) * 0.6, 0.7 + math.sin((t - 1 / 3) * 3 * pi) * 0.62)
        v.append((x, 0, z))
    cu = bpy.data.curves.new("c", "CURVE")
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution = "3D", 0.18, 8
    sp = cu.splines.new("POLY")
    sp.points.add(len(v) - 1)
    for q, w_ in zip(sp.points, v):
        q.co = (*w_, 1)
    sp.use_smooth = True
    o = bpy.data.objects.new("c", cu)
    S.collection.objects.link(o)
    cu.materials.append(steel())
    use(box((0, 0, -0.65), (2.0, 0.85, 1.55), "FFFFFF", bev=0.22), gold())
    use(box((0, -0.36, -0.65), (1.62, 0.2, 1.18), "FFFFFF", bev=0.09), M("FFB02E", "C8640A", 0.4, 0.3))
    for x in (-0.84, 0.84):
        for z in (-1.24, -0.06):
            rivet(x, -0.42, z, 0.075, M("FFF3B0", "FFC04A", 0.3, 0.2))
    use(cyl((0, -0.47, -0.5), 0.24, 0.08, "FFFFFF", (pi / 2, 0, 0)), M("2A1540", rim=0))
    P([(-0.09, -0.55), (0.09, -0.55), (0.17, -1.05), (-0.17, -1.05)], 0.08, M("2A1540", rim=0), -0.47, 0.02)


def v_boot():
    le = M("D8843E", "7A3414", rough=0.5, coat=0.3, grain=(3, 3, 3), bump=0.15)
    P([(-0.8, 1.3), (0.28, 1.3), (0.32, 0.05), (0.75, -0.12), (1.25, -0.4), (1.4, -0.85), (-0.82, -0.85)], 0.95, le, 0, 0.22)
    P([(-0.92, -0.78), (1.5, -0.78), (1.5, -1.1), (0.0, -1.1), (-0.1, -1.0), (-0.3, -1.22), (-0.92, -1.22)], 1.1, M("5A2A1A", "2E1010"), 0, 0.08)
    P([(-0.98, 0.98), (0.44, 0.98), (0.48, 1.45), (-1.0, 1.45)], 1.15, M("FFF0D8", "D8B08A", rough=0.9, coat=0, grain=(5, 5, 5), bump=0.8), 0, 0.17)
    P([(-0.9, 0.1), (0.42, 0.1), (0.42, 0.34), (-0.9, 0.34)], 1.05, gold(), 0, 0.06)
    jewel(-0.05, -0.6, 0.22, 0.13, "3AB4FF")
    for i in range(3):
        P([(-0.3, 0.72 - i * 0.3), (-1.75 + i * 0.28, 1.1 - i * 0.36), (-1.5 + i * 0.25, 0.68 - i * 0.32), (-0.35, 0.36 - i * 0.26)], 0.14, WHITE(), -0.58 + i * 0.05, 0.05)


def v_gamepad():
    b = [(-0.95, 0.75), (0.95, 0.75), (1.42, 0.35), (1.72, -0.9), (1.25, -1.1), (0.65, -0.42), (-0.65, -0.42), (-1.25, -1.1), (-1.72, -0.9), (-1.42, 0.35)]
    P(b, 0.6, M("F4F7FF", "9AA8DC"), 0, 0.24)
    use(cyl((-0.78, -0.3, 0.24), 0.42, 0.1, "FFFFFF", (pi / 2, 0, 0)), M("B8C4EC", "8A98C8"))
    for d in ((0.6, 0.2), (0.2, 0.6)):
        use(box((-0.78, -0.4, 0.24), (d[0], 0.18, d[1]), "FFFFFF", bev=0.05), M("4A4478", "231C48"))
    for x, z, c in ((0.55, 0.24, "3AB4FF"), (1.03, 0.24, "FF4A5A"), (0.79, 0.48, "FFC83A"), (0.79, 0.0, "4AE070")):
        use(ball((x, -0.32, z), (0.14, 0.12, 0.14), "FFFFFF"), M(shade(c, 0.3), shade(c, -0.25), emit=0.35, coat=1))
    for x in (-0.32, 0.32):
        use(cyl((x, -0.38, -0.12), 0.2, 0.2, "FFFFFF", (pi / 2, 0, 0), bev=0.05), M("5A5490", "2A2358"))
    use(ball((0, -0.32, 0.45), (0.1, 0.05, 0.1), "FFFFFF"), M("D04CFF", emit=1.2))


def v_speaker():
    use(box((-0.98, 0, 0), (0.6, 0.8, 0.95), "FFFFFF", bev=0.12), M("8A7CF0", "4A3AB8"))
    P([(-0.85, 0.48), (0.1, 1.3), (0.28, 1.3), (0.28, -1.3), (0.1, -1.3), (-0.85, -0.48)], 0.75, M("F4F7FF", "9AA8DC"), 0, 0.12)
    P([(0.12, 1.38), (0.38, 1.38), (0.38, -1.38), (0.12, -1.38)], 0.9, gold(), 0, 0.08)
    for i, r in enumerate((0.72, 1.18)):
        P(ring(r + 0.13, 16, 0.32, 0, -0.75, 0.75) + ring(r - 0.13, 16, 0.32, 0, -0.75, 0.75)[::-1], 0.3, M("7CE4FF", "2A8CF0", emit=0.6), 0, 0.07)


def v_monitor():
    P([(-1.6, 1.15), (1.6, 1.15), (1.6, -0.75), (-1.6, -0.75)], 0.35, M("F4F7FF", "9AA8DC"), 0, 0.13)
    use(box((0, -0.16, 0.24), (2.75, 0.1, 1.5), "FFFFFF", bev=0.03), M("5AC8FF", "BFF0FF", emit=0.6, rim=0))
    P([(-1.37, -0.5), (-1.37, -0.1), (-0.75, 0.55), (-0.2, -0.05), (0.3, 0.3), (1.37, -0.3), (1.37, -0.5)], 0.06, M("5CE07A", "1E8A4A", emit=0.3, rim=0), -0.22, 0.01)
    use(ball((0.85, -0.22, 0.62), (0.2, 0.04, 0.2), "FFFFFF"), M("FFE45A", emit=1))
    P([(-1.25, 0.9), (-0.7, 0.9), (-1.25, 0.2)], 0.02, SHINE(0.35), -0.28, 0)
    use(box((0, 0, -1.0), (0.45, 0.3, 0.5), "FFFFFF"), M("B8C4EC", "6A78B0"))
    use(cyl((0, 0, -1.28), 0.85, 0.18, "FFFFFF", bev=0.07), M("F4F7FF", "9AA8DC"))


def v_shield(c="7A8CFF", mark=None):
    P(SHLD, 0.5, steel() if not mark else gold(), 0, 0.13)
    for s, k in ((-1, 0.1), (1, -0.25)):
        half = [(0, 1.0), (s * 0.42, 0.84), (s * 0.86, 0.75), (s * 0.82, -0.15), (s * 0.52, -0.72), (0, -1.1)]
        P(half[::s], 0.3, M(shade(c, 0.15 + max(k, 0)), shade(c, -0.35 + min(k, 0) * 0.6), rough=0.15, emit=0.25, coat=1, rim=0), -0.2, 0.04)
    if mark:
        sym(mark, 0.55, -0.42, M("FFFFFF", "D8F0FF", emit=0.4), 0.2)
    else:
        jewel(0, -0.38, 0.0, 0.26, "FFC83A")
    for x, z in ((0, 1.15), (0.98, 0.84), (-0.98, 0.84), (0.95, -0.2), (-0.95, -0.2), (0, -1.25)):
        rivet(x, -0.27, z, 0.075)


def v_clock():
    use(tor((0, 0, 0), 1.08, 0.24, "FFFFFF"), gold())
    use(cyl((0, 0.02, 0), 1.0, 0.16, "FFFFFF", (pi / 2, 0, 0), n=48), M("FFFFFF", "C8DCFF", emit=0.2, rim=0))
    P([(0, 0)] + ring(0.84, 16, 0, 0, pi / 2, 0.0), 0.06, M("5AE0FF", "2AA0F0", emit=0.4, rim=0), -0.07, 0)
    for i in range(12):
        a = i / 12 * math.tau
        use(box((math.sin(a) * 0.8, -0.1, math.cos(a) * 0.8), (0.07, 0.05, 0.2 if i % 3 == 0 else 0.1), "FFFFFF", (0, a, 0), 0.01), M("2A2358", rim=0))
    use(box((0, -0.16, 0.3), (0.13, 0.07, 0.72), "FFFFFF", bev=0.03), M("2A2358", rim=0))
    use(box((0.27, -0.2, 0.0), (0.62, 0.07, 0.11), "FFFFFF", bev=0.03), M("FF3A5A", "C80A34"))
    use(ball((0, -0.2, 0), (0.12, 0.08, 0.12), "FFFFFF"), gold())
    use(box((0, 0, 1.4), (0.26, 0.26, 0.3), "FFFFFF"), steel())
    use(cyl((0, 0, 1.62), 0.3, 0.24, "FFFFFF", bev=0.07), M("FF5A6E", "B80A34"))
    for s in (-1, 1):
        use(cyl((s * 0.98, 0, 1.02), 0.15, 0.34, "FFFFFF", (0, s * 0.75, 0), bev=0.05), steel())


def v_xp():
    P(star(1.65, 0.6), 0.5, gold(), 0.05, 0.16)
    P(star(1.4, 0.6), 0.36, M("A884FF", "4A1EC8", emit=0.3, coat=1), -0.18, 0.08)
    label("XP", 1.0, 0.1, -0.62, -0.08, "FFFFFF", "D8E8FF")


def v_coinpile():
    random.seed(3)
    for x, y, n in ((-0.8, 0.35, 5), (0.45, 0.45, 8), (1.2, -0.15, 4), (-0.15, -0.35, 3), (-1.3, -0.4, 2), (0.75, -0.75, 2)):
        for i in range(n):
            dx = random.uniform(-0.06, 0.06)
            use(cyl((x + dx, y, i * 0.23), 0.58, 0.2, "FFFFFF", n=36, bev=0.05), gold() if i % 2 else M("FFE27A", "F09A1E", 0.5, 0.2, 0.12))
        use(tor((x + dx, y, (n - 1) * 0.23 + 0.1), 0.44, 0.04, "FFFFFF", (0, 0, 0)), M("FFF3B0", "FFC04A", 0.3, 0.2, 0.2))
    put(lambda: v_coin(0.66), (0.0, -1.0, 0.42), 1, 0.12, -0.25)
    put(lambda: v_coin(0.42), (-1.0, -1.05, 0.2), 1, -0.4, -0.4)
    spark(0.55, 2.0, 0.34, -3)
    spark(-0.95, 1.4, 0.22, -3)


def v_bag():
    cl = M("D8904A", "8A4A1E", rough=0.7, coat=0, grain=(3, 3, 3), bump=0.4)
    lathe(curve([(0.3, -1.35), (1.05, -1.1), (1.25, -0.5), (0.9, 0.2), (0.42, 0.6), (0.75, 1.05)], 8), cl)
    use(tor((0, 0, 0.6), 0.45, 0.12, "FFFFFF", (0, 0, 0)), gold())
    put(lambda: v_coin(0.5), (0, -1.2, -0.45), 1)


def v_energy():
    use(tor((0, 0, 0), 1.28, 0.2, "FFFFFF"), gold())
    use(ball((0, 0, 0), (1.2, 0.75, 1.2), "FFFFFF"), M("6AD0FF", "0E3AC8", rough=0.1, emit=0.45, coat=1))
    P(sc(BOLT, 0.7), 0.26, M("FFFFFF", "D8F6FF", emit=0.9), -0.85, 0.05)
    P([(x * 0.79 + 0.03, z * 0.77 - 0.04) for x, z in BOLT], 0.1, M("0A2A8A", rim=0), -0.72, 0.02)
    use(ball((-0.62, -0.62, 0.66), (0.26, 0.06, 0.13), "FFFFFF", (0, -0.75, 0)), SHINE(0.9))
    for i in range(4):
        a = i * pi / 2 + pi / 4
        jewel(math.cos(a) * 1.3, -0.18, math.sin(a) * 1.3, 0.12, "4AE0FF")


def v_runes():                                                       # menu picture
    put(lambda: rune("FF4A5A", "sword", 1), (-0.75, 0.5, -0.05), 0.72, -0.3)
    put(lambda: rune("3FA8FF", "shield", 1), (0.75, 0.5, -0.05), 0.72, 0.3)
    put(lambda: rune("A65CFF", "burst", 2), (0, -0.3, 0), 0.95)


def v_speed():
    for x, c, d in ((-1.15, "FF5A2E", 0.0), (-0.1, "FF962E", -0.05), (0.95, "FFD23A", -0.1)):
        t = [(x - 0.62, 1.15), (x + 0.75, 0.15), (x - 0.62, -0.85)]
        P(t, 0.5, gold(), d, 0.12)
        cx = sum(p[0] for p in t) / 3
        P([(cx + (a - cx) * 0.66, 0.15 + (b - 0.15) * 0.66) for a, b in t], 0.22, M(shade(c, 0.3), shade(c, -0.25), emit=0.6, coat=1), d - 0.22, 0.05)
    for z, x in ((0.95, -2.0), (0.15, -2.35), (-0.65, -2.0)):
        P([(x, z), (x + 0.6, z + 0.09), (x + 0.6, z - 0.09)], 0.05, SHINE(0.85, "FFE9A0"), 0, 0)
    label("x3", 1.3, 0.75, -0.9, -0.85)


def v_passcrates():
    put(c_rune, (-1.0, 1.6, 0.45), 0.86)
    put(c_potion, (1.0, -0.6, -0.35), 0.9)
    label("x2", 1.7, -1.0, -2.6, -1.35)


def plus():
    use(cyl((0.95, -1.35, -0.95), 0.62, 0.22, "FFFFFF", (pi / 2, 0, 0), bev=0.06), gold())
    use(cyl((0.95, -1.43, -0.95), 0.5, 0.18, "FFFFFF", (pi / 2, 0, 0), bev=0.04), M("5CF07A", "0E8A3E", emit=0.3))
    for z in ((0.62, 0.2), (0.2, 0.62)):
        use(box((0.95, -1.57, -0.95), (z[0], 0.12, z[1]), "FFFFFF", bev=0.03), WHITE())


def both(*fs):
    return lambda: [f() for f in fs]


R = lambda c, kind, rank, k=0.48: (lambda: rune(c, kind, rank, k))
PV = (0.05, -1, 0.2)
GEMV = (0.18, -1, 0.34)
LIST = [
    ("PotionDamage", p_damage, PV), ("PotionHealth", p_health, FLAT), ("PotionSpeed", p_speed, FLAT), ("PotionCrit", p_crit, FLAT), ("PotionHaste", p_haste, FLAT),
    ("PotionShield", p_shield, FLAT), ("PotionEnergy", p_energy, FLAT), ("PotionGold", p_gold, PV), ("PotionPink", lambda: potion_round("FF6AE0", "A0128A", "star"), PV),
    ("RuneDamage", R("FF3A44", "sword", 0), FLAT), ("RuneHealth", R("2E9CFF", "cross", 0), FLAT), ("RuneSpeed", R("34CC54", "chevrons", 0), FLAT),
    ("RuneStrength", R("FF7A1E", "hammer", 1), FLAT), ("RuneCritChance", R("FFB80E", "target", 1), FLAT), ("RuneCritDamage", R("FF3E9A", "burst", 1), FLAT), ("RuneThorns", R("5AB83E", "thorns", 1), FLAT),
    ("RuneFrenzy", R("FF5A3A", "claws", 2), FLAT), ("RuneLifesteal", R("D81E44", "drop", 2), FLAT), ("RuneFortune", R("F0A81E", "coin", 2), FLAT),
    ("RuneAegis", R("3FA8FF", "shield", 3), FLAT), ("RunePhoenix", R("FF7A1E", "phoenix", 3), FLAT), ("Runes", v_runes, FLAT),
    ("CrateMossgate", c_moss, OBJ), ("CrateSunscar", c_sun, OBJ), ("CrateRimefall", c_rime, OBJ), ("CrateRune", c_rune, OBJ), ("CratePotion", c_potion, OBJ),
    ("VerdantSeed", lambda: shards("4AE04A", "7A6A58", lambda: [leaf(-1.25, -0.75, 0.1, 0.3, 2.4), leaf(1.25, -0.75, 0.12, 0.3, 0.6), leaf(0.75, -0.9, 0.02, 0.24, 0.2)]), OBJ),
    ("Sunstone", lambda: shards("FFA01E", "D8A468"), OBJ), ("FrostCore", lambda: shards("3FB4FF", "A8C4F0"), OBJ),
    ("Coin", v_coin_shine, FLAT), ("Gem", v_gem, GEMV), ("Gear", v_gear, FLAT), ("Crown", v_crown, (0.12, -1, 0.3)), ("Play", v_play, FLAT), ("Backpack", v_backpack, OBJ), ("Skull", v_skull, FLAT),
    ("Cart", v_cart, FLAT), ("Tools", v_tools, FLAT), ("Upgrades", v_upgrades, FLAT), ("Star", v_star, FLAT), ("Invite", lambda: v_person("6AB4FF", True), FLAT), ("Leave", v_leave, FLAT),
    ("Sword", v_sword, FLAT), ("Heart", v_heart, FLAT), ("Bolt", v_bolt, FLAT), ("Rook", v_rook, OBJ), ("Lock", v_lock, FLAT), ("Boot", v_boot, FLAT), ("UpArrow", v_uparrow, FLAT),
    ("Gamepad", v_gamepad, FLAT), ("Speaker", v_speaker, FLAT), ("Monitor", v_monitor, FLAT), ("Shield", v_shield, FLAT), ("Clock", v_clock, FLAT), ("XPStar", v_xp, FLAT),
    ("CoinPile", v_coinpile, (0.2, -1, 0.5)), ("Bag", v_bag, OBJ), ("Person", v_person, FLAT), ("Energy", v_energy, FLAT), ("ShieldBlue", lambda: v_shield("3AA0FF", "cross"), FLAT),
    ("PassSpeed", v_speed, FLAT), ("PassCrates", v_passcrates, OBJ), ("PassGold", both(v_coinpile, lambda: label("x2", 1.25, 0.95, -2.6, 0.1)), (0.1, -1, 0.35)),
    ("PassMaterials", both(lambda: shards("C45CFF", "8A7CB8"), lambda: label("x2", 1.25, 0.95, -2.2, 0.1)), FLAT), ("PassXP", v_xp, FLAT),
    ("PassRuneSlot", both(R("9A5CFF", "burst", 1), plus), FLAT), ("PassPotionSlot", both(lambda: potion_round("FF6AE0", "A0128A", "star"), plus), FLAT),
    ("PassVIP", both(v_crown, lambda: label("VIP", 0.95, 0, -2.2, 0.55, "FFFFFF", "FFE9A0")), (0.05, -1, 0.2)),
]


# ---------------------------------------------------------------- render: real light, soft boxes to reflect in glass and metal
def setup():
    S.render.engine = "CYCLES"
    pr = bpy.context.preferences.addons["cycles"].preferences
    pr.compute_device_type = "OPTIX"
    pr.get_devices()
    for d in pr.devices:
        d.use = d.type == "OPTIX"
    S.cycles.device, S.cycles.samples, S.cycles.use_denoising = "GPU", 40, True
    S.cycles.transparent_max_bounces = 24
    S.render.film_transparent = True
    S.render.resolution_x = S.render.resolution_y = 512
    N, L = w.node_tree.nodes, w.node_tree.links
    tc, sep, ramp = N.new("ShaderNodeTexCoord"), N.new("ShaderNodeSeparateXYZ"), N.new("ShaderNodeValToRGB")
    L.new(tc.outputs["Generated"], sep.inputs[0])
    L.new(sep.outputs["Z"], ramp.inputs[0])
    L.new(ramp.outputs[0], N["Background"].inputs[0])
    e = ramp.color_ramp.elements
    e[0].color, e[1].color = lin("4A3A9A"), lin("FFFFFF")
    e[0].position, e[1].position = 0.0, 0.75
    m = e.new(0.42)
    m.color = lin("A8B4F0")
    N["Background"].inputs[1].default_value = 0.6
    for o in keepers:
        if o.type == "LIGHT":
            bpy.data.objects.remove(o)
    keepers[:] = [cam]
    for size, power, at, c in ((5, 900, (-6, -8, 8), "FFF6E8"), (3, 260, (7, -7, 2), "D8E4FF"), (6, 700, (3, 8, 7), "C8A8FF"), (4, 160, (0, -4, -8), "FFB8E0")):
        a = bpy.data.lights.new("a", "AREA")
        a.size, a.energy, a.color = size, power, lin(c)[:3]
        o = bpy.data.objects.new("a", a)
        S.collection.objects.link(o)
        o.location = at
        o.rotation_euler = (-Vector(at)).to_track_quat("-Z", "Y").to_euler()
        keepers.append(o)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    setup()
    part = [int(v) for v in ONLY[0].split("/")] if ONLY and "/" in ONLY[0] else None    # run several parts side by side
    for index, (name, make, view) in enumerate(LIST):
        if (index % part[1] != part[0]) if part else (ONLY and name not in ONLY):
            continue
        for o in list(S.objects):
            if o not in keepers:
                bpy.data.objects.remove(o)
        make()
        bpy.context.view_layer.update()
        d = Vector(view).normalized()
        q = (-d).to_track_quat("-Z", "Y")
        inv = q.to_matrix().transposed()
        pts = [inv @ (o.matrix_world @ v.co) for o in S.objects if o.type == "MESH" for v in o.data.vertices]
        pts += [inv @ (o.matrix_world @ Vector(c)) for o in S.objects if o.type in ("FONT", "CURVE") for c in o.bound_box]
        lo, hi = [min(p[i] for p in pts) for i in range(2)], [max(p[i] for p in pts) for i in range(2)]
        cam.data.ortho_scale = max(hi[0] - lo[0], hi[1] - lo[1]) * 1.13
        cam.rotation_euler = q.to_euler()
        cam.location = q.to_matrix() @ Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, 0)) + d * 60
        S.render.filepath = os.path.join(OUT, name + ".png")
        bpy.ops.render.render(write_still=True)
    print("V2 ICONS done")
