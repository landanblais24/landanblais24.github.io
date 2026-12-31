class_name WorldView extends Node3D
## Draws a Sim. Never changes it.

const CELL := 2.0
const STOREY := 3.0
const BELT_TOP := 0.47

var sim: Sim
var nodes := {}          # cell -> MeshInstance3D
var floor_nodes := {}
var icons := {}          # cell -> MeshInstance3D floating product
var smoke := {}
var popups := Node3D.new()
var jams := {}           # cell -> why it is stuck
var jam_t := {}          # cell -> how many checks in a row it has been stuck
var jam_marks := {}      # cell -> Label3D
var watch = preload("res://scripts/watch.gd").new()
var pictures := {}       # item pictures, made by the UI
var show_waits := false
var wait_marks := {}     # cell -> bubble with the item a machine is short of
var bubble: Texture2D
var mat_build := ShaderMaterial.new()
var mat_item := ShaderMaterial.new()
var mat_icon := ShaderMaterial.new()
var mat_ground := ShaderMaterial.new()
var mat_border := ShaderMaterial.new()
var mat_glass := StandardMaterial3D.new()
var item_mm := {}        # item -> MultiMeshInstance3D
var border_node: MeshInstance3D
var smoke_mat: ParticleProcessMaterial
var smoke_mesh: Mesh
var shapes := {}
var sounds := true
var env: Environment
var sun: DirectionalLight3D


static func to_world(c: Vector3i) -> Vector3:
	return Vector3(c.x * CELL, c.y * STOREY, c.z * CELL)


static func to_cell(p: Vector3) -> Vector3i:
	return Vector3i(roundi(p.x / CELL), floori(p.y / STOREY + 0.001), roundi(p.z / CELL))


func _ready() -> void:
	var toon := load("res://shaders/toon.gdshader") as Shader
	mat_build.shader = toon
	mat_item.shader = toon
	mat_item.set_shader_parameter("item_mode", 1.0)
	mat_icon.shader = toon
	mat_icon.set_shader_parameter("item_mode", 2.0)
	mat_ground.shader = load("res://shaders/ground.gdshader")
	mat_border.shader = load("res://shaders/border.gdshader")
	mat_glass.albedo_color = Color(0.6, 0.85, 1.0, 0.18)
	mat_glass.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat_glass.roughness = 0.05
	mat_glass.metallic = 0.3
	add_child(popups)
	_make_scenery()
	_make_smoke()


func _make_scenery() -> void:
	var we := WorldEnvironment.new()
	env = Environment.new()
	var sky_m := ProceduralSkyMaterial.new()
	sky_m.sky_top_color = Color("2f6fd6")
	sky_m.sky_horizon_color = Color("b4dcff")
	sky_m.ground_bottom_color = Color("26334a")
	sky_m.ground_horizon_color = Color("9cc4ea")
	sky_m.sun_angle_max = 12.0
	var sky := Sky.new()
	sky.sky_material = sky_m
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_color = Color("cfd8ea")
	env.ambient_light_sky_contribution = 0.35
	env.ambient_light_energy = 0.55
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_white = 1.6
	env.glow_enabled = true
	env.glow_intensity = 0.55
	env.glow_bloom = 0.02
	env.glow_hdr_threshold = 1.1
	env.ssao_enabled = true
	env.ssao_radius = 1.2
	env.ssao_intensity = 1.6
	env.fog_enabled = true
	env.fog_light_color = Color("a8cdf0")
	env.fog_density = 0.0012
	env.fog_sky_affect = 0.0
	we.environment = env
	add_child(we)
	sun = DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-52, 38, 0)
	sun.light_energy = 1.25
	sun.light_color = Color("fff1dc")
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 110.0
	add_child(sun)
	var ground := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(1200, 1200)
	ground.mesh = pm
	ground.material_override = mat_ground
	add_child(ground)
	var body := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	cs.shape = WorldBoundaryShape3D.new()
	body.add_child(cs)
	add_child(body)
	border_node = MeshInstance3D.new()
	border_node.material_override = mat_border
	border_node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(border_node)


