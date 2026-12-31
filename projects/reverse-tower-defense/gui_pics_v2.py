# The three map pictures and the Victory banner with the gui_icons_v2.py lighting and materials (sheet 16).
# Run:  blender -b --factory-startup --python gui_pics_v2.py -- <out folder>
# Then: py gui_pics_v2_atlas.py <out folder>
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gui_icons_v2 import *
import gui_icons as G

BANNER = False


def better(c, emit=0.0, metal=0.0, rough=0.38):                      # stands in for mat() of gui_icons.py
    if BANNER:
        if c == "3A2113":
            return M("4A2A8A", "1E1248", rough=0.4, emit=0.05)
        if c == "4AC8FF":
            return M("8AE8FF", "1E7AE8", emit=0.5, coat=1)
        return M("FFE98A", "FFB02E", 0.38, 0.2, 0.2) if c in ("FFCB52", "FFE9A0") else M("E8385A", "8A0A34") if c == "D98A12" else gold()
    if emit > 1:
        return M(c, shade(c, -0.1), emit=emit, rim=0)
    return M(shade(c, 0.05), shade(c, -0.22), rough=0.6, emit=emit * 0.6, coat=0.1, rim=0.12)


G.mat = better
setup()
S.cycles.samples = 48
for name, make, view, size in (("VictoryBanner", trophybanner, (0, -1, 0.04), (1024, 512)), ("MapMossgateMeadows", map_moss, (0.1, -1, 0.42), (1024, 768)), ("MapSunscarDunes", map_sun, (0.1, -1, 0.42), (1024, 768)), ("MapRimefallPass", map_rime, (0.1, -1, 0.42), (1024, 768))):
    BANNER = name == "VictoryBanner"
    for o in list(S.objects):
        if o not in keepers:
            bpy.data.objects.remove(o)
    make()
    if BANNER:                                                       # jewels, rivets and sparkles on the plate
        for x, c in ((-3.55, "FF3A5A"), (3.55, "FF3A5A"), (-0.75, "4AE070"), (0.75, "4AE070")):
            jewel(x, -0.36 if abs(x) > 1 else -0.42, 0.0 if abs(x) > 1 else 1.95, 0.2 if abs(x) > 1 else 0.14, c)
        for x in (-2.7, -1.35, 0, 1.35, 2.7):
            rivet(x, -0.33, 1.17, 0.08)
            rivet(x, -0.33, -1.17, 0.08)
        spark(-1.9, 2.7, 0.5)
        spark(2.3, 2.3, 0.34)
    bpy.context.view_layer.update()
    S.render.resolution_x, S.render.resolution_y = size
    d = Vector(view).normalized()
    q = (-d).to_track_quat("-Z", "Y")
    inv = q.to_matrix().transposed()
    pts = [inv @ (o.matrix_world @ v.co) for o in S.objects if o.type == "MESH" for v in o.data.vertices]
    lo, hi = [min(p[i] for p in pts) for i in range(2)], [max(p[i] for p in pts) for i in range(2)]
    cam.data.ortho_scale = max(hi[0] - lo[0], (hi[1] - lo[1]) * size[0] / size[1]) * (1.05 if BANNER else 1.0)
    cam.rotation_euler = q.to_euler()
    cam.location = q.to_matrix() @ Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, 0)) + d * 60
    S.render.filepath = os.path.join(OUT, name + ".png")
    bpy.ops.render.render(write_still=True)
print("PICS done")
