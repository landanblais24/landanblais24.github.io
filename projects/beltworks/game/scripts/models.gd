class_name Models extends RefCounted
## Turns the Blender parts in models/models.glb into the finished items and buildings.
## The parts are made by art/build.py. One cell is 2 x 2 m, storeys are 3 m, fronts face -Z.
##
## UV.x holds the glow plus 10 x a paint tag: 1 Mk colour, 2 body panels, 3 frame, 4 item or belt colour.
## A tagged corner keeps shade / lighter / darker in its red, green and blue.

const BELT_COLOR := [Color("ff5a4e"), Color("4cc38a"), Color("b56bff"), Color("3fd6e8"), Color("ff4fa8"), Color("ffe9a0")]
## Body and frame colours: Mk 1 to 4, then one pair for each Mk from 5 to 8.
const LOOK := [[Color("ece7dc"), Color("5b6678")], [Color("4a4068"), Color("6b5a94")], [Color("fff3d6"), Color("d9a93a")],
	[Color("26406e"), Color("8fb4e8")], [Color("23252e"), Color("ffd45a")]]
const GEN_RIG := {
	coal = "gen_drill", raw_copper = "gen_drill", raw_iron = "gen_drill", raw_gold = "gen_digger", raw_obsidium = "gen_digger", moon_rock = "gen_digger",
	fallen_star = "gen_cosmic", sun_shard = "gen_cosmic", void_shard = "gen_cosmic", galaxy_shard = "gen_cosmic"}

static var _parts := {}
static var _items := {}
static var _build := {}


static func _load() -> void:
	var root := (load("res://models/models.glb") as PackedScene).instantiate()
	for n in root.find_children("*", "MeshInstance3D", true, false):
		_parts[String(n.name)] = (n as MeshInstance3D).mesh.surface_get_arrays(0)
	root.free()


static func item(i: int) -> ArrayMesh:
	if not _items.has(i):
		if _parts.is_empty():
			_load()
		var id := Data.item_ids[i]
		var shape: String = Data.ITEM_DEFS[id][3]
		var part := "item_" + id
		if not _parts.has(part):
			part = "item_" + (shape + str(i % 3) if shape == "chunk" else shape)
		_items[i] = _join([[part, 0]], [Color.WHITE, Color.WHITE, Color.WHITE, Data.item_color[i]], [], false)
	return _items[i]


static func belt(tier: int, rails: int) -> ArrayMesh:
	## rails: bit per side (0 front, 1 right, 2 back, 3 left) saying where to put a rail.
	var key := "belt%d_%d" % [tier, rails]
	if not _build.has(key):
		if _parts.is_empty():
			_load()
		var fast := "f" if tier >= 3 else ""
		var list := [["belt" + fast, 0]]
		for s in 4:
			if rails & (1 << s):
				list.append(["rail" + fast, s])
		var c: Color = BELT_COLOR[tier]
		_build[key] = _join(list, [c, c, c, c])
	return _build[key]


static func building(id: String, mk: int) -> ArrayMesh:
	var key := "%s%d" % [id, mk]
	if not _build.has(key):
		if _parts.is_empty():
			_load()
		_build[key] = _make_building(id, mk)
	return _build[key]


static func _make_building(id: String, mk: int) -> ArrayMesh:
	var d = Data.buildings[id]
	if d.kind == Data.BELT:
		return belt(d.tier, 0b1010)
	var t: Color = Data.MK_COLOR[mk - 1]
	var look: Array = LOOK[maxi(mk - 4, 0)]
	var body: Color = look[0]
	var frame: Color = look[1]
	var c := t
	var part := id
	var list := []
	if d.kind == Data.GEN:
		var it: String = Data.item_ids[d.item]
		part = GEN_RIG.get(it, "gen_crystal")
		c = Data.item_color[d.item]
		if _parts.has("cosmic_" + it):
			list.append(["cosmic_" + it, 0])
	list.append([part, 0])
	for k in [3, 5]:
		if mk >= k and _parts.has("%s__%d" % [part, k]):
			list.append(["%s__%d" % [part, k], 0])
	var extra := []
	if mk > 1 and d.up:
		var m := MB.new()
		for k in mk - 1:   # rows of 5 stars
			var row := k / 5
			var wide := mini(mk - 1 - row * 5, 5)
			m.move(5).paint(t, 1.5).star(Vector3((k % 5 - (wide - 1) * .5) * .34, 3.45 + row * .36, 0), .16, .035)
		m.st.index()
		extra = m.st.commit_to_arrays()
	return _join(list, [t, body, frame, c], extra)


static func _join(list: Array, paint: Array, extra := [], lods := true) -> ArrayMesh:
	## list = [[part, quarter turns], ...]
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var col := PackedColorArray()
	var uv := PackedVector2Array()
	var uv2 := PackedVector2Array()
	var idx := PackedInt32Array()
	for e in list:
		var a: Array = _parts[e[0]]
		var turn := Basis(Vector3.UP, -PI / 2 * e[1])
		var pv: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
		var pn: PackedVector3Array = a[Mesh.ARRAY_NORMAL]
		if e[1] != 0:
			pv = Transform3D(turn, Vector3.ZERO) * pv
			pn = Transform3D(turn, Vector3.ZERO) * pn
		var pc: PackedColorArray = a[Mesh.ARRAY_COLOR].duplicate()
		var pu: PackedVector2Array = a[Mesh.ARRAY_TEX_UV].duplicate()
		for i in pu.size():
			var tag := int(pu[i].x * 0.1 + 0.001)
			if tag > 0:
				var s := pc[i]
				var c: Color = paint[tag - 1]
				c = c.lerp(Color.WHITE, s.g).lerp(Color.BLACK, s.b)
				pc[i] = Color(c.r * s.r, c.g * s.r, c.b * (s.r * 0.9 + 0.1))
				pu[i].x -= tag * 10.0
		var base := v.size()
		v.append_array(pv)
		n.append_array(pn)
		col.append_array(pc)
		uv.append_array(pu)
		uv2.append_array(a[Mesh.ARRAY_TEX_UV2])
		for i: int in a[Mesh.ARRAY_INDEX]:
			idx.append(i + base)
	if not extra.is_empty():
		var base := v.size()
		v.append_array(extra[Mesh.ARRAY_VERTEX])
		n.append_array(extra[Mesh.ARRAY_NORMAL])
		col.append_array(extra[Mesh.ARRAY_COLOR])
		uv.append_array(extra[Mesh.ARRAY_TEX_UV])
		uv2.append_array(extra[Mesh.ARRAY_TEX_UV2])
		for i: int in extra[Mesh.ARRAY_INDEX]:
			idx.append(i + base)
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_NORMAL] = n
	arr[Mesh.ARRAY_COLOR] = col
	arr[Mesh.ARRAY_TEX_UV] = uv
	arr[Mesh.ARRAY_TEX_UV2] = uv2
	arr[Mesh.ARRAY_INDEX] = idx
	if not lods:
		var am := ArrayMesh.new()
		am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		return am
	var im := ImporterMesh.new()
	im.add_surface(Mesh.PRIMITIVE_TRIANGLES, arr)
	im.generate_lods(60.0, 25.0, [])   # simpler versions for far away
	return im.get_mesh()