func _make_smoke() -> void:
	smoke_mat = ParticleProcessMaterial.new()
	smoke_mat.direction = Vector3.UP
	smoke_mat.spread = 12.0
	smoke_mat.initial_velocity_min = 0.7
	smoke_mat.initial_velocity_max = 1.1
	smoke_mat.gravity = Vector3(0.25, 0.25, 0.0)
	smoke_mat.scale_min = 0.6
	smoke_mat.scale_max = 1.2
	var curve := Curve.new()
	curve.add_point(Vector2(0, 0.3))
	curve.add_point(Vector2(0.5, 1))
	curve.add_point(Vector2(1, 0))
	var ct := CurveTexture.new()
	ct.curve = curve
	smoke_mat.scale_curve = ct
	var m := MB.new()
	m.paint(Color("c5cbd6")).ball(Vector3.ZERO, 0.2, 6)
	smoke_mesh = m.done()
	smoke_mesh.surface_set_material(0, mat_build)


func show_sim(s: Sim) -> void:
	sim = s
	for d in [nodes, floor_nodes]:
		for c in d:
			d[c].queue_free()
		d.clear()
	icons.clear()
	smoke.clear()
	for p in popups.get_children():
		p.queue_free()
	for c in jam_marks:
		jam_marks[c].queue_free()
	jam_marks.clear()
	jams.clear()
	jam_t.clear()
	for c in wait_marks:
		wait_marks[c].queue_free()
	wait_marks.clear()
	watch.clear()
	for t in item_mm:
		item_mm[t].multimesh.visible_instance_count = 0
	sim.events.clear()
	for c in sim.grid:
		_add(c, false)
	for c in sim.floors:
		_add_floor(c)
	_draw_border()
	after_tick()


func _draw_border() -> void:
	var r := (sim.half() + 0.5) * CELL
	var m := SurfaceTool.new()
	m.begin(Mesh.PRIMITIVE_TRIANGLES)
	var h := 26.0
	var p := [Vector3(-r, 0, -r), Vector3(r, 0, -r), Vector3(r, 0, r), Vector3(-r, 0, r)]
	var up := Vector3(0, h, 0)
	for i in 4:
		var a: Vector3 = p[i]
		var b: Vector3 = p[(i + 1) % 4]
		for v in [a, b, b + up, a, b + up, a + up]:
			m.add_vertex(v)
	border_node.mesh = m.commit()
	mat_ground.set_shader_parameter("half_size", r)


func after_tick() -> void:
	## Call after every simulation step.
	for e in sim.events:
		match e[0]:
			"add": _add(e[1], true)
			"del": _del(e[1])
			"mod": _refresh(e[1], true)
			"floor": _add_floor(e[1])
			"nofloor":
				if floor_nodes.has(e[1]):
					floor_nodes[e[1]].queue_free()
					floor_nodes.erase(e[1])
			"border": _draw_border()
	sim.events.clear()
	watch.tick(sim)
	_draw_items()
	if sim.tick % 5 == 0:
		_machines()
		_find_jams()
		_show_waits()


func set_alpha(a: float) -> void:
	mat_item.set_shader_parameter("alpha_step", clampf(a, 0.0, 1.0))


# ---------------------------------------------------------------- buildings

func _rails(b: Sim.B) -> int:
	var r := 0
	for side in [1, 2, 3]:
		var o: Sim.B = sim.grid.get(b.cell + Sim.DV[(b.dir + side) % 4])
		var feeds := false
		if o != null:
			var toward: int = (b.dir + side + 2) % 4
			match o.kind:
				Data.BELT, Data.GEN, Data.MACH: feeds = o.dir == toward
				Data.SPLIT: feeds = b.dir != toward or side == 2
				Data.FILTER: feeds = toward != (o.dir + 2) % 4
		if not feeds:
			r |= 1 << side
	return r


func _mesh_for(b: Sim.B) -> Mesh:
	if b.kind == Data.BELT:
		return Models.belt(b.tier, _rails(b))
	return Models.building(b.id, b.mk)


