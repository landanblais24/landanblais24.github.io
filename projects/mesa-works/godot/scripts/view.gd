# Draws the world. Everything of one kind is drawn in a single batch, so big factories stay fast.
extends Node3D

const D = preload("res://scripts/data.gd")
const World = preload("res://scripts/world.gd")
const Models = preload("res://scripts/models.gd")

# One mesh drawn many times
class Pool:
	var node := MultiMeshInstance3D.new()
	var mm := MultiMesh.new()
	var buf := PackedFloat32Array()
	var stride := 12
	var cap := 0
	var n := 0
	var tinted := false

	func _init(parent: Node, mesh: Mesh, mat: Material, tint := false, shadow := false) -> void:
		tinted = tint
		stride = 16 if tint else 12
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_colors = tint
		mm.mesh = mesh
		node.multimesh = mm
		node.material_override = mat # null = use the materials from Blender
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadow else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		node.custom_aabb = AABB(Vector3(-55, -1, -55), Vector3(110, 30, 110))
		node.visible = false
		parent.add_child(node)

	func begin() -> void:
		n = 0

	func add(b: Basis, o: Vector3, color := Color.WHITE) -> void:
		var i := n * stride
		if i >= buf.size(): buf.resize(maxi(32 * stride, buf.size() * 2))
		buf[i] = b.x.x; buf[i + 1] = b.y.x; buf[i + 2] = b.z.x; buf[i + 3] = o.x
		buf[i + 4] = b.x.y; buf[i + 5] = b.y.y; buf[i + 6] = b.z.y; buf[i + 7] = o.y
		buf[i + 8] = b.x.z; buf[i + 9] = b.y.z; buf[i + 10] = b.z.z; buf[i + 11] = o.z
		if tinted:
			buf[i + 12] = color.r; buf[i + 13] = color.g; buf[i + 14] = color.b; buf[i + 15] = color.a
		n += 1

	func end() -> void:
		node.visible = n > 0
		if n == 0: return
		var want := buf.size() / stride
		if want != cap:
			cap = want
			mm.instance_count = cap
		mm.buffer = buf
		mm.visible_instance_count = n

var w: World
var cam := Camera3D.new()
var parts := {}
var items := {}
var by := {}
var yaw: Array[Basis] = []
var belt_top: Pool
var arrows: Pool
var sel_pool: Pool
var belt_mat: StandardMaterial3D
var box_fill: MeshInstance3D
var box_line: MeshInstance3D
var level_grid := MeshInstance3D.new()
var level_key := ""
var plate_node: Node3D
var plate_size := 0
var ver := -1
const GOOD := Color(1, 1, 1, 1) # see ghost.gdshader
const BAD := Color(1, 1, 1, 0.5)
var time := 0.0
var ghosts: Array = [] # each is {t, c, d, ok}
var selected := {}

static func clear_mat(color: Color, unshaded := true) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.albedo_color = color
	if unshaded: m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	return m

func setup(world: World) -> void:
	w = world
	for d in 4: yaw.append(Basis(Vector3.UP, -d * PI / 2))
	_sky()
	cam.fov = 50
	cam.near = 0.08
	cam.far = 800
	add_child(cam)
	cam.make_current()
	var ghost := ShaderMaterial.new()
	ghost.shader = preload("res://scripts/ghost.gdshader")
	for t in D.PARTS:
		var m := Models.model(t)
		var p := {"m": m, "body": Pool.new(self, m.body, null, D.PARTS[t].has("paint"), t != "glass"), "ghost": Pool.new(self, m.body, ghost, true)}
		if m.spin: p.spin = Pool.new(self, m.spin, null, false, true)
		parts[t] = p
	for i in D.ITEMS: items[i] = Pool.new(self, Models.item(i), null)
	_belt_top()
	var am := clear_mat(Color("#ffd24a"))
	am.cull_mode = BaseMaterial3D.CULL_DISABLED
	arrows = Pool.new(self, Models.arrow(0.3, 0.32, 0.33, -0.85, Color.WHITE), am)
	var cube := BoxMesh.new()
	cube.size = Vector3(1.06, 1.06, 1.06)
	sel_pool = Pool.new(self, cube, clear_mat(Color(0.18, 0.7, 1, 0.36)))
	box_fill = MeshInstance3D.new()
	box_fill.mesh = BoxMesh.new()
	box_fill.material_override = clear_mat(Color(0.18, 0.7, 1, 0.16))
	box_line = MeshInstance3D.new()
	box_line.mesh = _lines(_cube_edges())
	box_line.material_override = clear_mat(Color(0.05, 0.43, 0.82, 1))
	level_grid.material_override = clear_mat(Color(0.91, 0.4, 0.16, 0.4))
	for q in [box_fill, box_line, level_grid]:
		q.visible = false
		q.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(q)
	_far_away()

