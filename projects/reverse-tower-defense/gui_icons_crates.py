# Rune Crate and Potion Crate icons (sheet 9 of Config.Icons), 3x Speed and 2x Crates (sheet 10).
# Run: blender -b --factory-startup --python gui_icons_crates.py -- <out folder>
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Matrix
from gui_icons_shop import *


def put(make, at, scale, tilt=0):                                   # draw something small, then move it onto the crate
    old = set(S.objects)
    make()
    bpy.context.view_layer.update()
    m = Matrix.Translation(at) @ Matrix.Rotation(tilt, 4, "Y") @ Matrix.Scale(scale, 4)
    for o in set(S.objects) - old:
        o.matrix_world = m @ o.matrix_world


def rune_crate():
    crate("6A3CC8", "3E1A8A", "FFE27A", "FFB52E")
    put(r3(r_burst, "FF3E9A", "8A1050"), (-0.95, 0.2, 1.75), 0.52, -0.35)
    put(r3(r_shield, "3FA8FF", "123C86"), (0.95, 0.2, 1.75), 0.52, 0.35)
    put(r3(r_target, "FFC21E", "8A5A08"), (0, 0.1, 2.05), 0.6)


def potion_crate():
    crate("C83C9A", "7A1A5A", "A8F6FF", "FFB52E")
    put(lambda: potion("E8303A", "FF8A90"), (-0.85, 0.2, 1.75), 0.5, -0.3)
    put(lambda: potion("3FC84A", "A8F09C"), (0.85, 0.2, 1.75), 0.5, 0.3)
    put(lambda: potion("2E8CFF", "9CD2FF"), (0, 0.1, 1.95), 0.6)


def pass_speed():                                                    # fast forward arrows and x3
    for x, c in ((-1.05, "FF7A1E"), (-0.05, "FFA02E"), (0.95, "FFC52E")):
        poly([(x - 0.55, 1.0), (x + 0.6, 0.15), (x - 0.55, -0.7)], 0.5, c, 0, 0.12, 0.25)
    text("x3", 1.35, W, -0.8, -0.75, 0.9)


def pass_crates():
    put(lambda: crate("6A3CC8", "3E1A8A", "FFE27A", "FFB52E"), (-0.5, 0.9, 0.75), 0.8)
    put(lambda: crate("C83C9A", "7A1A5A", "A8F6FF", "FFB52E"), (0.45, -0.3, 0), 0.95)
    text("x2", 1.35, W, -1.9, -0.7, 0.9)


NEW[:] = [("CrateRune", rune_crate, OBJ), ("CratePotion", potion_crate, OBJ), ("PassSpeed", pass_speed, FLAT), ("PassCrates", pass_crates, OBJ)]
if "passes" in sys.argv:                                             # add this word to draw only sheet 10
    del NEW[:2]
render_all()