func _add(c: Vector3i, pop: bool) -> void:
	_del(c, false)
	var b: Sim.B = sim.grid.get(c)
	if b == null:
		return
	var n := MeshInstance3D.new()
	n.mesh = _mesh_for(b)
	n.material_override = mat_build
	n.position = to_world(c)
	n.rotation.y = -b.dir * PI / 2
	add_child(n)
	nodes[c] = n
	if b.kind != Data.BELT:
		n.set_instance_shader_parameter("phase", float(posmod(c.x * 7 + c.z * 13, 17)) * 0.37)
	var h: float = Data.buildings[b.id].h
	var body := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	if not shapes.has(h):
		var bs := BoxShape3D.new()
		bs.size = Vector3(CELL, h, CELL)
		shapes[h] = bs
	cs.shape = shapes[h]
	cs.position.y = h / 2
	body.add_child(cs)
	n.add_child(body)
	match b.id:
		"smelter", "alloy_furnace":
			var p := GPUParticles3D.new()
			p.process_material = smoke_mat
			p.draw_pass_1 = smoke_mesh
			p.amount = 7
			p.lifetime = 3.0
			p.position = Vector3(.35, 2.8, .4) if b.id == "smelter" else Vector3(.62, 2.95, .74)
			p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			p.emitting = false
			n.add_child(p)
			smoke[c] = p
		"lamp":
			var l := OmniLight3D.new()
			l.light_color = Color("ffdf9e")
			l.light_energy = 2.5
			l.omni_range = 11.0
			l.position.y = 2.4
			n.add_child(l)
		"glass":
			var g := MeshInstance3D.new()
			var bm := BoxMesh.new()
			bm.size = Vector3(1.9, 2.95, 1.9)
			g.mesh = bm
			g.position.y = 1.5
			g.material_override = mat_glass
			n.add_child(g)
	if pop:
		_pop(n)
		_neighbours(c)


func _pop(n: Node3D) -> void:
	n.scale = Vector3(0.75, 0.6, 0.75)
	n.create_tween().tween_property(n, "scale", Vector3.ONE, 0.22).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


func _del(c: Vector3i, around := true) -> void:
	if nodes.has(c):
		nodes[c].queue_free()
		nodes.erase(c)
	icons.erase(c)
	smoke.erase(c)
	if around:
		_neighbours(c)


func _neighbours(c: Vector3i) -> void:
	for i in 4:
		_refresh(c + Sim.DV[i], false)


func _refresh(c: Vector3i, direct: bool) -> void:
	var b: Sim.B = sim.grid.get(c)
	if b == null or not nodes.has(c):
		return
	var n: MeshInstance3D = nodes[c]
	if direct or b.kind == Data.BELT:
		n.mesh = _mesh_for(b)
		n.rotation.y = -b.dir * PI / 2
	if direct:
		_pop(n)
		_neighbours(c)


func _add_floor(c: Vector3i) -> void:
	if floor_nodes.has(c):
		return
	var n := MeshInstance3D.new()
	n.mesh = Models.building("floor", 1)
	n.material_override = mat_build
	n.position = to_world(c)
	var body := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = Vector3(CELL, 0.1, CELL)
	cs.shape = bs
	cs.position.y = -0.05
	body.add_child(cs)
	n.add_child(body)
	add_child(n)
	floor_nodes[c] = n


func _machines() -> void:
	var cam := get_viewport().get_camera_3d()
	var eye := cam.global_position if cam else Vector3.ZERO
	for c in sim.grid:
		var b: Sim.B = sim.grid[c]
		if b.kind == Data.BELT or b.kind == Data.BLOCK or not nodes.has(c):
			continue
		var n: MeshInstance3D = nodes[c]
		if b.kind == Data.GEN or b.kind == Data.MACH:
			var on := 1.0 if b.status == Sim.ST_WORK else 0.0
			if on > 0.0 and b.id == "fabricator":
				# It visibly moves faster with every level. The square root keeps a Mk 8 from turning into a blur.
				on = sqrt(sim._speed(b) / 100.0)
			if n.get_meta("on", -1.0) != on:
				n.set_meta("on", on)
				n.set_instance_shader_parameter("active", on)
				if smoke.has(c):
					smoke[c].emitting = on > 0.5
			if b.kind == Data.MACH and b.out_t >= 0 and n.get_meta("icon", -1) != b.out_t:
				n.set_meta("icon", b.out_t)
				if not icons.has(c):
					var i := MeshInstance3D.new()
					i.material_override = mat_icon
					i.position.y = 2.75
					i.scale = Vector3.ONE * 1.15
					i.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
					n.add_child(i)
					icons[c] = i
				icons[c].mesh = Models.item(b.out_t)
		elif b.kind == Data.SELL and b.pop > 0 and sim.tick % 10 == 0:
			var p := to_world(c) + Vector3(0, 3.5, 0)
			if p.distance_to(eye) < 70.0:
				_float_text(p, "+" + Data.money(b.pop))
			b.pop = 0


