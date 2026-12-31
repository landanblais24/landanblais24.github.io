# Modelling helpers. Blender axes: z is up, the FRONT of every machine faces +y. 1 unit = 1 grid square.
import bpy, bmesh, math, random
from mathutils import Matrix, Vector, Euler, noise

MATS = ["M_Paint", "M_Metal", "M_Rubber", "M_Glow", "M_Glass", "M_Nature", "M_Cloud", "M_Water"]
C = dict(steel="#46535a", dark="#252d31", cream="#f0e4cb", orange="#ee6c2c", yellow="#f7b92e", grey="#8d999e", light="#cfd6d8",
         red="#cc4a40", green="#4aa45c", teal="#3a94b8", purple="#7f5cc0", copper="#d9793f", gold="#ffc83a")

def lin(h):
    h = C.get(h, h).lstrip("#")
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return [f(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)]

def material(name):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Col"
    nt.links.new(a.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = {"M_Metal": 0.35, "M_Rubber": 0.9, "M_Glass": 0.08, "M_Nature": 0.95, "M_Cloud": 1.0}.get(name, 0.5)
    b.inputs["Metallic"].default_value = 0.75 if name == "M_Metal" else 0.0
    if name == "M_Glow":
        nt.links.new(a.outputs["Color"], b.inputs["Emission Color"]); b.inputs["Emission Strength"].default_value = 2.0
    return m

class Obj:
    def __init__(s, name, grad=True, flat=False):
        s.name, s.grad, s.flat = name, grad, flat
        s.bm = bmesh.new(); s.lay = s.bm.loops.layers.float_color.new("Col")
    # Copy a finished piece into this object
    def put(s, t, color, mat="M_Paint", pos=(0, 0, 0), rot=(0, 0, 0), shade=None):
        M = Matrix.Translation(pos) @ Euler(rot).to_matrix().to_4x4()
        mi, c = MATS.index(mat), lin(color) if isinstance(color, str) else color
        vs = {v: s.bm.verts.new(M @ v.co) for v in t.verts}
        for f in t.faces:
            n = s.bm.faces.new([vs[v] for v in f.verts]); n.material_index = mi; n.smooth = not s.flat
            for l in n.loops:
                k = shade(l.vert.co, f) if shade else (0.78 + 0.22 * min(1, max(0, l.vert.co.z) * 1.6)) if s.grad and mat != "M_Glow" else 1
                l[s.lay] = (min(1, c[0] * k), min(1, c[1] * k), min(1, c[2] * k), 1)
        t.free(); return s
    def box(s, size, pos, color, mat="M_Paint", b=0.02, rot=(0, 0, 0), seg=1, taper=1.0):
        t = bmesh.new(); bmesh.ops.create_cube(t, size=1)
        for v in t.verts:
            k = taper if v.co.z > 0 else 1
            v.co = Vector((v.co.x * size[0] * k, v.co.y * size[1] * k, v.co.z * size[2]))
        if b: bmesh.ops.bevel(t, geom=t.edges[:], offset=min(b, min(size) * 0.45), segments=seg, profile=0.5, affect="EDGES", clamp_overlap=True)
        return s.put(t, color, mat, pos, rot)
    def cyl(s, r1, r2, h, pos, color, mat="M_Paint", seg=16, b=0.0, rot=(0, 0, 0)):
        t = bmesh.new(); bmesh.ops.create_cone(t, cap_ends=True, segments=seg, radius1=r1, radius2=r2, depth=h)
        if b: bmesh.ops.bevel(t, geom=[e for e in t.edges if any(len(f.verts) > 4 for f in e.link_faces)], offset=b, segments=1, profile=0.5, affect="EDGES", clamp_overlap=True)
        return s.put(t, color, mat, pos, rot)
    # Spin a profile [(radius, height), ...] around z
    def lathe(s, prof, pos, color, mat="M_Paint", seg=16, rot=(0, 0, 0)):
        t = bmesh.new(); rings = []
        for r, z in prof: rings.append([t.verts.new((r * math.cos(i * math.tau / seg), r * math.sin(i * math.tau / seg), z)) for i in range(seg)])
        for a, b in zip(rings, rings[1:]):
            for i in range(seg): t.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
        t.faces.new(rings[0][::-1]); t.faces.new(rings[-1])
        return s.put(t, color, mat, pos, rot)
    def torus(s, R, r, pos, color, mat="M_Paint", seg=20, sub=6, rot=(0, 0, 0)):
        t = bmesh.new(); g = [[t.verts.new(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b))) for b in [j * math.tau / sub for j in range(sub)]] for a in [i * math.tau / seg for i in range(seg)]]
        for i in range(seg):
            for j in range(sub): t.faces.new((g[i][j], g[(i + 1) % seg][j], g[(i + 1) % seg][(j + 1) % sub], g[i][(j + 1) % sub]))
        return s.put(t, color, mat, pos, rot)
    # Round pipe through a list of points
    def pipe(s, pts, r, color, mat="M_Metal", seg=8):
        pts = [Vector(p) for p in pts]; t = bmesh.new(); rings = []; up = Vector((0.13, 0.21, 0.97))
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); x = d.cross(up).normalized(); y = d.cross(x)
            rings.append([t.verts.new(p + (x * math.cos(k * math.tau / seg) + y * math.sin(k * math.tau / seg)) * r) for k in range(seg)])
        for a, b in zip(rings, rings[1:]):
            for i in range(seg): t.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
        t.faces.new(rings[0][::-1]); t.faces.new(rings[-1]); bmesh.ops.recalc_face_normals(t, faces=t.faces[:])
        return s.put(t, color, mat)
    # Lumpy rock or leaf ball
    def lump(s, r, pos, color, mat="M_Paint", sub=1, rough=0.25, squash=(1, 1, 1), seed=0, shade=None):
        t = bmesh.new(); bmesh.ops.create_icosphere(t, subdivisions=sub, radius=1)
        for v in t.verts:
            k = 1 + rough * noise.noise(v.co * 1.7 + Vector((seed * 3.7, seed * 1.3, seed)))
            v.co = Vector((v.co.x * squash[0], v.co.y * squash[1], v.co.z * squash[2])) * r * k
        return s.put(t, color, mat, pos, shade=shade)
    # Pointed crystal
    def shard(s, r, h, pos, color, mat="M_Paint", rot=(0, 0, 0), seg=6):
        return s.lathe([(r * 0.55, 0), (r, h * 0.25), (r * 0.8, h * 0.68), (0.002, h)], pos, color, mat, seg, rot)
    # Flat shape [(x, y), ...] pushed up by h
    def prism(s, pts, h, pos, color, mat="M_Paint", rot=(0, 0, 0), b=0.0):
        t = bmesh.new(); lo = [t.verts.new((x, y, 0)) for x, y in pts]; hi = [t.verts.new((x, y, h)) for x, y in pts]
        t.faces.new(lo[::-1]); t.faces.new(hi)
        for i in range(len(pts)): t.faces.new((lo[i], lo[(i + 1) % len(pts)], hi[(i + 1) % len(pts)], hi[i]))
        bmesh.ops.recalc_face_normals(t, faces=t.faces[:])
        if b: bmesh.ops.bevel(t, geom=t.edges[:], offset=b, segments=1, profile=0.5, affect="EDGES", clamp_overlap=True)
        return s.put(t, color, mat, pos, rot)
    def bolts(s, pts, r=0.022, color="light", rot=(0, 0, 0)):
        for p in pts: s.cyl(r, r * 0.8, 0.02, p, color, "M_Metal", 6, 0, rot)
        return s
    def done(s, coll, off=(0, 0, 0)):
        me = bpy.data.meshes.new(s.name)
        used = sorted({f.material_index for f in s.bm.faces})
        for f in s.bm.faces: f.material_index = used.index(f.material_index)
        s.bm.normal_update(); s.bm.to_mesh(me); s.bm.free()
        for i in used: me.materials.append(material(MATS[i]))
        me.color_attributes.active_color_index = 0; me.color_attributes.render_color_index = 0
        ob = bpy.data.objects.new(s.name, me); coll.objects.link(ob)
        if not s.flat:
            me.set_sharp_from_angle(angle=math.radians(50))
            w = ob.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL"); w.keep_sharp = True
        me.calc_loop_triangles(); ob["tris"] = len(me.loop_triangles)
        return ob
