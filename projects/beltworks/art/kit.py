"""Little modelling kit for Beltworks. Runs inside Blender.
Everything is written in GAME space: x right, y up, front of a machine is -z. One cell is 2 x 2 m.

Colours are names from PAL, or a tag the game fills in later:
  T = colour of the Mk level   B = light body panels   L = frame   C = colour of the item / belt
A tag can be lightened or darkened in tenths: "T+3", "C-4".
UV.x = glow + 10 * tag, UV.y = animation, UV2 = pivot (see shaders/toon.gdshader)."""
import bpy, bmesh, math, random
from contextlib import contextmanager
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

PAL = dict(ST='9AA5B4', SD='5E6978', DK='2B313D', BK='14171E', YE='FFC928', CU='D9824A', RE='D8433A', OR='F08A24',
    GL='7DF0FF', HOT='FF8A2B', BR='B5553D', BR2='93402E', TL='2FA39B', BL='3D74C6', GN='4C9F62', PU='7558C9', PK='FF7AD0',
    NV='34456B', WD='A8713F', WD2='87552C', ICE='9FDCFF', WH='F2F0EA', CO='C3C8D2', CO2='A9B0BD', GO='F2B632', RK='6B7280', RK2='545B69')
TAGS = dict(T=1, B=2, L=3, C=4)
nodes, order = {}, []
S = dict(node=None, mat=Matrix(), anim=0, piv=(0, 0))
rnd = random.Random(7)
D = math.radians


def model(name):
    S.update(node=name, mat=Matrix(), anim=0, piv=(0, 0)); nodes[name] = []; order.append(name); rnd.seed(name)

@contextmanager
def lvl(n):
    old = S['node']; S['node'] = '%s__%d' % (old, n); nodes.setdefault(S['node'], []); order.append(S['node'])
    yield
    S['node'] = old

@contextmanager
def at(x=0, y=0, z=0, rot=(0, 0, 0), s=1):
    old = S['mat']; S['mat'] = old @ Matrix.Translation((x, y, z)) @ Euler([D(a) for a in rot]).to_matrix().to_4x4() @ Matrix.Scale(s, 4)
    yield
    S['mat'] = old

@contextmanager
def mv(anim, a=0, b=0):
    old = S['anim'], S['piv']; S['anim'], S['piv'] = anim, (a, b)
    yield
    S['anim'], S['piv'] = old

def colour(c):
    if c[0] in TAGS and (len(c) == 1 or c[1] in '+-'):
        k = int(c[1:]) / 10 if len(c) > 1 else 0
        return TAGS[c[0]], (1, max(k, 0), max(-k, 0))
    k = 0
    if len(c) > 2 and c[2] in '+-': c, k = c[:2], int(c[2:]) / 10
    h = PAL.get(c, c)
    return 0, tuple(v + (1 - v) * k if k > 0 else v * (1 + k) for v in (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)))

def emit(bm, col, g=0, bev=0, flat=False, loc=Matrix(), closed=True):
    if closed: bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if bev:
        es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > D(40)]
        bmesh.ops.bevel(bm, geom=es, offset=bev, segments=1, affect='EDGES', clamp_overlap=True, profile=.5)
    m = S['mat'] @ loc
    bm.verts.index_update()
    nodes[S['node']].append(([m @ v.co for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], colour(col), g, S['anim'], S['piv'], flat))
    bm.free()

def R(rot): return Euler([D(a) for a in rot]).to_matrix().to_4x4()
AX = dict(y=Matrix(), x=R((0, 0, -90)), z=R((90, 0, 0)))

def box(x, y, z, sx, sy, sz, col, bev=.03, rot=(0, 0, 0), top=1, g=0):
    tx, tz = top if isinstance(top, tuple) else (top, top)
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        k = (tx, tz) if v.co.y > 0 else (1, 1)
        v.co = Vector((v.co.x * sx * k[0], v.co.y * sy, v.co.z * sz * k[1]))
    emit(bm, col, g, min(bev, min(sx, sy, sz) * .35), loc=Matrix.Translation((x, y, z)) @ R(rot))