func _sky() -> void:
	var sm := ProceduralSkyMaterial.new()
	sm.sky_top_color = Color("#2f7fd0")
	sm.sky_horizon_color = Color("#cfe9f7")
	sm.sky_curve = 0.18
	sm.ground_horizon_color = Color("#cfe9f7")
	sm.ground_bottom_color = Color("#6fb4e4")
	sm.ground_curve = 0.12
	sm.sun_angle_max = 8.0
	var sky := Sky.new()
	sky.sky_material = sm
	var e := Environment.new()
	e.background_mode = Environment.BG_SKY
	e.sky = sky
	e.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	e.ambient_light_sky_contribution = 0.5
	e.ambient_light_color = Color("#d6dde0")
	e.ambient_light_energy = 0.75
	e.ssao_enabled = true
	e.ssao_radius = 0.5
	e.ssao_intensity = 1.6
	e.glow_enabled = true
	e.glow_hdr_threshold = 0.95
	e.glow_intensity = 0.5
	e.fog_enabled = true
	e.fog_mode = Environment.FOG_MODE_DEPTH
	e.fog_light_color = Color("#c4e2f4")
	e.fog_depth_begin = 130
	e.fog_depth_end = 620
	e.fog_density = 1.0
	e.fog_sky_affect = 0.0
	var we := WorldEnvironment.new()
	we.environment = e
	add_child(we)
	var sun := DirectionalLight3D.new()
	sun.light_color = Color("#fff0d2")
	sun.light_energy = 1.05
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sun.directional_shadow_max_distance = 130
	sun.shadow_blur = 1.2
	add_child(sun)
	sun.look_at_from_position(Vector3(45, 85, 30), Vector3.ZERO)

func _belt_top() -> void:
	# Draw a little arrow pattern, then slide it along every belt
	var im := Image.create(64, 64, true, Image.FORMAT_RGBA8)
	for y in 64:
		for x in 64:
			var on: bool = absf(y - (24 + absf(x - 32) * 1.1)) < 5.0 and absi(x - 32) < 19
			im.set_pixel(x, y, Color("#7d8b90") if on else Color("#414b4f") if y < 3 else Color("#4a5559"))
	im.generate_mipmaps()
	belt_mat = StandardMaterial3D.new()
	belt_mat.albedo_texture = ImageTexture.create_from_image(im)
	belt_mat.uv1_scale = Vector3(1, 2, 1)
	belt_mat.roughness = 0.9
	belt_mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	var pm := PlaneMesh.new()
	pm.size = Vector2(0.8, 1)
	pm.center_offset = Vector3(0, 0.19, 0)
	belt_top = Pool.new(self, pm, belt_mat)

# Clouds drift past and small islands bob up and down around the factory
var clouds: Array[Node3D] = []
var islets: Array[Node3D] = []

