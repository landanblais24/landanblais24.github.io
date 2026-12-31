# Loads the Blender models (godot/models) and gives them their materials.
# The models come from art/mesa_works.blend, built by art/build.py.
extends RefCounted

const D = preload("res://scripts/data.gd")
const PARTS = preload("res://models/parts.glb")
const ITEMS = preload("res://models/items.glb")
const ISLAND = preload("res://models/island.glb")
const PIVOTS = preload("res://models/pivots.json")

static var _mesh := {}
static var _mat := {}

# Every material in Blender has a matching one here, so the whole game shares just a few
static func mat(kind: String) -> Material:
	if _mat.has(kind): return _mat[kind]
	if kind == "M_Water":
		var w := ShaderMaterial.new()
		w.shader = preload("res://scripts/water.gdshader")
		_mat[kind] = w
		return w
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.roughness = 0.6
	m.metallic_specular = 0.35
	match kind:
		"M_Metal":
			m.roughness = 0.38
			m.metallic = 0.45
			m.metallic_specular = 0.5
		"M_Rubber": m.roughness = 0.9
		"M_Glow":
			m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
			m.albedo_color = Color(1.12, 1.12, 1.12)
		"M_Glass":
			m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
			m.albedo_color = Color(1, 1, 1, 0.36)
			m.roughness = 0.1
		"M_Nature":
			m.roughness = 1.0
			m.metallic_specular = 0.1
		"M_Cloud":
			m.roughness = 1.0
			m.metallic_specular = 0.0
			m.emission_enabled = true
			m.emission = Color(0.3, 0.33, 0.38)
	_mat[kind] = m
	return m

static func _load() -> void:
	for file in [PARTS, ITEMS, ISLAND]:
		var root: Node = file.instantiate()
		for q in root.find_children("*", "MeshInstance3D", true, false):
			var mesh: Mesh = q.mesh
			for i in mesh.get_surface_count(): mesh.surface_set_material(i, mat(mesh.surface_get_material(i).resource_name))
			_mesh[String(q.name)] = mesh
		root.free()

# Any mesh by its Blender name, or null
static func named(n: String) -> Mesh:
	if _mesh.is_empty(): _load()
	return _mesh.get(n)

# body = the still part, spin = the moving part, anim = how it moves, pivot = its height.
# The front of a machine faces -z and has a yellow spout.
static func model(t: String) -> Dictionary:
	return {"body": named(t), "spin": named(t + "_spin"), "pivot": PIVOTS.data.get(t, 0.0), "anim": "bob" if t == "press" else "x" if t == "enricher" else "y"}

static func item(i: String) -> Mesh:
	return named("item_" + i)

# A flat arrow made in code, for showing which way things face
static func arrow(length: float, size: float, y: float, z: float, color: Color) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_color(color)
	st.set_normal(Vector3.UP)
	var s := size / 2
	var tail := z + length
	for p in [Vector3(-0.05, y, z), Vector3(0.05, y, z), Vector3(0.05, y, tail), Vector3(-0.05, y, z), Vector3(0.05, y, tail), Vector3(-0.05, y, tail), Vector3(0, y, z - size * 0.8), Vector3(s, y, z), Vector3(-s, y, z)]: st.add_vertex(p)
	return st.commit()
