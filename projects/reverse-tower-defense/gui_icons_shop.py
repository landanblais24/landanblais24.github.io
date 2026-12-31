# Shop, rune, potion and special tower icons (sheets 7 and 8 of Config.Icons).
# Run:  blender -b --factory-startup --python gui_icons_shop.py -- <out folder>
# Then: py gui_atlas_shop.py <out folder>
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gui_icons import *

W = "FFFFFF"
Y = -0.42                                                           # front of a rune


def sym(pts, e=0.8, y=Y, c=W, bev=0.02):
    poly(pts, 0.15, c, y, bev, e)


def rune_with(c, dark, draw):
    poly([(0, 1.5), (1.2, 0), (0, -1.5), (-1.2, 0)], 0.5, dark, 0, 0.14)
    poly([(0, 1.18), (0.93, 0), (0, -1.18), (-0.93, 0)], 0.3, c, -0.2, 0.08, 0.35)
    draw()


def r_fist():                                                       # strength: a hammer
    sym([(-0.5, 0.12), (0.5, 0.12), (0.5, 0.52), (-0.5, 0.52)], bev=0.05)
    sym([(-0.09, -0.65), (0.09, -0.65), (0.09, 0.15), (-0.09, 0.15)])


def r_target():                                                     # crit chance: crosshair
    tor((0, Y, 0), 0.4, 0.07, W, emit=0.8)
    for a in range(4):
        x, z = math.cos(a * pi / 2), math.sin(a * pi / 2)
        box((x * 0.42, Y, z * 0.42), (0.34 if x * x > 0.5 else 0.11, 0.15, 0.34 if z * z > 0.5 else 0.11), W, bev=0.02, emit=0.8)
    ball((0, Y, 0), 0.1, W, emit=0.8)


def r_burst():                                                      # crit damage: explosion star
    sym(star(0.66, 0.42, 8))


def r_shield():                                                     # aegis: shield in a ring
    sym([(0, 0.5), (0.36, 0.34), (0.31, -0.14), (0, -0.46), (-0.31, -0.14), (-0.36, 0.34)], bev=0.03)
    tor((0, Y, 0.0), 0.66, 0.05, "FFF3B0", emit=1)


def r_frenzy():                                                     # attack speed: three claw slashes
    for x, k in ((-0.36, 0.8), (0, 1.0), (0.36, 0.8)):
        sym([(x + 0.26 * k, 0.62 * k), (x + 0.1 * k, -0.05), (x - 0.26 * k, -0.62 * k), (x - 0.08 * k, 0.05)])


def r_drop():                                                       # life steal: blood drop
    sym([(0, 0.66)] + ring(0.36, 18, 0, -0.18, 0.5, -pi - 0.5), bev=0.04)


def r_thorns():
    for i in range(3):
        x = (i - 1) * 0.36
        sym([(x - 0.17, -0.42), (x + 0.17, -0.42), (x, 0.55 if i == 1 else 0.25)])
    sym([(-0.6, -0.56), (0.6, -0.56), (0.6, -0.4), (-0.6, -0.4)])


def r_phoenix():                                                    # revive: wings and a flame
    for s in (-1, 1):
        sym([(s * x, z) for x, z in ((0.06, -0.1), (0.35, 0.42), (0.66, 0.5), (0.56, 0.2), (0.62, 0.04), (0.42, -0.08), (0.44, -0.24), (0.06, -0.42))][::s])
    sym([(0, 0.72), (0.15, 0.36), (0, -0.7), (-0.15, 0.36)])


def r_coin():
    tor((0, Y, 0), 0.44, 0.08, W, emit=0.8)
    sym(star(0.32, 0.45))


def with_mark(base, draw):
    base()
    draw()


def p_mark(c, c2, draw):
    potion(c, c2)
    draw()