func _far_away() -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 11
	for i in 64:
		var q := MeshInstance3D.new()
		q.mesh = Models.named("cloud_%d" % (i % 4))
		q.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		var low := i % 8 != 0 # most of them float below the island
		var k := rng.randf_range(5, 13) if low else rng.randf_range(5, 9)
		q.scale = Vector3(k, k * 0.7, k)
		q.rotation.y = rng.randf_range(-0.4, 0.4)
		q.position = Vector3(rng.randf_range(-420, 420), rng.randf_range(-125, -70) if low else rng.randf_range(60, 110), rng.randf_range(-420, 420))
		if not low and absf(q.position.z) < 200: q.position.z = 200.0 * (1 if q.position.z > 0 else -1) + q.position.z * 0.5
		add_child(q)
		clouds.append(q)
	for i in 11:
		var q := Node3D.new()
		for n in ["islet_%d" % (i % 4), "islet_%d_water" % (i % 4)]:
			if not Models.named(n): continue
			var part := MeshInstance3D.new()
			part.mesh = Models.named(n)
			part.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			q.add_child(part)
		var k := rng.randf_range(0.7, 1.6)
		q.scale = Vector3(k, k, k)
		q.rotation.y = rng.randf() * TAU
		q.set_meta("a", (i + rng.randf_range(-0.3, 0.3)) * TAU / 11.0)
		q.set_meta("far", rng.randf_range(40, 150))
		q.set_meta("y", rng.randf_range(-32, 14))
		add_child(q)
		islets.append(q)

func _drift(dt: float) -> void:
	for q in clouds:
		q.position.x += dt * (1.2 + q.scale.x * 0.08)
		if q.position.x > 420: q.position.x -= 840
	for i in islets.size():
		var q := islets[i]
		var r: float = plate_size * 0.9 + 14.0 + q.get_meta("far")
		var a: float = q.get_meta("a")
		q.position = Vector3(cos(a) * r, q.get_meta("y") + sin(time * 0.35 + i * 1.7) * 0.9, sin(a) * r)

func _tex(size: int, f: Callable) -> ImageTexture:
	var im := Image.create(size, size, true, Image.FORMAT_RGBA8)
	for y in size:
		for x in size: im.set_pixel(x, y, f.call(x, y))
	im.generate_mipmaps()
	return ImageTexture.create_from_image(im)

func _build_plate() -> void:
	var n := w.half() * 2
	plate_size = n
	if plate_node: plate_node.queue_free()
	plate_node = Node3D.new()
	add_child(plate_node)
	var put := func(mesh: Mesh, mat: Material, pos: Vector3, turn := 0.0) -> void:
		var q := MeshInstance3D.new()
		q.mesh = mesh
		q.material_override = mat
		q.position = pos
		q.rotation.y = turn
		plate_node.add_child(q)
	var top := StandardMaterial3D.new()
	top.albedo_texture = _tex(128, func(x, y):
		if x % 64 == 0 or y % 64 == 0 or x % 64 == 63 or y % 64 == 63: return Color("#aeab9f")
		return Color("#c8c4b8") if (x / 64 + y / 64) % 2 else Color("#cfcbc0"))
	top.uv1_scale = Vector3(n / 2.0, n / 2.0, 1)
	top.roughness = 0.95
	top.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	var pm := PlaneMesh.new()
	pm.size = Vector2(n, n)
	put.call(pm, top, Vector3.ZERO)
	var hz := StandardMaterial3D.new()
	hz.albedo_texture = _tex(64, func(x, y): return Color("#2b3336") if posmod(x + y / 2, 64) < 32 else Color("#f2b632"))
	hz.uv1_scale = Vector3(n, 1, 1)
	var under := StandardMaterial3D.new()
	under.albedo_color = Color("#59656a")
	var qm := QuadMesh.new()
	qm.size = Vector2(n + 0.6, 0.5)
	for i in 4: put.call(qm, hz, Basis(Vector3.UP, i * PI / 2) * Vector3(0, -0.27, n / 2.0 + 0.301), i * PI / 2)
	var rim := BoxMesh.new()
	rim.size = Vector3(n + 0.6, 0.5, n + 0.6)
	put.call(rim, under, Vector3(0, -0.27, 0))
	# the island this plate sits on: there is one for every plate size
	var name_ := "island_%d" % n
	put.call(Models.named(name_), null, Vector3.ZERO)
	var water := Models.named(name_ + "_water")
	put.call(water, null, Vector3.ZERO)
	(Models.mat("M_Water") as ShaderMaterial).set_shader_parameter("bottom", water.get_aabb().position.y)