func _find_jams() -> void:
	## Runs twice a second. Only warns after three seconds, so half-built lines don't nag.
	var still := {}
	jams.clear()
	for c in sim.grid:
		var why := sim.jam_reason(sim.grid[c])
		if why != "":
			still[c] = jam_t.get(c, 0) + 1
			if still[c] >= 6:
				jams[c] = why
	jam_t = still
	for c in jam_marks.keys():
		if not jams.has(c):
			jam_marks[c].queue_free()
			jam_marks.erase(c)
	for c in jams:
		if jam_marks.has(c):
			continue
		var l := Label3D.new()
		l.text = "!"
		l.font_size = 200
		l.pixel_size = 0.006
		l.outline_size = 60
		l.modulate = Color("ffe14a")
		l.outline_modulate = Color("d81f2f")
		l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		l.no_depth_test = true
		l.render_priority = 2
		l.outline_render_priority = 1
		var y := 1.5 if Data.buildings[sim.grid[c].id].h < 1.5 else 4.1
		l.position = to_world(c) + Vector3(0, y, 0)
		add_child(l)
		jam_marks[c] = l
		var tw := l.create_tween().set_loops()
		tw.tween_property(l, "position:y", l.position.y + 0.25, 0.45).set_trans(Tween.TRANS_SINE)
		tw.tween_property(l, "position:y", l.position.y, 0.45).set_trans(Tween.TRANS_SINE)


func _show_waits() -> void:
	## A bubble above every machine that is falling behind, with the item it waits for.
	for c in wait_marks.keys():
		if not show_waits or jams.has(c) or not watch.is_short(c):
			wait_marks[c].queue_free()
			wait_marks.erase(c)
	if not show_waits:
		return
	for c in sim.grid:
		if jams.has(c) or not watch.is_short(c):
			continue
		var e = watch.at[c]
		if not wait_marks.has(c):
			var s := Node3D.new()
			s.add_child(_sprite(_bubble(), 0.0085, 3))   # its own node, or its colour would tint the picture
			s.position = to_world(c) + Vector3(0, 4.0, 0)
			var pic := _sprite(null, 0.0056, 4)
			s.add_child(pic)
			var q := Label3D.new()
			q.text = "?"
			q.font_size = 120
			q.pixel_size = 0.0048
			q.billboard = BaseMaterial3D.BILLBOARD_ENABLED
			q.no_depth_test = true
			q.render_priority = 4
			q.outline_render_priority = 3
			q.visibility_range_end = 90.0
			q.visibility_range_begin = 3.5
			s.add_child(q)
			add_child(s)
			wait_marks[c] = s
		var m: Node3D = wait_marks[c]
		# Yellow: now and then. Red: most of the time.
		m.get_child(0).modulate = Color("ff5a4d") if e.wait > 0.6 else Color("ffc23d")
		m.get_child(1).texture = pictures.get("item_%d" % e.item)
		m.get_child(1).visible = e.item >= 0
		m.get_child(2).visible = e.item < 0


func _sprite(t: Texture2D, px: float, order: int) -> Sprite3D:
	var s := Sprite3D.new()
	s.texture = t
	s.pixel_size = px
	s.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	s.no_depth_test = true
	s.render_priority = order
	s.visibility_range_end = 90.0
	s.visibility_range_begin = 3.5   # not in your face when you fly past
	return s


func _bubble() -> Texture2D:
	## A dark disc with a white rim that takes the colour, and a tip pointing down at the machine.
	if bubble == null:
		var img := Image.create(128, 128, false, Image.FORMAT_RGBA8)
		for y in 128:
			for x in 128:
				var d := Vector2(x - 63.5, y - 54.5).length()
				var tip := maxf(absf(x - 63.5) - (124 - y) * 0.6, 88.0 - y)
				var edge := minf(d - 52.0, tip)
				var col := Color.WHITE.lerp(Color(.12, .14, .2), clampf(45.5 - d, 0, 1))
				col.a = clampf(0.5 - edge, 0, 1)
				img.set_pixel(x, y, col)
		bubble = ImageTexture.create_from_image(img)
	return bubble


func _float_text(p: Vector3, text: String) -> void:
	var l := Label3D.new()
	l.text = text
	l.font_size = 96
	l.pixel_size = 0.006
	l.outline_size = 28
	l.modulate = Color("7dff8a")
	l.outline_modulate = Color("0d3b1c")
	l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	l.position = p + Vector3(randf_range(-.3, .3), 0, 0)
	popups.add_child(l)
	var tw := l.create_tween().set_parallel()
	tw.tween_property(l, "position:y", p.y + 1.8, 1.5).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_QUAD)
	tw.tween_property(l, "modulate:a", 0.0, 0.5).set_delay(1.0)
	tw.tween_property(l, "outline_modulate:a", 0.0, 0.5).set_delay(1.0)
	tw.chain().tween_callback(l.queue_free)