PY = -1.05
def on_bottle(pts, k, z=-0.35):
    poly([(x * k, z + v * k) for x, v in pts], 0.2, W, PY, 0.03, 0.9)


BOLT = ((0.35, 1.5), (-0.85, -0.15), (-0.12, -0.15), (-0.45, -1.5), (0.9, 0.35), (0.12, 0.35), (0.75, 1.5))
SHIELD = ((0, 1.35), (1.15, 0.95), (1.1, -0.2), (0.7, -0.95), (0, -1.45), (-0.7, -0.95), (-1.1, -0.2), (-1.15, 0.95))


def u_grove():                                                      # Grove Guardian: mossy stone golem with crystal shoulders
    golem("7E8C7A", "55634F", "A6FF5A", "8CFF5A")
    leaves([(0, 0.2, 2.75), (-0.5, 0.2, 2.6), (0.5, 0.2, 2.6), (-1.2, 0.1, 1.45), (1.25, 0.1, 1.5)], "3F8F35", 0.32)
    for x, l, h in ((-1.45, -0.35, 1.5), (-1.0, -0.12, 1.15), (1.45, 0.35, 1.5), (1.0, 0.12, 1.15)):
        crystal((x, 0.15, 2.5), 0.24, h, "7CFF6A", (0, l, 0), 0.6)


def u_pharaoh():                                                    # Sun Pharaoh: golden headdress, floating sun
    human("D9A066", "F4EBDD", "FFB52E", "FFF0A0", glow=2.5)
    poly([(-0.95, 1.35), (-0.62, 2.75), (0, 2.95), (0.62, 2.75), (0.95, 1.35), (0.5, 1.35), (0.5, 2.0), (-0.5, 2.0), (-0.5, 1.35)], 0.7, "2466C8", 0.15, 0.06)
    for z, w_ in ((2.62, 1.36), (2.36, 1.5)):
        box((0, -0.28, z), (w_ * 0.72, 0.12, 0.12), "FFC52E", bev=0.03)
    box((0, -0.3, 1.45), (1.2, 0.6, 0.22), "FFC52E")
    staff("FFC52E", "FFD23A", 1.2)
    ball((0, 0.1, 3.65), 0.42, "FFC52E", emit=1.4)
    for i in range(10):
        a = i / 10 * math.tau
        cyl((math.cos(a) * 0.68, 0.1, 3.65 + math.sin(a) * 0.68), 0.1, 0.3, "FFE27A", (0, pi / 2 - a, 0), 0.01, 4, 0, 1)


def u_reaper():                                                     # Frost Reaper: hooded, ice scythe
    human("BFE3F5", "1E3F86", "8FE3FF", "7CF4FF", True, 3)
    cyl((1.2, -0.5, 1.5), 0.08, 3.4, "DDF3FF")
    poly([(1.3, 3.15), (0.5, 3.45), (-0.4, 3.2), (-0.95, 2.45), (-0.2, 2.85), (0.6, 2.95), (1.3, 2.7)], 0.16, "8FE9FF", -0.55, 0.04, 0.8)
    for x, l in ((-1.05, -0.5), (0.95, 0.4)):
        crystal((x, 0.1, 1.85), 0.18, 0.9, "BDF0FF", (0, l, 0), 0.5)


def x2():
    text("x2", 1.1, W, -1.5, -0.75, 0.9)


def plus(x=0.85, z=-0.85, y=-1.4):
    cyl((x, y, z), 0.52, 0.2, "22A842", (pi / 2, 0, 0))
    box((x, y - 0.18, z), (0.62, 0.12, 0.2), W, bev=0.02, emit=0.8)
    box((x, y - 0.18, z), (0.2, 0.12, 0.62), W, bev=0.02, emit=0.8)


def r3(draw, c, dark):
    return lambda: rune_with(c, dark, draw)


