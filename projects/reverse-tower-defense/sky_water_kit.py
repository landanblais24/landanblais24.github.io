# Lobby sky + water kit: 3 soft cloud meshes and 2 tiling waterfall textures.
# Run:  blender -b --factory-startup --python sky_water_kit.py -- <out folder>
#   lobby_clouds.glb    Cloud1..Cloud3: puffs fused into one smooth mesh, softly flattened underneath
#   water_sheet.png     the body of the water: blue with soft lighter bands (tiles along its height)
#   water_streaks.png   white foam streaks on transparent (tiles along its height)
import bpy, math, os, random, sys
import numpy as np

out = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------------------------------------------------------------- clouds
# Hand-placed main puffs (x, y, z, radius) so each cloud has a clear silhouette.
CLOUDS = {
    "Cloud1": [(0, 0, 3.2, 5.6), (-6.5, 0.4, 1.8, 4.2), (6.2, -0.3, 2.2, 4.6), (-11.5, 0, 0.6, 2.9), (11.4, 0.4, 0.8, 3.1), (2.4, -3.2, 1.2, 3.6), (-3, 3, 1.4, 3.6)],
    "Cloud2": [(-3.4, 0, 3.6, 5.2), (4.2, 0.4, 2.4, 4.8), (-9.4, -0.6, 1.2, 3.6), (10.2, 0, 0.9, 3.4), (15.0, 0.3, 0.2, 2.2), (0.5, 3.2, 1.2, 3.8), (0.8, -3.0, 0.9, 3.4), (-14, 0, 0.2, 2.1)],
    "Cloud3": [(0, 0, 2.8, 4.8), (5.4, 0.5, 1.2, 3.4), (-5.4, -0.4, 1.4, 3.7), (0.4, 3.0, 0.9, 3.2), (-0.4, -3.0, 0.8, 3.0)],
}
made = []
for ci, (name, puffs) in enumerate(CLOUDS.items()):
    rng = random.Random(40 + ci)
    objs = []
    small = []
    # smaller bumps on the upper half of each big puff
    for x, y, z, r in puffs:
        for _ in range(5):
            a, e = rng.uniform(0, math.tau), rng.uniform(0.15, 1.2)
            d = r * 0.78
            small.append((x + math.cos(a) * math.cos(e) * d, y + math.sin(a) * math.cos(e) * d, z + math.sin(e) * d, r * rng.uniform(0.36, 0.5)))
    for x, y, z, r in puffs + small:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=r, location=(x, y, z))
        objs.append(bpy.context.object)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # squash everything under z = 0 into a gentle belly instead of a flat plate
    for v in o.data.vertices:
        if v.co.z < 0:
            v.co.z *= 0.35
    md = o.modifiers.new("Remesh", "REMESH")
    md.mode = "VOXEL"
    md.voxel_size = 0.4
    bpy.ops.object.modifier_apply(modifier="Remesh")
    md = o.modifiers.new("Smooth", "SMOOTH")
    md.factor = 0.5
    md.iterations = 5
    bpy.ops.object.modifier_apply(modifier="Smooth")
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    md = o.modifiers.new("Decimate", "DECIMATE")
    md.ratio = min(1, 2600 / tris)
    bpy.ops.object.modifier_apply(modifier="Decimate")
    bpy.ops.object.shade_smooth()
    o.name = o.data.name = name
    made.append((name, sum(len(p.vertices) - 2 for p in o.data.polygons), [round(d, 1) for d in o.dimensions]))
    o.location.x = ci * 45
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=os.path.join(out, "lobby_clouds.glb"), export_format="GLB", use_selection=True, export_apply=True, export_yup=True)
print("CLOUDS", made)

# ---------------------------------------------------------------- water textures
W, H = 256, 512
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)


def streaks(seed, count, len_rng, wid_rng):
    """Long soft streaks that wrap top to bottom, so the picture tiles along the flow."""
    r = random.Random(seed)
    a = np.zeros((H, W), np.float32)
    for _ in range(count):
        cx, cy = r.uniform(0, W), r.uniform(0, H)
        ln, wd = r.uniform(*len_rng), r.uniform(*wid_rng)
        dy = (yy - cy + H / 2) % H - H / 2
        dx = xx - cx - 3 * np.sin(yy / H * math.tau + cx)       # a slight wobble, also tiling
        t = np.clip(1 - np.abs(dy) / ln, 0, 1)                  # tapers to both ends
        a = np.maximum(a, np.clip(1.15 - np.abs(dx) / (wd * np.sqrt(t) + 0.01), 0, 1) * np.minimum(1, t * 3))
    return a


def save(name, rgb, alpha):
    img = bpy.data.images.new(name, W, H, alpha=True)
    img.alpha_mode = "STRAIGHT"
    px = np.dstack([rgb, alpha]).astype(np.float32)
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw = os.path.join(out, name + ".png")
    img.file_format = "PNG"
    img.save()


edge = np.clip(np.minimum(xx, W - 1 - xx) / 14, 0, 1)           # soft sides
light = streaks(1, 34, (70, 190), (5, 15))
deep = streaks(2, 22, (90, 220), (6, 16))
base, hi, lo = (np.array(c, np.float32) for c in ((0.42, 0.78, 0.98), (0.80, 0.95, 1.0), (0.25, 0.62, 0.92)))
rgb = base + (lo - base) * (deep * 0.75)[..., None]
rgb = rgb + (hi - rgb) * (light * 0.85)[..., None]
save("water_sheet", rgb, edge * 0.96)
foam = streaks(3, 30, (40, 130), (2.5, 7))
save("water_streaks", np.ones((H, W, 3), np.float32), foam * edge)
print("TEXTURES ok")