func _lines(pts: PackedVector3Array) -> ArrayMesh:
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = pts
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_LINES, a)
	return m

func _cube_edges() -> PackedVector3Array:
	var p := PackedVector3Array()
	for a in [-0.5, 0.5]:
		for b in [-0.5, 0.5]:
			p.append_array([Vector3(-0.5, a, b), Vector3(0.5, a, b), Vector3(a, -0.5, b), Vector3(a, 0.5, b), Vector3(a, b, -0.5), Vector3(a, b, 0.5)])
	return p

static func corner(c: Vector3i) -> Vector3:
	return Vector3(c.x + 0.5, c.y, c.z + 0.5)

func _rebuild() -> void:
	by = {}
	for e in w.map.values():
		if not by.has(e.t): by[e.t] = []
		by[e.t].append(e)
	for t in parts:
		var p: Dictionary = parts[t]
		p.body.begin()
		for e in by.get(t, []):
			var o := corner(e.pos)
			p.body.add(yaw[e.d], o, Color(e.r).srgb_to_linear() if p.body.tinted and e.r != "" else Color.WHITE)
		p.body.end()
	belt_top.begin()
	for e in by.get("belt", []): belt_top.add(yaw[e.d], corner(e.pos))
	belt_top.end()

func _item_pos(e: World.Ent, it: World.Item, ahead: float) -> Vector3:
	var p := it.p
	var f := it.f
	var out := it.o
	if it.moving and ahead > 0.0:
		p += ahead
		# follow the path into the next parts, around corners and up lifts
		for hop in 9:
			if (e.k == World.K.SPLIT or e.k == World.K.SORT) and out < 0: p = minf(p, 0.5)
			if p <= e.length: break
			var n := w.next_of(e, out)
			if n[0] == null or not n[0].conveyor or not w.can_face(n[0], n[1]):
				p = e.length
				break
			p -= e.length - (0.0 if n[1] < 4 else 0.5)
			e = n[0]
			f = n[1]
			out = -1
	var o := Vector3(e.pos.x + 0.5, e.pos.y + 0.2, e.pos.z + 0.5)
	if p < 0.5:
		if f < 4: o -= Vector3(World.DIR[f]) * (0.5 - p)
		return o
	var k := p - 0.5
	if e.k == World.K.LIFT and not e.top: o.y += k
	elif e.k == World.K.DROP: o.y -= k
	elif e.k == World.K.SPLIT or e.k == World.K.SORT:
		if out >= 0: o += Vector3(World.DIR[out]) * k
	else: o += Vector3(World.DIR[e.d]) * k
	return o

# ahead = how far items have travelled since the last factory step, so they glide smoothly
func draw(dt: float, ahead: float) -> void:
	time += dt
	if plate_size != w.half() * 2: _build_plate()
	if ver != w.version:
		ver = w.version
		_rebuild()
	_drift(dt)
	belt_mat.uv1_offset.y = fmod(belt_mat.uv1_offset.y + dt * minf(w.belt_speed(), 9.0) * 2.0, 1.0) # faster than 9 looks like it runs backwards
	for t in parts:
		var p: Dictionary = parts[t]
		if not p.has("spin"): continue
		var rate := 1.6 if t == "seller" else 3.0 + minf(16.0, sqrt(w.speed(t)) * 2.2)
		var a: String = p.m.anim
		p.spin.begin()
		for e in by.get(t, []):
			if e.busy or t == "seller": e.ang = fmod(e.ang + dt * rate, TAU * 5.0)
			var o := corner(e.pos)
			o.y += p.m.pivot
			var b: Basis = yaw[e.d]
			if a == "bob": o.y += sin(e.ang * 1.4) * 0.1 - 0.03
			else: b = b * Basis(Vector3.UP if a == "y" else Vector3.RIGHT, e.ang)
			p.spin.add(b, o)
		p.spin.end()
	for i in items: items[i].begin()
	for e in w.list:
		for it in e.items:
			var k := 1.5 + minf(0.75, log(it.n) * 0.13)
			items[it.t].add(Basis.from_scale(Vector3(k, k, k)), _item_pos(e, it, ahead))
	for i in items: items[i].end()
	_draw_ghosts()