NEW = [
    ("RuneStrength", r3(r_fist, "FF7A1E", "8A3408"), FLAT), ("RuneCritChance", r3(r_target, "FFC21E", "8A5A08"), FLAT),
    ("RuneCritDamage", r3(r_burst, "FF3E9A", "8A1050"), FLAT), ("RuneAegis", r3(r_shield, "3FA8FF", "123C86"), FLAT),
    ("RuneFrenzy", r3(r_frenzy, "FF5A3A", "7A1A3A"), FLAT), ("RuneLifesteal", r3(r_drop, "C81E3E", "4A0618"), FLAT),
    ("RuneThorns", r3(r_thorns, "4FA83E", "1E4A1A"), FLAT), ("RunePhoenix", r3(r_phoenix, "FF8A1E", "A01E1E"), FLAT),
    ("RuneFortune", r3(r_coin, "F0B01E", "7A4A08"), FLAT),
    ("PotionCrit", lambda: p_mark("FFB01E", "FFE27A", lambda: on_bottle(star(1, 0.42, 6), 0.55)), OBJ),
    ("PotionShield", lambda: p_mark("6A7CFF", "B8C4FF", lambda: on_bottle(SHIELD, 0.4)), OBJ),
    ("PotionHaste", lambda: p_mark("FF6A2E", "FFB08A", lambda: on_bottle(BOLT, 0.4)), OBJ),
    ("PotionGold", lambda: p_mark("E8A01E", "FFF0A0", lambda: poly([(x, z - 0.35) for x, z in ring(0.45)], 0.2, "FFE27A", PY, 0.05, 0.8)), OBJ),
    ("PotionEnergy", lambda: p_mark("1EC8E8", "A8F6FF", lambda: on_bottle(BOLT, 0.4)), OBJ),
    ("GroveGuardian", u_grove, OBJ), ("SunPharaoh", u_pharaoh, OBJ), ("FrostReaper", u_reaper, OBJ),
    ("PassGold", lambda: with_mark(coinpile, lambda: text("x2", 1.3, W, -2.4, 0.3, 0.9)), (0.1, -1, 0.35)),
    ("PassXP", xpstar, FLAT),
    ("PassMaterials", lambda: with_mark(lambda: cluster("B45CFF", "E2A8FF"), lambda: text("x2", 1.1, W, -1.6, 0.2, 0.9)), FLAT),
    ("PassRuneSlot", lambda: with_mark(r3(r_burst, "9A5CFF", "3E1A8A"), plus), FLAT),
    ("PassPotionSlot", lambda: with_mark(lambda: potion("E84CC8", "FF9CE8"), plus), FLAT),
    ("PassVIP", lambda: with_mark(crown, lambda: text("V I P", 0.78, W, -0.75, 0.62, 0.9)), FLAT),
]

def render_all():
    for name, make, view in NEW:
        for o in list(S.objects):
            if o not in keepers:
                bpy.data.objects.remove(o)
        make()
        bpy.context.view_layer.update()
        S.render.resolution_x = S.render.resolution_y = 256
        d = Vector(view).normalized()
        q = (-d).to_track_quat("-Z", "Y")
        inv = q.to_matrix().transposed()
        pts = [inv @ (o.matrix_world @ v.co) for o in S.objects if o.type == "MESH" for v in o.data.vertices]
        pts += [inv @ (o.matrix_world @ Vector(c)) for o in S.objects if o.type == "FONT" for c in o.bound_box]
        lo, hi = [min(p[i] for p in pts) for i in range(2)], [max(p[i] for p in pts) for i in range(2)]
        cam.data.ortho_scale = max(hi[0] - lo[0], hi[1] - lo[1]) * 1.09
        cam.rotation_euler = q.to_euler()
        cam.location = q.to_matrix() @ Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, 0)) + d * 60
        S.render.filepath = os.path.join(OUT, name + ".png")
        bpy.ops.render.render(write_still=True)
    print("SHOP ICONS done", len(NEW))


if __name__ == "__main__":
    render_all()