# ---------------------------------------------------------------- items on belts

func _draw_items() -> void:
	var lists := {}
	for c in sim.grid:
		var b: Sim.B = sim.grid[c]
		if b.kind != Data.BELT or b.items.is_empty():
			continue
		var mid := Vector3(c.x * CELL, c.y * STOREY + BELT_TOP, c.z * CELL)
		var out := Vector3(Sim.DV[b.dir])
		for it: Sim.BeltItem in b.items:
			var k := it.p * 0.001 - 0.5
			var pos: Vector3
			if k >= 0.0:
				pos = mid + out * (k * CELL)
			elif it.f < 4:
				pos = mid + Vector3(Sim.DV[it.f]) * (k * CELL)
			elif it.f == 4:
				pos = mid + Vector3(0, k * 3.0, 0)
			else:
				pos = mid - Vector3(0, k * 5.0, 0)
			it.a = pos if it.fresh or it.b.distance_squared_to(pos) > 25.0 else it.b
			it.b = pos
			it.fresh = false
			if not lists.has(it.t):
				lists[it.t] = []
			lists[it.t].append(it)
	for t in item_mm:
		if not lists.has(t):
			item_mm[t].multimesh.visible_instance_count = 0
	for t in lists:
		var list: Array = lists[t]
		var mm := _mm(t, list.size())
		var buf := PackedFloat32Array()
		buf.resize(mm.instance_count * 16)
		var o := 0
		for it: Sim.BeltItem in list:
			var s := 1.0 + (it.n - 1) * 0.12
			buf[o] = s
			buf[o + 3] = it.b.x
			buf[o + 5] = s
			buf[o + 7] = it.b.y
			buf[o + 10] = s
			buf[o + 11] = it.b.z
			buf[o + 12] = (it.a.x - it.b.x) / s
			buf[o + 13] = (it.a.y - it.b.y) / s
			buf[o + 14] = (it.a.z - it.b.z) / s
			o += 16
		mm.buffer = buf
		mm.visible_instance_count = list.size()


func _mm(t: int, n: int) -> MultiMesh:
	if not item_mm.has(t):
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_custom_data = true
		mm.mesh = Models.item(t)
		var i := MultiMeshInstance3D.new()
		i.multimesh = mm
		i.material_override = mat_item
		i.custom_aabb = AABB(Vector3(-110, -5, -110), Vector3(220, 60, 220))
		add_child(i)
		item_mm[t] = i
	var m: MultiMesh = item_mm[t].multimesh
	if m.instance_count < n:
		m.instance_count = nearest_po2(maxi(n, 32))
	return m


# ---------------------------------------------------------------- aiming

func pick(from: Vector3, dir: Vector3, reach: float, level: int) -> Dictionary:
	## What is the player pointing at? Returns {hit, target, floor} cells.
	if level > 0:
		var y := level * STOREY
		if absf(dir.y) > 0.001:
			var t := (y - from.y) / dir.y
			if t > 0.0 and t < reach:
				var c := to_cell(from + dir * t)
				c.y = level
				return {target = c, hit = c, floor = sim.floors.has(c), on = sim.grid.has(c)}
		return {}
	var prev := to_cell(from)
	var t := 0.2
	while t < reach:
		var p := from + dir * t
		t += 0.05 + t * 0.002
		var c := to_cell(p)
		if p.y <= 0.0:
			c = to_cell(Vector3(p.x, 0.01, p.z))
			return {target = c, hit = c, floor = false, on = sim.grid.has(c)}
		var b: Sim.B = sim.grid.get(c)
		if b != null and p.y - c.y * STOREY < Data.buildings[b.id].h:
			var target := c
			if prev != c:
				target = prev
			elif Data.buildings[b.id].h > 1.5:
				target = c + Vector3i(0, 1, 0)
			return {target = target, hit = c, floor = false, on = true}
		if c.y > 0 and p.y - c.y * STOREY < 0.12 and sim.floors.has(c):
			return {target = c if dir.y < 0 else c - Vector3i(0, 1, 0), hit = c, floor = true, on = false}
		prev = c
	return {}