func _draw_ghosts() -> void:
	for t in parts: parts[t].ghost.begin()
	arrows.begin()
	for g in ghosts:
		var o := corner(g.c)
		parts[g.t].ghost.add(yaw[g.d], o, GOOD if g.ok else BAD)
		if ghosts.size() < 40 and not D.PARTS[g.t].has("paint") and g.t != "seller" and g.t != "dropper": arrows.add(yaw[g.d], o)
	for t in parts: parts[t].ghost.end()
	arrows.end()
	sel_pool.begin()
	for e in selected:
		var h: float = D.PARTS[e.t].h + 0.02
		sel_pool.add(Basis.from_scale(Vector3(1, h, 1)), corner(e.pos) + Vector3(0, h * 0.5, 0))
	sel_pool.end()

func show_box(on: bool, a := Vector3i.ZERO, b := Vector3i.ZERO, y0 := 0, y1 := 1) -> void:
	box_fill.visible = on
	box_line.visible = on
	if not on: return
	var lo := Vector3(mini(a.x, b.x), y0, mini(a.z, b.z))
	var hi := Vector3(maxi(a.x, b.x) + 1, y1, maxi(a.z, b.z) + 1)
	for q in [box_fill, box_line]:
		q.position = (lo + hi) / 2 + Vector3(0, 0.02, 0)
		q.scale = hi - lo

func show_level(y: int) -> void:
	var k := "%d %d" % [y, plate_size]
	if k == level_key: return
	level_key = k
	level_grid.visible = y > 0
	if y == 0: return
	var p := PackedVector3Array()
	var h := plate_size / 2.0
	for i in plate_size + 1: p.append_array([Vector3(i - h, y, -h), Vector3(i - h, y, h), Vector3(-h, y, i - h), Vector3(h, y, i - h)])
	level_grid.mesh = _lines(p)

# March a line of sight through the grid and find the first part it touches
func pick(screen: Vector2, skip := {}) -> Dictionary:
	var o := cam.project_ray_origin(screen)
	var d := cam.project_ray_normal(screen)
	for i in 3: if absf(d[i]) < 1e-9: d[i] = 1e-9
	var res := {"o": o, "d": d, "e": null, "n": Vector3i.ZERO}
	var h := w.half()
	var lo := Vector3(-h, 0, -h)
	var hi := Vector3(h, D.MAX_Y, h)
	var t0 := 0.0
	var t1 := 900.0
	for i in 3:
		var a := (lo[i] - o[i]) / d[i]
		var b := (hi[i] - o[i]) / d[i]
		t0 = maxf(t0, minf(a, b))
		t1 = minf(t1, maxf(a, b))
	if t0 >= t1: return res
	var c := Vector3i((o + d * (t0 + 1e-4)).floor())
	var st := Vector3i(signf(d.x), signf(d.y), signf(d.z))
	var next := Vector3.ZERO
	for i in 3: next[i] = ((c[i] + 1 if st[i] > 0 else c[i]) - o[i]) / d[i]
	for guard in 400:
		var e := w.at(c)
		if e and not skip.has(e):
			var top := Vector3(c) + Vector3(1, D.PARTS[e.t].h, 1)
			var n0 := -INF
			var n1 := INF
			var ax := 1
			for i in 3:
				var a := (c[i] - o[i]) / d[i]
				var b := (top[i] - o[i]) / d[i]
				if minf(a, b) > n0:
					n0 = minf(a, b)
					ax = i
				n1 = minf(n1, maxf(a, b))
			if n0 <= n1 and n1 > 0:
				res.e = e
				var nm := Vector3i.ZERO
				nm[ax] = -st[ax]
				res.n = nm
				return res
		var i := next.min_axis_index()
		if next[i] > t1: break
		c[i] += st[i]
		next[i] += absf(1.0 / d[i])
	return res