def lathe(x, y, z, prof, col, n=16, ax='y', g=0, bev=0, flat=False, rot=(0, 0, 0)):
    """prof = [(radius, height)...] from bottom to top, closed at both ends."""
    bm = bmesh.new(); rings = []
    for r, h in prof:
        rings.append([bm.verts.new((math.cos(i / n * math.tau) * r, h, math.sin(i / n * math.tau) * r)) for i in range(n)] if r > 1e-4 else [bm.verts.new((0, h, 0))])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            f = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]
            f = list(dict.fromkeys(f))
            if len(f) > 2: bm.faces.new(f)
    for r in (rings[0], rings[-1]):
        if len(r) > 2: bm.faces.new(r)
    emit(bm, col, g, bev, flat, Matrix.Translation((x, y, z)) @ R(rot) @ AX[ax])

def cyl(x, y, z, r, h, col, ax='y', n=14, r2=None, bev=.02, g=0, rot=(0, 0, 0), flat=False):
    r2 = r if r2 is None else r2
    b = min(bev, h * .3, r * .4)
    p = [(r - b, -h / 2), (r, -h / 2 + b), (r2, h / 2 - b), (max(r2 - b, 0), h / 2)] if b else [(r, -h / 2), (r2, h / 2)]
    lathe(x, y, z, p, col, n, ax, g, 0, flat, rot)