# Where the line of sight crosses height y. Returns null when it never does.
func plane_hit(ray: Dictionary, y: int):
	var t: float = (y - ray.o.y) / ray.d.y
	if t <= 0 or t > 600: return null
	return Vector3i(floori(ray.o.x + ray.d.x * t), y, floori(ray.o.z + ray.d.z * t))

# Photograph every part and item once, to use as button pictures
func icons() -> Dictionary:
	const S := 128
	const COLS := 10
	var names := D.PARTS.keys() + D.ITEMS.keys()
	var rows := ceili(names.size() / float(COLS))
	var vp := SubViewport.new()
	vp.size = Vector2i(COLS * S, rows * S)
	vp.own_world_3d = true
	vp.transparent_bg = true
	vp.msaa_3d = Viewport.MSAA_4X
	vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	var env := WorldEnvironment.new()
	env.environment = Environment.new()
	env.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.environment.ambient_light_color = Color("#e6e6e6")
	env.environment.ambient_light_energy = 0.75
	vp.add_child(env)
	var cam2 := Camera3D.new()
	cam2.projection = Camera3D.PROJECTION_ORTHOGONAL
	cam2.size = rows * 2.0
	cam2.far = 200
	cam2.basis = Basis.looking_at(Vector3(0.62, -0.62, 0.85))
	cam2.position = cam2.basis.z * 60
	vp.add_child(cam2)
	var sun := DirectionalLight3D.new()
	sun.basis = Basis.looking_at(Vector3(2, -5, 3))
	sun.light_energy = 1.0
	vp.add_child(sun)
	for i in names.size():
		var t: String = names[i]
		var holder := Node3D.new()
		var x := (i % COLS) - (COLS - 1) / 2.0
		var y := (rows - 1) / 2.0 - i / COLS
		holder.position = cam2.basis.x * x * 2.0 + cam2.basis.y * y * 2.0
		vp.add_child(holder)
		if D.PARTS.has(t):
			var m := Models.model(t)
			var drop := Vector3(0, -0.15 if t == "belt" else -0.5, 0)
			var tint: Color = {"block": Color("#d8d3c6"), "glass": Color(0.49, 0.77, 0.86, 1.6), "light": Color("#ffcf5c"), "belt": Color(2.2, 2.2, 2.2)}.get(t, Color.WHITE)
			_icon_mesh(holder, m.body, drop, 1.0, tint)
			if m.spin: _icon_mesh(holder, m.spin, drop + Vector3(0, m.pivot, 0), 1.0)
			if t == "belt": _icon_mesh(holder, Models.arrow(0.4, 0.4, 0.2, -0.05, Color("#ffd24a").srgb_to_linear()), drop, 1.0)
		else:
			var mesh := Models.item(t)
			var box := mesh.get_aabb()
			var k := 1.35 / box.get_longest_axis_size()
			_icon_mesh(holder, mesh, -box.get_center() * k, k)
	add_child(vp)
	await RenderingServer.frame_post_draw
	await RenderingServer.frame_post_draw
	var im := vp.get_texture().get_image()
	vp.queue_free()
	im.generate_mipmaps()
	var sheet := ImageTexture.create_from_image(im)
	var out := {}
	for i in names.size():
		var at := AtlasTexture.new()
		at.atlas = sheet
		at.region = Rect2((i % COLS) * S, (i / COLS) * S, S, S)
		out[names[i]] = at
	return out

func _icon_mesh(parent: Node3D, mesh: Mesh, pos: Vector3, k: float, tint := Color.WHITE) -> void:
	var q := MeshInstance3D.new()
	q.mesh = mesh
	for i in mesh.get_surface_count():
		var m: Material = mesh.surface_get_material(i)
		if m == null: m = Models.mat("M_Glow")
		elif tint != Color.WHITE:
			m = m.duplicate()
			m.albedo_color *= tint
		q.set_surface_override_material(i, m)
	q.position = pos
	q.scale = Vector3(k, k, k)
	parent.add_child(q)