def ball(x, y, z, r, col, n=12, sq=1, g=0, cut=0):
    k = max(4, n // 2)
    lathe(x, y, z, [(math.sin(math.pi * i / k) * r, -math.cos(math.pi * i / k) * r * sq) for i in range(k + 1) if -math.cos(math.pi * i / k) >= -1 + cut], col, n, g=g)

def ring(x, y, z, Rr, r, col, ax='y', n=18, k=6, g=0, rot=(0, 0, 0), a0=0, a1=360):
    bm = bmesh.new(); full = a1 - a0 >= 360; m = n if full else n + 1; rs = []
    for i in range(m):
        a = D(a0 + (a1 - a0) * i / n)
        rs.append([bm.verts.new(((Rr + r * math.cos(b)) * math.cos(a), r * math.sin(b), (Rr + r * math.cos(b)) * math.sin(a))) for b in [math.tau * (j + .5) / k for j in range(k)]])
    for i in range(n):
        p, q = rs[i], rs[(i + 1) % m]
        for j in range(k): bm.faces.new((p[j], p[(j + 1) % k], q[(j + 1) % k], q[j]))
    if not full: bm.faces.new(rs[0]); bm.faces.new(rs[-1])
    emit(bm, col, g, loc=Matrix.Translation((x, y, z)) @ R(rot) @ AX[ax])

def prism(ax, pts, d, col, x=0, y=0, z=0, bev=.025, g=0, rot=(0, 0, 0)):
    """Outline pushed out along an axis. Outline is (z,y) for x, (x,y) for z, (x,z) for y."""
    f = dict(x=lambda u, v, w: (w, v, u), z=lambda u, v, w: (u, v, w), y=lambda u, v, w: (u, w, v))[ax]
    bm = bmesh.new(); a = [bm.verts.new(f(u, v, -d / 2)) for u, v in pts]; b = [bm.verts.new(f(u, v, d / 2)) for u, v in pts]
    bm.faces.new(a); bm.faces.new(b)
    for i in range(len(pts)):
        j = (i + 1) % len(pts); bm.faces.new((a[i], a[j], b[j], b[i]))
    emit(bm, col, g, min(bev, d * .35), loc=Matrix.Translation((x, y, z)) @ R(rot))

def gear(x, y, z, r, th, col, ax='x', teeth=10, g=0):
    p = []
    for i in range(teeth):
        for k, q in ((-.3, .82), (-.18, 1), (.18, 1), (.3, .82)):
            a = (i + k) / teeth * math.tau; p.append((math.cos(a) * r * q, math.sin(a) * r * q))
    prism(ax, p, th, col, x, y, z, 0, g)

def gem(x, y, z, r, h, col, n=6, g=0, rot=(0, 0, 0), low=.25):
    lathe(x, y, z, [(0, 0), (r * .8, h * low * .6), (r, h * .55), (r * .55, h * .82), (0, h)], col, n, g=g, flat=True, rot=rot)

def rock(x, y, z, r, col, g=0, sub=1, sq=1):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    for v in bm.verts: v.co *= rnd.uniform(.78, 1.12); v.co.y *= sq
    emit(bm, col, g, flat=True, loc=Matrix.Translation((x, y, z)) @ R([rnd.random() * 360 for _ in range(3)] if sq == 1 else (0, rnd.random() * 360, 0)))

def pipe(pts, r, col, n=8, g=0, soft=2.4):
    P = [Vector(p) for p in pts]; Q = [P[0]]
    for i in range(1, len(P) - 1):
        a = (P[i - 1] - P[i]); b = (P[i + 1] - P[i]); k = min(r * soft, a.length * .45, b.length * .45); a = a.normalized() * k; b = b.normalized() * k
        for j in range(4): t = j / 3; Q.append(P[i] + a * (1 - t) ** 2 + b * t ** 2)
    Q.append(P[-1]); bm = bmesh.new(); rs = []; up = None
    for i, p in enumerate(Q):
        d = (Q[min(i + 1, len(Q) - 1)] - Q[max(i - 1, 0)]).normalized()
        if up is None: up = d.orthogonal().normalized()
        up = (up - d * up.dot(d)).normalized(); s = d.cross(up)
        rs.append([bm.verts.new(p + (up * math.cos(k / n * math.tau) + s * math.sin(k / n * math.tau)) * r) for k in range(n)])
    for p, q in zip(rs, rs[1:]):
        for k in range(n): bm.faces.new((p[k], p[(k + 1) % n], q[(k + 1) % n], q[k]))
    bm.faces.new(rs[0]); bm.faces.new(rs[-1]); emit(bm, col, g)

def helix(x, y0, y1, z, r0, r1, turns, t, col, n=12, r1b=None):
    """Screw flight, like on an auger."""
    N = int(turns * n); bm = bmesh.new(); rs = []; r1b = r1 if r1b is None else r1b
    for i in range(N + 1):
        a = i / n * math.tau; y = y0 + (y1 - y0) * i / N; R1 = r1b + (r1 - r1b) * i / N; c, s = math.cos(a), math.sin(a)
        rs.append([bm.verts.new(p) for p in ((c * r0, y, s * r0), (c * R1, y, s * R1), (c * R1, y + t, s * R1), (c * r0, y + t, s * r0))])
    for p, q in zip(rs, rs[1:]):
        for k in range(4): bm.faces.new((p[k], p[(k + 1) % 4], q[(k + 1) % 4], q[k]))
    bm.faces.new(rs[0]); bm.faces.new(rs[-1]); emit(bm, col, loc=Matrix.Translation((x, 0, z)))

def hopper(x, y, z, lo, hi, h, col, rim='DK', t=.05):
    """Open funnel, lo / hi = (width, depth) at the bottom and top."""
    bm = bmesh.new(); rs = []
    for (w, d), yy in ((lo, 0), (hi, h), ((hi[0] - 2 * t, hi[1] - 2 * t), h), ((lo[0] - 2 * t, lo[1] - 2 * t), 0)):
        rs.append([bm.verts.new((a * w / 2, yy, b * d / 2)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    for i in range(4):
        p, q = rs[i], rs[(i + 1) % 4]
        for k in range(4): bm.faces.new((p[k], p[(k + 1) % 4], q[(k + 1) % 4], q[k]))
    emit(bm, col, loc=Matrix.Translation((x, y, z)))
    if rim:
        for s in (-1, 1):
            box(x + s * hi[0] / 2, y + h, z, .1, .1, hi[1] + .1, rim, .025); box(x, y + h, z + s * hi[1] / 2, hi[0] + .1, .1, .1, rim, .025)

def bolt(x, y, z, ax='y', col='ST', r=.032): cyl(x, y, z, r, .035, col, ax, 6, bev=0)

def chev(x, y, z, w, col, g=1.2, ry=0):
    prism('y', [(0, -w * .45), (w, w * .35), (w, w * .77), (0, -w * .03), (-w, w * .77), (-w, w * .35)], .012, col, x, y, z, 0, g, (0, ry, 0))

def hazard(x, y, z, w, h, n=6, t=.03):
    box(x, y, z, w, h, t, 'BK', .008); k = w / n
    for i in range(n):
        u = -w / 2 + (i + .5) * k; prism('z', [(u - k * .4, -h * .42), (u, -h * .42), (u + k * .4, h * .42), (u, h * .42)], .012, 'YE', x, y, z - t / 2 - .004, 0)

def vent(x, y, z, w, h, n=4, col='DK', ax='z'):
    with at(x, y, z, (0, 0 if ax == 'z' else 90, 0)):
        box(0, 0, 0, w, h, .03, 'BK', .008)
        for i in range(n): box(0, -h / 2 + (i + .5) * h / n, -.005, w * .92, h / n * .45, .05, col, .008, (28, 0, 0))

def gauge(x, y, z, r=.1, ax='z', s=-1):
    d = dict(x=0, y=0, z=0); cyl(x, y, z, r, .06, 'WH', ax, 14)
    d[ax] = s * .032; cyl(x + d['x'], y + d['y'], z + d['z'], r * .78, .01, 'BK', ax, 14, bev=0)
    d[ax] = s * .04; box(x + d['x'], y + d['y'] + r * .2, z + d['z'], .015 if ax == 'z' else .01, r * .8, .01 if ax == 'z' else .015, 'RE', 0, (0, 0, 30) if ax == 'z' else (30, 0, 0), g=.8)

def lamp(x, y, z, col='T', g=1.6, r=.06): cyl(x, y, z, r * .7, .06, 'DK', n=10, bev=0); lathe(x, y + .03, z, [(r, 0), (r, r * .9), (r * .6, r * 1.6), (0, r * 1.8)], col, 10, g=g)

def chute(w=.7, z0=-.55, col='DK', hood=True):
    """Way out at the front, level with a conveyor."""
    L = .975 + z0; z = (-.975 + z0) / 2
    box(0, .425, z, w, .08, L, 'ST', .012); chev(0, .472, -.8, .19, 'OR')
    prism('x', [(-.9, 0), (z0, 0), (z0, .39), (-.96, .39), (-.96, .3), (-.9, .22)], w * .96, 'SD', bev=.015)
    for s in (-1, 1): prism('x', [(-.975, .36), (z0, .36), (z0, .66), (z0 - .1, .66), (-.93, .53), (-.975, .5)], .075, col, s * (w / 2 + .03), bev=.018)
    if hood: box(0, .66, z0 - .02, w * .94, .4, .05, 'BK', .01); box(0, .89, z0 - .06, w + .16, .1, .16, 'T', .025, g=.3)

def intake(*sides, w=.78, d=.24, col='SD'):
    """Ways in, level with a conveyor. 1 right, 2 back, 3 left."""
    for s in sides:
        with at(rot=(0, -90 * s, 0)):
            z = -.975 + d / 2
            box(0, .22, z, w, .4, d, 'DK', .02); box(0, .64, -.975 + d, w * .9, .4, .04, 'BK', .01)
            q = -.975 + d + .03
            for k in (-1, 1): prism('x', [(-.975, .34), (q, .34), (q, .92), (q - .1, .92), (-.975, .56)], .09, col, k * (w / 2 + .02), bev=.02)
            box(0, .87, q - .04, w + .1, .1, .1, col, .025)
            for k in range(2): cyl(0, .43, -.92 + k * .12, .045, w * .92, 'ST', 'x', 8, bev=0)

def finish(name, base=None, light=1.0, item=False):
    """Joins the parts, shades corners and creases, and makes the Blender object."""
    bm = bmesh.new(); cl = bm.loops.layers.float_color.new('Col'); u1 = bm.loops.layers.uv.new('UVMap'); u2 = bm.loops.layers.uv.new('Pivot'); mo = bm.faces.layers.int.new('mov')
    own = nodes[name]; still = []
    for V, F, (tag, rgb), g, an, pv, flat in own:
        vs = [bm.verts.new(v) for v in V]
        for f in F:
            try: q = bm.faces.new([vs[i] for i in f])
            except ValueError: continue
            q.smooth = not flat; q[mo] = an
            for l in q.loops: l[cl] = (*rgb, 1); l[u1].uv = (g + 10 * tag, 1 - an); l[u2].uv = (pv[0], 1 - pv[1])
    if not item:
        es = [e for e in bm.edges if e.calc_length() > .62]
        bmesh.ops.subdivide_edges(bm, edges=es, cuts=1, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_area() < 1e-7], context='FACES')
    if not item and name != 'floor': bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.y < -.9 and max(v.co.y for v in f.verts) < .02], context='FACES')
    bmesh.ops.dissolve_degenerate(bm, dist=2e-4, edges=bm.edges[:]); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3]); bm.normal_update()
    for e in bm.edges: e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < D(50)
    # occluders: still parts of this model, plus the machine it is bolted to
    ov, of = [], []
    for part in own + (nodes[base] if base else []):
        if part[4] in (0, 10): k = len(ov); ov += part[0]; of += [[i + k for i in f] for f in part[1]]
    T = BVHTree.FromPolygons(ov, of) if of else None
    n = 26; rays = [(math.sqrt(1 - z * z) * math.cos(i * 2.39996), math.sqrt(1 - z * z) * math.sin(i * 2.39996), z) for i in range(n) for z in [1 - (i + .5) / n]]
    far = .22 if item else .75; cache = {}
    for f in bm.faces:
        N = f.normal; q = N.to_track_quat('Z', 'Y'); c = f.calc_center_median()
        for l in f.loops:
            tag = int(l[u1].uv[0] / 10 + .001); g = l[u1].uv[0] - tag * 10
            k = (l.vert.index, round(N.x, 1), round(N.y, 1), round(N.z, 1))
            if k not in cache:
                o = l.vert.co.lerp(c, .06) + N * .006; h = 0
                for r in rays:
                    d = q @ Vector(r); hit = T.ray_cast(o, d, far) if T else (None,) * 4
                    if hit[0] is not None: h += 1 - hit[3] / far * .6
                    elif d.y < 0 and o.y + d.y * far < 0: h += .55
                cache[k] = max(.5 if item or f[mo] else .3, 1 - h / n)
            s = 1 if g > .55 else cache[k] * (1 if item else .88 + .14 * min(1, max(0, l.vert.co.y) / 2.2)) * light
            v = l[cl]
            # squeeze in the space the game's colours use, with cooler shadows
            s = s ** (1 / 1.7)
            l[cl] = (min(1, s), v[1], v[2], 1) if tag else (min(1, v[0] * s), min(1, v[1] * s), min(1, v[2] * (s * .9 + .1)), 1)
    for v in bm.verts: v.co = Vector((v.co.x, -v.co.z, v.co.y))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    me.color_attributes.active_color_index = 0; me.color_attributes.render_color_index = 0
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    ob.modifiers.new('WN', 'WEIGHTED_NORMAL').keep_sharp = True
    return ob
