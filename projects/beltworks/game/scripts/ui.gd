class_name UI extends CanvasLayer
## All menus and the heads-up display, built in code.

const INK := Color("1b2130")
const PANEL := Color("232b3dee")
const CARD := Color("313b52")
const ACCENT := Color("3fd6e8")
const GOOD := Color("7dff8a")
const BAD := Color("ff7a7a")
const SOFT := Color("a9b6cc")
const GOLD := Color("ffc94a")

var game: Node
var screen := ""
var root := Control.new()
var hud := Control.new()
var page: Control                # the menu that is open, if any
var icons := {}                  # key -> Texture2D
var money_l: Label
var stats_l: Label
var goal_l: Label
var short_p: PanelContainer       # what the factory is short of
var short_v: VBoxContainer
var short_t := 0
var short_now := ""
var jam_l: Label
var info: PanelContainer
var info_l: RichTextLabel
var tool_p: PanelContainer        # what the keys do in select mode
var tool_v: VBoxContainer
var tool_now := ""
var keys_l: Label
var hot: HBoxContainer
var toast_box: VBoxContainer
var chat_box: VBoxContainer
var chat_in: LineEdit
var cross: Control
var shop_tab := "Generators"
var shop_pick := ""              # what is selected in the shop
var inv_pick := ""               # what is selected in the inventory
var live: Callable               # refreshes the open page a few times a second
var live_t := 0.0
var hud_t := 0.0


func _ready() -> void:
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.theme = _theme()
	add_child(root)
	_make_hud()
	_make_icons()


# ---------------------------------------------------------------- look

func _sb(c: Color, r := 10, pad := 12, border := Color.TRANSPARENT, bw := 0) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = c
	s.set_corner_radius_all(r)
	s.set_content_margin_all(pad)
	s.border_color = border
	s.set_border_width_all(bw)
	return s


func _theme() -> Theme:
	var t := Theme.new()
	t.default_font_size = 18
	t.set_stylebox("panel", "PanelContainer", _sb(PANEL, 14, 18, Color("46546f"), 2))
	t.set_stylebox("normal", "Button", _sb(CARD, 9, 11))
	t.set_stylebox("hover", "Button", _sb(CARD.lightened(.12), 9, 11, ACCENT, 2))
	t.set_stylebox("pressed", "Button", _sb(ACCENT.darkened(.45), 9, 11, ACCENT, 2))
	t.set_stylebox("focus", "Button", StyleBoxEmpty.new())
	t.set_stylebox("disabled", "Button", _sb(CARD.darkened(.35), 9, 11))
	t.set_color("font_disabled_color", "Button", Color("76829a"))
	t.set_stylebox("normal", "LineEdit", _sb(INK, 8, 10, Color("46546f"), 1))
	t.set_stylebox("focus", "LineEdit", _sb(INK, 8, 10, ACCENT, 2))
	t.set_constant("separation", "VBoxContainer", 10)
	t.set_constant("separation", "HBoxContainer", 10)
	t.set_stylebox("panel", "TooltipPanel", _sb(INK, 8, 10, ACCENT, 1))
	return t


func label(text: String, size := 18, c := Color.WHITE) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", c)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


func button(text: String, f: Callable, w := 0.0) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size.x = w
	b.focus_mode = Control.FOCUS_NONE
	b.pressed.connect(func() -> void:
		game.sfx.play("click")
		f.call())
	return b


func _icon(key: String, size: float) -> TextureRect:
	var t := TextureRect.new()
	t.texture = icons.get(key)
	t.custom_minimum_size = Vector2(size, size)
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if Data.buildings.has(key) and Data.buildings[key].kind == Data.GEN:
		# Generators all share a shape, so show what comes out of them.
		var badge := _icon("item_%d" % Data.buildings[key].item, size * 0.62)
		badge.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT)
		badge.grow_horizontal = Control.GROW_DIRECTION_BEGIN
		badge.grow_vertical = Control.GROW_DIRECTION_BEGIN
		t.add_child(badge)
	return t


func _make_icons() -> void:
	## Photograph every model once, all in a single picture, and cut it up.
	var keys: Array = []
	for id in Data.buildings:
		keys.append(id)
	for i in Data.item_ids.size():
		keys.append("item_%d" % i)
	var cols := 12
	var rows := ceili(keys.size() / float(cols))
	var px := 128
	var img := Image.create(cols * px, rows * px, false, Image.FORMAT_RGBA8)
	var tex := ImageTexture.create_from_image(img)
	for k in keys.size():
		var at := AtlasTexture.new()
		at.atlas = tex
		at.region = Rect2((k % cols) * px, (k / cols) * px, px, px)
		icons[keys[k]] = at
	if DisplayServer.get_name() == "headless":
		return
	var vp := SubViewport.new()
	vp.size = Vector2i(cols * px, rows * px)
	vp.transparent_bg = true
	vp.own_world_3d = true
	vp.msaa_3d = Viewport.MSAA_4X
	vp.render_target_update_mode = SubViewport.UPDATE_ONCE
	add_child(vp)
	var we := WorldEnvironment.new()
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0, 0, 0, 0)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("c8d8ff")
	env.ambient_light_energy = 1.1
	we.environment = env
	vp.add_child(we)
	var cam := Camera3D.new()
	cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	cam.size = rows
	cam.position = Vector3(0, 0, 50)
	cam.far = 100
	vp.add_child(cam)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-40, -35, 0)
	sun.light_energy = 2.0
	vp.add_child(sun)
	var mat := ShaderMaterial.new()
	mat.shader = load("res://shaders/toon.gdshader")
	mat.set_shader_parameter("glow_power", 0.6)
	var tilt := Basis(Vector3.RIGHT, deg_to_rad(28)) * Basis(Vector3.UP, deg_to_rad(215))
	for k in keys.size():
		var key: String = keys[k]
		var mesh: Mesh = Models.item(int(key.substr(5))) if key.begins_with("item_") else Models.building(key, 1)
		var bb := mesh.get_aabb()
		var mi := MeshInstance3D.new()
		mi.mesh = mesh
		mi.material_override = mat
		# Fit the turned model inside its own square, so nothing spills into the next icon.
		var turned: AABB = Transform3D(tilt, Vector3.ZERO) * bb
		var s := 0.88 / maxf(maxf(turned.size.x, turned.size.y), 0.01)
		mi.basis = tilt.scaled(Vector3.ONE * s)
		mi.position = Vector3(k % cols - cols / 2.0 + 0.5, rows / 2.0 - k / cols - 0.5, 0) - mi.basis * bb.get_center()
		vp.add_child(mi)
		mi.set_instance_shader_parameter("active", 0.0)
	await RenderingServer.frame_post_draw
	await RenderingServer.frame_post_draw
	tex.update(_rgba(vp.get_texture().get_image()))
	vp.queue_free()


func _rgba(i: Image) -> Image:
	i.convert(Image.FORMAT_RGBA8)
	return i


# ---------------------------------------------------------------- heads-up display

func _make_hud() -> void:
	hud.set_anchors_preset(Control.PRESET_FULL_RECT)
	hud.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(hud)

	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", _sb(Color("1b2130c8"), 12, 14))
	p.position = Vector2(18, 18)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud.add_child(p)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 2)
	p.add_child(v)
	money_l = label("$0", 34, GOOD)
	v.add_child(money_l)
	stats_l = label("", 16, SOFT)
	v.add_child(stats_l)
	goal_l = label("", 16, GOLD)
	v.add_child(goal_l)
	jam_l = label("", 17, BAD)
	jam_l.visible = false
	v.add_child(jam_l)
	short_p = PanelContainer.new()
	short_p.add_theme_stylebox_override("panel", _sb(Color("1b2130c8"), 12, 12))
	short_p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	short_p.visible = false
	hud.add_child(short_p)
	short_v = VBoxContainer.new()
	short_v.add_theme_constant_override("separation", 3)
	short_p.add_child(short_v)
	p.resized.connect(func() -> void: short_p.position = Vector2(18, p.position.y + p.size.y + 10))

	cross = Control.new()
	cross.set_anchors_preset(Control.PRESET_CENTER)
	cross.mouse_filter = Control.MOUSE_FILTER_IGNORE
	cross.draw.connect(func() -> void:
		cross.draw_circle(Vector2.ZERO, 4.0, Color(0, 0, 0, .55))
		cross.draw_circle(Vector2.ZERO, 2.5, Color.WHITE))
	hud.add_child(cross)

	info = PanelContainer.new()
	info.add_theme_stylebox_override("panel", _sb(Color("1b2130d8"), 10, 12, Color("46546f"), 1))
	info.set_anchors_preset(Control.PRESET_CENTER)
	info.position = Vector2(34, 24)
	info.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud.add_child(info)
	info_l = RichTextLabel.new()
	info_l.bbcode_enabled = true
	info_l.fit_content = true
	info_l.autowrap_mode = TextServer.AUTOWRAP_OFF
	info_l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	info_l.add_theme_font_size_override("normal_font_size", 16)
	info.add_child(info_l)

	hot = HBoxContainer.new()
	hot.add_theme_constant_override("separation", 6)
	hot.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
	hot.grow_horizontal = Control.GROW_DIRECTION_BOTH
	hot.grow_vertical = Control.GROW_DIRECTION_BEGIN
	hot.offset_bottom = -18
	hot.offset_top = -18
	hot.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud.add_child(hot)

	tool_p = PanelContainer.new()
	tool_p.add_theme_stylebox_override("panel", _sb(Color("1b2130f0"), 12, 12, ACCENT, 2))
	tool_p.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
	tool_p.grow_horizontal = Control.GROW_DIRECTION_BOTH
	tool_p.grow_vertical = Control.GROW_DIRECTION_BEGIN
	tool_p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	tool_p.visible = false
	hud.add_child(tool_p)
	tool_v = VBoxContainer.new()
	tool_v.add_theme_constant_override("separation", 8)
	tool_v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	tool_p.add_child(tool_v)
	keys_l = label("G: select, copy, move, delete\nH: all controls", 15, SOFT)
	keys_l.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	keys_l.add_theme_constant_override("outline_size", 6)
	keys_l.add_theme_color_override("font_outline_color", INK)
	keys_l.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT)
	keys_l.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	keys_l.grow_vertical = Control.GROW_DIRECTION_BEGIN
	keys_l.offset_right = -18
	keys_l.offset_bottom = -18
	hud.add_child(keys_l)

	toast_box = VBoxContainer.new()
	toast_box.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	toast_box.grow_horizontal = Control.GROW_DIRECTION_BOTH
	toast_box.offset_top = 90
	toast_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(toast_box)

	var cv := VBoxContainer.new()
	cv.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT)
	cv.grow_vertical = Control.GROW_DIRECTION_BEGIN
	cv.offset_left = 18
	cv.offset_bottom = -18
	cv.offset_top = -18
	cv.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud.add_child(cv)
	chat_box = VBoxContainer.new()
	chat_box.add_theme_constant_override("separation", 2)
	chat_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	cv.add_child(chat_box)
	chat_in = LineEdit.new()
	chat_in.custom_minimum_size.x = 380
	chat_in.max_length = 200
	chat_in.placeholder_text = "Say something..."
	chat_in.visible = false
	chat_in.text_submitted.connect(func(t: String) -> void:
		chat_in.visible = false
		chat_in.release_focus()
		if t.strip_edges() != "":
			if game.online:
				game.net_chat.rpc(t)
			else:
				chat(game.settings.name, t))
	chat_in.gui_input.connect(func(e: InputEvent) -> void:
		if e is InputEventKey and e.pressed and e.physical_keycode == KEY_ESCAPE:
			chat_in.visible = false
			chat_in.release_focus()
			chat_in.accept_event())
	cv.add_child(chat_in)


func typing() -> bool:
	return chat_in.visible


func start_chat() -> void:
	chat_in.text = ""
	chat_in.visible = true
	chat_in.grab_focus.call_deferred()


func chat(who: String, text: String) -> void:
	var l := label((who + ": " if who != "" else "") + text, 17, Color.WHITE if who != "" else GOLD)
	l.add_theme_constant_override("outline_size", 6)
	l.add_theme_color_override("font_outline_color", INK)
	chat_box.add_child(l)
	if chat_box.get_child_count() > 8:
		chat_box.get_child(0).queue_free()
	var tw := l.create_tween()
	tw.tween_interval(12.0)
	tw.tween_property(l, "modulate:a", 0.0, 1.0)
	tw.tween_callback(l.queue_free)


func toast(text: String, secs := 2.0) -> void:
	for c in toast_box.get_children():
		if c.get_meta("t", "") == text:
			c.queue_free()
	while toast_box.get_child_count() > 3:
		toast_box.get_child(0).free()
	var p := PanelContainer.new()
	p.set_meta("t", text)
	p.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	p.add_theme_stylebox_override("panel", _sb(Color("1b2130e0"), 10, 10))
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	p.add_child(label(text, 20))
	toast_box.add_child(p)
	var tw := p.create_tween()
	tw.tween_interval(secs)
	tw.tween_property(p, "modulate:a", 0.0, 0.4)
	tw.tween_callback(p.queue_free)


func refresh_hotbar() -> void:
	for c in hot.get_children():
		c.queue_free()
	for i in 9:
		var key: String = game.hotbar[i]
		var id := Data.id_of(key)
		var have: int = game.sim.count(key)
		var on: bool = i == game.slot_i
		var p := PanelContainer.new()
		p.custom_minimum_size = Vector2(78, 92)
		p.mouse_filter = Control.MOUSE_FILTER_IGNORE
		p.add_theme_stylebox_override("panel", _sb(Color("1b2130d0") if not on else Color("2d4a63f0"), 10, 5, ACCENT if on else Color("46546f"), 3 if on else 1))
		var v := VBoxContainer.new()
		v.add_theme_constant_override("separation", 0)
		v.add_child(label(str(i + 1) + ("   Mk %d" % Data.mk_of(key) if Data.mk_of(key) > 1 else ""), 13, SOFT))
		var ic := _icon(id, 46)
		if have == 0:
			ic.modulate = Color(.45, .48, .56, .7)
		v.add_child(ic)
		var pr := label("x%d" % have if key != "" else "", 15, GOOD if have > 0 else BAD)
		pr.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		v.add_child(pr)
		p.add_child(v)
		hot.add_child(p)


func _goal() -> String:
	var s: Sim = game.sim
	if s.gens == 0:
		for k in s.inv:
			if Data.buildings[Data.id_of(k)].kind == Data.GEN:
				return "Goal: pick the generator from your hotbar and place it"
		return "Goal: press E and buy a Coal Generator"
	if s.total_earned == 0:
		for k in s.inv:
			if Data.buildings[Data.id_of(k)].kind == Data.BELT:
				return "Goal: lay conveyors from it into the Seller"
		return "Goal: put the generator right next to the Seller"
	for id in Data.tabs["Generators"]:
		if not s.owned.has(id):
			if id == "gen_voltite" and not s.owned.has("crusher"):
				return "Goal: a Crusher ($1,000) doubles what copper and iron are worth"
			return "Goal: buy a %s for %s" % [Data.buildings[id].name, Data.money(Data.buildings[id].price)]
	return "Goal: build a Pocket Universe"


func update_hud() -> void:
	var s: Sim = game.sim
	money_l.text = Data.money(s.money)
	var t := "%s / min\n%s   %s\n%d x %d border" % [Data.money(s.per_minute()), _count(s.gens, "generator"), _count(s.machines, "machine"), Data.BORDER[s.border][0], Data.BORDER[s.border][0]]
	if game.online:
		t += "\nOnline: " + ", ".join(game.peers.values())
	stats_l.text = t
	var j: int = game.view.jams.size()
	jam_l.visible = j > 0
	jam_l.text = "%d blocked: look for the red !" % j
	goal_l.text = _goal()
	_update_short()
	var a: Dictionary = game.aim
	var b: Sim.B = s.grid.get(a.hit) if not a.is_empty() else null
	info.visible = false
	_update_tool()
	if game.tool.mode != game.tool.OFF and screen == "":
		info.visible = true
		info_l.text = game.tool.hint()
		info.reset_size()
		return
	if game.held != "" and not a.is_empty():
		var err: String = game.why_not(game.held, game._target(), game._dir())
		if err != "" and err != "Already placed" and err != "Something is already here":
			info.visible = true
			info_l.text = "[color=#ff9a9a]%s[/color]" % err
			return
		if err == "" and Data.buildings[Data.id_of(game.held)].kind in Sim.FACING:
			info.visible = true
			info_l.text = _facing_text()
			info.reset_size()
			return
	if b != null and b.kind != Data.BLOCK and (b.kind != Data.BELT or game.view.jams.has(b.cell)):
		info.visible = true
		info_l.text = _describe(b)
	info.reset_size()


func _update_tool() -> void:
	## The bar above the hotbar that says what you can do in select mode.
	tool_p.visible = game.tool.mode != game.tool.OFF and screen == ""
	keys_l.visible = not tool_p.visible
	if not tool_p.visible:
		return
	tool_p.offset_bottom = -hot.size.y - 34
	var what: Array = game.tool.bar()
	if str(what) == tool_now:
		return
	tool_now = str(what)
	for c in tool_v.get_children():
		tool_v.remove_child(c)
		c.queue_free()
	var head := label(what[0], 20, GOLD)
	head.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	tool_v.add_child(head)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 20)
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	tool_v.add_child(row)
	for e in what[1]:
		var h := HBoxContainer.new()
		h.add_theme_constant_override("separation", 7)
		h.modulate.a = 1.0 if e[2] else 0.35
		var cap := PanelContainer.new()
		cap.add_theme_stylebox_override("panel", _sb(Color("33405c"), 6, 7, ACCENT, 1))
		cap.add_child(label(e[0], 17))
		h.add_child(cap)
		h.add_child(label(e[1], 17))
		row.add_child(h)
	tool_p.reset_size()


func _update_short() -> void:
	## The three things the factory is most short of, with where the trouble starts first.
	short_p.visible = game.settings.waits and short_now != ""
	if Time.get_ticks_msec() < short_t:
		return
	short_t = Time.get_ticks_msec() + 500
	var list: Array = game.view.watch.shortages() if game.settings.waits else []
	var now := "" if list.is_empty() else str(list.map(func(e: Array) -> Array: return e.slice(0, 4)))
	if now == short_now:
		return
	short_now = now
	short_p.visible = now != ""
	for c in short_v.get_children():
		short_v.remove_child(c)
		c.queue_free()
	if list.is_empty():
		return
	short_v.add_child(label("Falling behind   (L: hide)", 15, SOFT))
	for e in list.slice(0, 3):
		var row := HBoxContainer.new()
		row.mouse_filter = Control.MOUSE_FILTER_IGNORE
		row.add_child(_icon("item_%d" % e[0], 38))
		var v := VBoxContainer.new()
		v.add_theme_constant_override("separation", -3)
		v.add_child(label("%s: %s waiting" % [Data.item_name(e[0]), _count(e[1], "machine")], 16, Color("ffc23d") if e[2] else Color.WHITE))
		v.add_child(label(e[3], 13, SOFT))
		row.add_child(v)
		short_v.add_child(row)
	if list.size() > 3:
		short_v.add_child(label("and %d more" % (list.size() - 3), 13, SOFT))
	short_p.reset_size()


func _waiting_text(b: Sim.B) -> String:
	if b.kind == Data.GEN:
		return "Starting up"
	var need := game.sim.missing(b) as Array
	if not need.is_empty():
		return "Waiting for " + " and ".join(need.map(func(t: int) -> String: return Data.item_name(t)))
	if b.buf.is_empty():
		return "Waiting for items. Nothing has arrived yet"
	return "Waiting for something to go with what it holds.\nOpen it to choose what it should make"


func _busy_text(b: Sim.B) -> String:
	## How much of the time it really works, and what to do about the rest.
	var e = game.view.watch.at.get(b.cell)
	if e == null or e.id != b.id or e.n < game.view.watch.SETTLE:
		return ""
	var o := "\n[color=%s]Working %d%% of the time[/color]" % ["#7dff8a" if e.work > .75 else "#ffc23d" if e.work > .4 else "#ff7a7a", roundi(e.work * 100)]
	if e.wait > game.view.watch.SHORT and e.item >= 0:
		o += "\n[color=#ffc23d]Short of %s[/color]\n[color=#a9b6cc]%s[/color]" % [Data.item_name(e.item), game.view.watch.reason(e.item)[1]]
	elif e.block > game.view.watch.SHORT:
		o += "\n[color=#a9b6cc]It makes more than what comes after it can take[/color]"
	return o


func _facing_text() -> String:
	## Says in words where the thing in your hand will send its items.
	var s: Sim = game.sim
	var id := Data.id_of(game.held)
	var c: Vector3i = game._target()
	var d: int = game._dir()
	var nb: Sim.B = s.grid.get(c + Sim.DV[d])
	var o := "[color=#ffd21f]Faces an empty square[/color]"
	if nb != null:
		var nm: String = Data.buildings[nb.id].name
		o = "[color=#7dff8a]Goes into the %s[/color]" % nm if s.fits(s._outputs(id), c, d) else "[color=#ff9a6a]Faces the %s, but it can't take this[/color]" % nm
	return o + "\n[color=#a9b6cc]R: turn it%s[/color]" % ("   (you set this direction)" if game.manual >= 0 else "")


func _count(n: int, what: String) -> String:
	return "%d %s%s" % [n, what, "" if n == 1 else "s"]


func _describe(b: Sim.B) -> String:
	var d = Data.buildings[b.id]
	var o := "[color=#ffc94a][b]%s%s[/b][/color]" % [d.name, " Mk %d" % b.mk if d.up else ""]
	if b.plan:
		return o + "\n[color=#7fe9f5]Building plan: it stands still. Copy it with G, then C[/color]\n[color=#a9b6cc]Right click: open   X: pick up[/color]"
	if game.view.jams.has(b.cell):
		o += "\n[color=#ff7a7a]Blocked: %s[/color]" % game.view.jams[b.cell]
	if b.kind == Data.SELL:
		var rate: int = game.sim.seller_per_minute(b)
		o += "\n[color=#7dff8a][b]%s[/b][/color]" % ("Measuring income..." if rate < 0 else "Makes %s / min" % Data.money(rate))
		o += "\n[color=#7dff8a]Earned %s so far[/color]" % Data.money(b.worth)
	elif b.kind == Data.MACH or b.kind == Data.GEN:
		match b.status:
			Sim.ST_WORK:
				var t: int = d.item if b.kind == Data.GEN else (Data.recipes[b.id][b.cur].out if b.cur >= 0 else b.out_t)
				if t >= 0:
					o += "\n[color=#7fe9f5]Making %s[/color]" % Data.item_name(t)
			Sim.ST_WAIT: o += "\n[color=#a9b6cc]%s[/color]" % _waiting_text(b)
			Sim.ST_BLOCK: o += "\n[color=#ff9a6a]Waiting for space in front of it[/color]"
		o += _busy_text(b)
		for t in b.buf:
			o += "\n[color=#a9b6cc]Holding %d %s[/color]" % [b.buf[t], Data.item_name(t)]
	elif b.kind == Data.FILTER:
		o += "\n" + ("Lets %s straight through" % Data.item_name(b.cfg) if b.cfg >= 0 else "[color=#ff9a6a]Right click to choose an item[/color]")
	if d.up and b.mk < Data.MAX_MK:
		var c := Data.upgrade_cost(b.id, b.mk)
		o += "\n[color=%s]Right click: upgrade to Mk %d for %s[/color]" % ["#ffe88a" if c <= game.sim.money else "#76829a", b.mk + 1, Data.money(c)]
	o += "\n[color=#a9b6cc]%s: open%s   X: pick up[/color]" % ["Shift + right click" if Data.buildings[b.id].up and b.mk < Data.MAX_MK else "Right click", "   R: turn" if b.kind in Sim.FACING else ""]
	return o


func _process(delta: float) -> void:
	live_t += delta
	if live_t > 0.25:
		live_t = 0.0
		if page != null and live.is_valid():
			live.call()
	hud_t += delta
	if hud_t > 0.25 and game.playing and screen != "":
		hud_t = 0.0
		update_hud()


# ---------------------------------------------------------------- pages

func open(name_: String) -> void:
	if page != null:
		page.queue_free()
		page = null
	live = Callable()
	screen = name_
	hud.visible = game.playing
	cross.visible = name_ == ""
	hot.visible = name_ != "inv"
	info.visible = false
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED if name_ == "" else Input.MOUSE_MODE_VISIBLE
	match name_:
		"main": _page_main()
		"shop": _page_shop()
		"inv": _page_inv()
		"pause": _page_pause()
		"help": _page_help()
		"settings": _page_settings()
		"join": _page_join()


func _frame(title: String, w: float, h := 0.0, close := true) -> VBoxContainer:
	page = Control.new()
	page.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.add_child(page)
	var shade := ColorRect.new()
	shade.color = Color(0.04, 0.06, 0.1, 0.45)
	shade.set_anchors_preset(Control.PRESET_FULL_RECT)
	page.add_child(shade)
	var cc := CenterContainer.new()
	cc.set_anchors_preset(Control.PRESET_FULL_RECT)
	page.add_child(cc)
	var p := PanelContainer.new()
	p.custom_minimum_size = Vector2(w, h)
	cc.add_child(p)
	var v := VBoxContainer.new()
	p.add_child(v)
	var top := HBoxContainer.new()
	v.add_child(top)
	var l := label(title, 28)
	l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(l)
	if close:
		top.add_child(button("Close", func() -> void: open("" if game.playing else "main")))
	return v


func message(text: String, ok := true) -> void:
	open("message")
	var v := _frame("", 520, 0, false)
	var l := label(text, 20)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.custom_minimum_size.x = 480
	v.add_child(l)
	v.add_child(button("OK" if ok else "Cancel", func() -> void:
		if not ok:
			game._close_net()
		open("main")))


func _page_main() -> void:
	page = Control.new()
	page.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.add_child(page)
	var v := VBoxContainer.new()
	v.position = Vector2(90, 110)
	v.custom_minimum_size.x = 420
	page.add_child(v)
	var t := label("BELTWORKS", 84)
	t.add_theme_constant_override("outline_size", 22)
	t.add_theme_color_override("font_outline_color", INK)
	v.add_child(t)
	var st := label("Mine it. Make it. Sell it.", 24, Color("fff1c9"))
	st.add_theme_constant_override("outline_size", 10)
	st.add_theme_color_override("font_outline_color", INK)
	v.add_child(st)
	v.add_child(HSeparator.new())
	for i in [1, 2, 3]:
		var s = game.load_save(i)
		var row := HBoxContainer.new()
		var b := button("Factory %d:  %s" % [i, Data.money(s.money) if s != null else "Start new"], game.start_slot.bind(i))
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.custom_minimum_size.y = 54
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		row.add_child(b)
		if s != null:
			row.add_child(button("Delete", func() -> void: _confirm_delete(i)))
		v.add_child(row)
	v.add_child(button("Join a friend", func() -> void: open("join")))
	v.add_child(button("Settings", func() -> void: open("settings")))
	v.add_child(button("Quit", func() -> void: get_tree().quit()))


func _confirm_delete(i: int) -> void:
	open("confirm")
	var v := _frame("Delete factory %d?" % i, 460, 0, false)
	v.add_child(label("This can't be undone.", 18, SOFT))
	var h := HBoxContainer.new()
	v.add_child(h)
	h.add_child(button("Delete it", func() -> void:
		game.delete_save(i)
		open("main"), 200))
	h.add_child(button("Keep it", func() -> void: open("main"), 200))


func _page_join() -> void:
	var v := _frame("Join a friend", 540)
	v.add_child(label("Your friend opens their factory, presses Esc and picks\n\"Let friends join\". Then type the address they give you.", 17, SOFT))
	var e := LineEdit.new()
	e.placeholder_text = "Address, like 192.168.1.20"
	e.text = game.settings.last_ip
	v.add_child(e)
	var go := func(_t := "") -> void:
		if e.text.strip_edges() != "":
			game.join(e.text.strip_edges())
	e.text_submitted.connect(go)
	v.add_child(button("Join", func() -> void: go.call()))


func _page_settings() -> void:
	var v := _frame("Settings", 520)
	v.add_child(label("Your name", 16, SOFT))
	var e := LineEdit.new()
	e.text = game.settings.name
	e.max_length = 20
	e.text_changed.connect(func(t: String) -> void:
		game.settings.name = t if t.strip_edges() != "" else "Player"
		game.apply_settings())
	v.add_child(e)
	for d in [["Mouse speed", "sens", 0.2, 3.0], ["Sound volume", "volume", 0.0, 1.0]]:
		v.add_child(label(d[0], 16, SOFT))
		var s := HSlider.new()
		s.min_value = d[2]
		s.max_value = d[3]
		s.step = 0.05
		s.value = game.settings[d[1]]
		s.custom_minimum_size.y = 26
		s.value_changed.connect(func(x: float) -> void:
			game.settings[d[1]] = x
			game.apply_settings())
		v.add_child(s)
	v.add_child(button("Fullscreen on / off", func() -> void:
		var full := DisplayServer.window_get_mode() == DisplayServer.WINDOW_MODE_FULLSCREEN
		DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_WINDOWED if full else DisplayServer.WINDOW_MODE_FULLSCREEN)))


func _page_pause() -> void:
	var v := _frame("Menu", 520, 0, false)
	v.add_child(button("Keep playing", func() -> void: open("")))
	if game.is_host:
		if not game.online:
			v.add_child(button("Let friends join", func() -> void:
				var err: String = game.host()
				if err != "":
					toast(err, 5.0)
				open("pause")))
		else:
			var ips: Array = []
			for ip in IP.get_local_addresses():
				if ip.count(".") == 3 and not ip.begins_with("127.") and not ip.begins_with("169.254"):
					ips.append(ip)
			var l := label("Friends can join now.\nSame Wi-Fi: they type  %s\nOver the internet: forward UDP port %d on your router\nand give them your public address." % ["  or  ".join(ips), game.PORT], 16, GOOD)
			v.add_child(l)
	v.add_child(button("How to play", func() -> void: open("help")))
	v.add_child(button("Settings", func() -> void: open("settings")))
	v.add_child(button("Save and go to main menu" if game.is_host else "Leave", game.leave))


func _page_help() -> void:
	var v := _frame("How to play", 820)
	v.add_child(label("Generators make items. The Seller turns them into money. Machines make items worth more.\nPut things right next to each other, or join them with conveyors. They turn to face each other\nby themselves. The big arrow shows the front, where items come out: green means connected.", 17))
	var g := GridContainer.new()
	g.columns = 4
	g.add_theme_constant_override("h_separation", 22)
	g.add_theme_constant_override("v_separation", 6)
	v.add_child(g)
	for r in [["W A S D", "Move"], ["Shift", "Go faster"], ["F or double Space", "Fly on / off"], ["Space / Ctrl", "Fly up / down"],
		["E", "Shop"], ["Tab", "Inventory: sell, fill hotbar"], ["1 to 9, wheel", "Pick from hotbar"], ["Left click", "Place, or hold to draw a line"],
		["Right click", "Upgrade right away (or U)"], ["X", "Pick up into inventory"], ["Shift + right click", "Open a machine's window"], ["R", "Turn it (then it stays that way)"], ["Shift + R", "Turn what you look at"], ["Q", "Take what you look at in hand"],
		["G", "Select mode: click or drag"], ["then C, M or X", "Copy, move or delete them"], ["V", "Paste your last copy again"],
		["C / Z", "Build a storey higher / lower"], ["T", "Chat"], ["Esc", "Empty hand, then menu"], ["H", "This help"], ["L", "Show / hide what is waited for"]]:
		g.add_child(label(r[0], 17, ACCENT))
		g.add_child(label(r[1], 17))


# ---------------------------------------------------------------- shop

## group -> [picture, what it is for, colour]
const SHOP_LOOK := {
	"Generators": ["gen_coal", "Make raw items", Color("ffc94a")],
	"Belts": ["belt1", "Carry items", Color("3fd6e8")],
	"Machines": ["smelter", "Make better items", Color("ff9a5c")],
	"Sellers and tools": ["seller", "Sell, sort and boost", Color("6fdc7a")],
	"Blocks": ["wall", "Floors and walls", Color("b58cff")],
}


func _shop_group(t: String) -> Button:
	## The big button at the top that opens one group.
	var col: Color = SHOP_LOOK[t][2]
	var b := button("", func() -> void:
		shop_tab = t
		open("shop"))
	b.custom_minimum_size.y = 72
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.add_theme_stylebox_override("hover", _sb(CARD.lightened(.12), 9, 11, col, 2))
	if t == shop_tab:
		for look in ["normal", "hover", "pressed"]:
			b.add_theme_stylebox_override(look, _sb(col.darkened(.62), 9, 11, col, 3))
	var row := HBoxContainer.new()
	row.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 8)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(row)
	row.add_child(_icon(SHOP_LOOK[t][0], 44))
	var words := VBoxContainer.new()
	words.alignment = BoxContainer.ALIGNMENT_CENTER
	words.add_theme_constant_override("separation", 0)
	words.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_child(words)
	words.add_child(label(t, 18, col if t == shop_tab else Color.WHITE))
	words.add_child(label(SHOP_LOOK[t][1], 14, SOFT))
	return b


func _page_shop() -> void:
	if not shop_pick in Data.tabs[shop_tab]:
		shop_pick = ""
	var col: Color = SHOP_LOOK[shop_tab][2]
	var v := _frame("Shop", 1160, 720)
	var cash := label("", 28, GOOD)
	v.get_child(0).add_child(cash)
	v.get_child(0).move_child(cash, 1)
	var tabs := HBoxContainer.new()
	v.add_child(tabs)
	for t in Data.tabs:
		tabs.add_child(_shop_group(t))
	var body := HBoxContainer.new()
	body.size_flags_vertical = Control.SIZE_EXPAND_FILL
	v.add_child(body)
	var grid := GridContainer.new()
	grid.columns = 6
	grid.custom_minimum_size.x = 740
	grid.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	body.add_child(grid)
	var side := PanelContainer.new()
	side.add_theme_stylebox_override("panel", _sb(INK, 10, 16))
	side.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	body.add_child(side)
	var sv := VBoxContainer.new()
	side.add_child(sv)
	var pic := CenterContainer.new()
	pic.mouse_filter = Control.MOUSE_FILTER_IGNORE
	sv.add_child(pic)
	var txt := RichTextLabel.new()
	txt.bbcode_enabled = true
	txt.size_flags_vertical = Control.SIZE_EXPAND_FILL
	txt.text = "[color=#a9b6cc]Click something to select it. Then press Buy, or click it again to buy 1.\n\nWhat you buy goes into your inventory (Tab) and into the first free hotbar slot. You can sell things back from the inventory for what they cost.[/color]"
	sv.add_child(txt)
	var tell := func(id: String) -> void:
		txt.text = _shop_text(id)
		for old in pic.get_children():
			pic.remove_child(old)
			old.queue_free()
		pic.add_child(_icon(id, 100))
	var buys: Array = []
	var buy_row := HBoxContainer.new()
	sv.add_child(buy_row)
	for k in [1, 10, 100]:
		var bb := button("", func() -> void: game.request(["buy", shop_pick, k]))
		bb.custom_minimum_size = Vector2(0, 66)
		bb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		bb.add_theme_font_size_override("font_size", 16)
		buy_row.add_child(bb)
		buys.append([k, bb])
	var cards: Array = []
	for id in Data.tabs[shop_tab]:
		var d = Data.buildings[id]
		var c := button("", func() -> void:
			if shop_pick != id:
				shop_pick = id
				live.call()
				return
			if d.get("req", "") != "" and not game.sim.owned.has(d.req):
				toast("Own a %s first" % Data.buildings[d.req].name)
				return
			game.request(["buy", id, 100 if Input.is_key_pressed(KEY_CTRL) else 10 if Input.is_key_pressed(KEY_SHIFT) else 1]))
		c.custom_minimum_size = Vector2(115, 142)
		var cv := VBoxContainer.new()
		cv.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 5)
		cv.add_theme_constant_override("separation", 1)
		cv.mouse_filter = Control.MOUSE_FILTER_IGNORE
		c.add_child(cv)
		var ic := _icon(id, 76)
		cv.add_child(ic)
		var n := label(d.name.replace(" Generator", "").replace(" Conveyor", ""), 14)
		n.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		n.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		n.size_flags_vertical = Control.SIZE_EXPAND_FILL
		cv.add_child(n)
		var pr := label(Data.money(d.price), 15, GOOD)
		pr.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		cv.add_child(pr)
		c.mouse_entered.connect(func() -> void:
			if shop_pick == "":
				tell.call(id))
		grid.add_child(c)
		var have := label("", 14, ACCENT)
		have.position = Vector2(8, 4)
		c.add_child(have)
		cards.append([id, pr, ic, have, c])
	var bord := button("", func() -> void: game.request(["border"]))
	v.add_child(bord)
	var picked := _sb(col.darkened(.62), 9, 11, col, 3)
	var shown := [""]
	live = func() -> void:
		var s: Sim = game.sim
		cash.text = Data.money(s.money)
		# Only touch the text when it changes, so it stays where you scrolled it.
		if shop_pick != "" and shown[0] != _shop_text(shop_pick):
			shown[0] = _shop_text(shop_pick)
			tell.call(shop_pick)
		var under := 0
		for q in buys:
			var bb: Button = q[1]
			bb.visible = shop_pick != ""
			if shop_pick == "":
				continue
			var cost := s.price_of(shop_pick)
			var req: String = Data.buildings[shop_pick].get("req", "")
			# With too little money for 10 or 100, offer as many as you can afford.
			var can: int = 1 if cost == 0 else mini(q[0], s.money / cost)
			var on := can > under and (req == "" or s.owned.has(req))
			bb.disabled = not on
			bb.text = "Take 1\nfor free" if cost == 0 and q[0] == 1 else "Buy %d for\n%s" % [can if on else q[0], Data.money((can if on else q[0]) * (cost if cost > 0 else Data.buildings[shop_pick].price))]
			under = q[0]
		for c in cards:
			for look in ["normal", "hover", "pressed"]:
				if c[0] == shop_pick:
					c[4].add_theme_stylebox_override(look, picked)
				else:
					c[4].remove_theme_stylebox_override(look)
			var d = Data.buildings[c[0]]
			var locked: bool = d.get("req", "") != "" and not s.owned.has(d.req)
			c[1].add_theme_color_override("font_color", Color("76829a") if locked else GOOD if s.price_of(c[0]) <= s.money else BAD)
			c[1].text = "Locked" if locked else ("Free" if s.price_of(c[0]) == 0 else Data.money(d.price))
			c[3].text = "x%d" % s.count(c[0]) if s.count(c[0]) > 0 else ""
			c[2].modulate = Color(.25, .28, .36) if locked else Color.WHITE
		if s.border + 1 < Data.BORDER.size():
			var nb = Data.BORDER[s.border + 1]
			bord.text = "Wider border: %d x %d now, %d x %d for %s" % [Data.BORDER[s.border][0], Data.BORDER[s.border][0], nb[0], nb[0], Data.money(nb[1])]
			bord.disabled = nb[1] > s.money
		else:
			bord.text = "Your border is as big as it gets"
			bord.disabled = true
	live.call()


func _shop_text(id: String) -> String:
	var d = Data.buildings[id]
	var o := "[font_size=24][color=#ffc94a]%s[/color][/font_size]\n%s\n\n" % [d.name, d.desc]
	if d.kind == Data.MACH:
		for r in Data.recipes[id]:
			o += "[color=#7fe9f5]%s[/color]  [color=#7dff8a]%s[/color]\n" % [Data.recipe_text(r), Data.money(Data.item_value[r.out])]
		o += "\n"
	if d.up:
		o += "[color=#a9b6cc]Can be upgraded to Mk %d[/color]\n" % Data.MAX_MK
	elif d.kind == Data.GEN:
		o += "[color=#a9b6cc]Has no levels: place more of them to make more[/color]\n"
	if d.get("req", "") != "" and not game.sim.owned.has(d.req):
		o += "[color=#ff9a9a]Next goal: own a %s first[/color]\n" % Data.buildings[d.req].name
	o += "[color=#7dff8a]Price %s[/color]\n[color=#a9b6cc]Click it again: buy 1\nShift + click: 10   Ctrl + click: 100[/color]" % Data.money(d.price)
	return o


# ---------------------------------------------------------------- inventory

func inv_to_slot(i: int) -> void:
	## Put the selected thing in hotbar slot i.
	if inv_pick != "":
		game.set_slot(i, inv_pick)
		game.sfx.play("click")
		if screen == "inv" and live.is_valid():
			live.call()


func _page_inv() -> void:
	var v := _frame("Inventory", 1120, 690)
	if game.sim.count(inv_pick) == 0:
		inv_pick = ""
	var cash := label("", 24, GOOD)
	v.add_child(cash)
	var body := HBoxContainer.new()
	body.size_flags_vertical = Control.SIZE_EXPAND_FILL
	v.add_child(body)
	var sc := ScrollContainer.new()
	sc.custom_minimum_size = Vector2(716, 380)
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	body.add_child(sc)
	var grid := GridContainer.new()
	grid.columns = 6
	sc.add_child(grid)
	var side := PanelContainer.new()
	side.add_theme_stylebox_override("panel", _sb(INK, 10, 16))
	side.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	body.add_child(side)
	var sv := VBoxContainer.new()
	side.add_child(sv)
	v.add_child(label("Hotbar: drag things here, or pick one and press 1 to 9. Click a slot to empty it.", 16, SOFT))
	var bar := HBoxContainer.new()
	bar.alignment = BoxContainer.ALIGNMENT_CENTER
	v.add_child(bar)
	var shown := [""]
	live = func() -> void:
		var s: Sim = game.sim
		cash.text = Data.money(s.money)
		var now := str(s.inv, game.hotbar, inv_pick)
		if now == shown[0]:
			return
		if s.count(inv_pick) == 0:
			inv_pick = ""
		shown[0] = str(s.inv, game.hotbar, inv_pick)
		for box in [grid, sv, bar]:
			for c in box.get_children():
				box.remove_child(c)
				c.queue_free()
		for id in Data.buildings:
			for mk in range(1, Data.MAX_MK + 1):
				var key := Data.key_of(id, mk)
				if s.count(key) > 0:
					grid.add_child(_inv_card(key, s.count(key)))
		_inv_side(sv)
		for i in 9:
			bar.add_child(_inv_slot(i))
	live.call()


func _inv_card(key: String, n: int) -> Button:
	var c := button("", func() -> void:
		inv_pick = key
		live.call())
	c.custom_minimum_size = Vector2(110, 124)
	if key == inv_pick:
		c.add_theme_stylebox_override("normal", _sb(ACCENT.darkened(.5), 9, 11, ACCENT, 2))
	var cv := VBoxContainer.new()
	cv.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 5)
	cv.add_theme_constant_override("separation", 1)
	cv.mouse_filter = Control.MOUSE_FILTER_IGNORE
	c.add_child(cv)
	cv.add_child(_icon(Data.id_of(key), 66))
	var nm := label(Data.key_name(key), 13)
	nm.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	nm.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	nm.size_flags_vertical = Control.SIZE_EXPAND_FILL
	cv.add_child(nm)
	var have := label("x%d" % n, 16, ACCENT)
	have.position = Vector2(8, 4)
	c.add_child(have)
	c.set_drag_forwarding(func(_at: Vector2) -> Variant: return _inv_drag(c, key), Callable(), Callable())
	return c


func _inv_drag(from: Control, key: String) -> Variant:
	if key == "":
		return null
	var pic := _icon(Data.id_of(key), 64)
	from.set_drag_preview(pic)
	return {key = key}


func _inv_slot(i: int) -> Button:
	var key: String = game.hotbar[i]
	var c := button("", func() -> void:
		if key != "":
			game.set_slot(i, "")
			live.call())
	c.custom_minimum_size = Vector2(84, 88)
	var n := label(str(i + 1) + ("   Mk %d" % Data.mk_of(key) if Data.mk_of(key) > 1 else ""), 13, SOFT)
	n.position = Vector2(8, 3)
	c.add_child(n)
	if key != "":
		var ic := _icon(Data.id_of(key), 52)
		ic.position = Vector2(16, 12)
		ic.size = Vector2(52, 52)
		if game.sim.count(key) == 0:
			ic.modulate = Color(.45, .48, .56, .7)
		c.add_child(ic)
		var have := label("x%d" % game.sim.count(key), 14, GOOD if game.sim.count(key) > 0 else BAD)
		have.position = Vector2(8, 64)
		c.add_child(have)
	c.set_drag_forwarding(func(_at: Vector2) -> Variant: return _inv_drag(c, key),
		func(_at: Vector2, d: Variant) -> bool: return d is Dictionary and d.has("key"),
		func(_at: Vector2, d: Variant) -> void:
			game.set_slot(i, d.key)
			live.call())
	return c


func _inv_side(box: VBoxContainer) -> void:
	var s: Sim = game.sim
	var t := RichTextLabel.new()
	t.bbcode_enabled = true
	t.size_flags_vertical = Control.SIZE_EXPAND_FILL
	box.add_child(t)
	if inv_pick == "":
		t.text = "[color=#a9b6cc]%s[/color]" % ("Click something to sell it or put it in your hotbar." if not s.inv.is_empty() else "Nothing here yet.\n\nBuy things in the shop (E), or look at something you built and press X to pick it up.")
		return
	var key := inv_pick
	var id := Data.id_of(key)
	var n := s.count(key)
	t.text = "[font_size=24][color=#ffc94a]%s[/color][/font_size]\n%s\n\n[color=#7fe9f5]You have %d[/color]" % [Data.key_name(key), Data.buildings[id].desc, n]
	if Data.buildings[id].up:
		t.text += "\n[color=#a9b6cc]%s[/color]" % Data.mk_text(id, Data.mk_of(key))
	if s.inv[key][1] > 0:
		t.text += "\n[color=#a9b6cc]%d of them came free, so the price isn't paid back[/color]" % s.inv[key][1]
	var amounts := [1]
	if n > 10:
		amounts.append(10)
	if n > 1:
		amounts.append(n)
	for k in amounts:
		box.add_child(button("Sell %s for %s" % ["all %d" % k if k == n and n > 1 else str(k), Data.money(s.sell_value(key, k))], func() -> void: game.request(["sell", key, k])))


# ---------------------------------------------------------------- one machine

func open_machine(c: Vector3i) -> void:
	open("machine")
	var b: Sim.B = game.sim.grid[c]
	var d = Data.buildings[b.id]
	var v := _frame(d.name, 640)
	var top := HBoxContainer.new()
	v.add_child(top)
	top.add_child(_icon(b.id, 110))
	var info_t := RichTextLabel.new()
	info_t.bbcode_enabled = true
	info_t.fit_content = true
	info_t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(info_t)
	var choices: Array = []
	if b.kind == Data.MACH and Data.recipes[b.id].size() > 1 or b.kind == Data.FILTER:
		v.add_child(label("What should it make?" if b.kind == Data.MACH else "Which item goes straight ahead?", 17, SOFT))
		var sc := ScrollContainer.new()
		sc.custom_minimum_size.y = 260
		sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
		v.add_child(sc)
		if b.kind == Data.MACH:
			var list := VBoxContainer.new()
			list.add_theme_constant_override("separation", 5)
			list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			sc.add_child(list)
			for i in range(-1, Data.recipes[b.id].size()):
				var text := "Anything it has the parts for" if i < 0 else Data.recipe_text(Data.recipes[b.id][i]) + "    " + Data.money(Data.item_value[Data.recipes[b.id][i].out])
				var bt := button(text, func() -> void: game.request(["cfg", c, i]))
				bt.alignment = HORIZONTAL_ALIGNMENT_LEFT
				if i >= 0:
					bt.icon = icons["item_%d" % Data.recipes[b.id][i].out]
					bt.expand_icon = true
					bt.custom_minimum_size.y = 46
				list.add_child(bt)
				choices.append([i, bt])
		else:
			var g := GridContainer.new()
			g.columns = 9
			sc.add_child(g)
			for i in Data.item_ids.size():
				var bt := button("", func() -> void: game.request(["cfg", c, i]))
				bt.icon = icons["item_%d" % i]
				bt.expand_icon = true
				bt.custom_minimum_size = Vector2(56, 56)
				bt.tooltip_text = Data.item_name(i)
				g.add_child(bt)
				choices.append([i, bt])
	var up := button("", func() -> void: game.request(["up", c]))
	up.visible = d.up
	v.add_child(up)
	if b.kind in Sim.FACING:
		v.add_child(button("Turn it", func() -> void:
			if game.sim.grid.has(c):
				game.request(["turn", c, game.sim.grid[c].dir + 1])))
	v.add_child(button("Pick up (goes into your inventory)", func() -> void:
		game.request(["remove", c])
		open("")))
	var shown := [-99]
	live = func() -> void:
		var now: Sim.B = game.sim.grid.get(c)
		if now == null or now.id != d.id:
			open("")
			return
		var o := _describe(now).split("\n[color=#a9b6cc]Right click: open")[0].split("\n[color=#a9b6cc]Shift + right click: open")[0].split("\n[color=#ffe88a]Right click:")[0].split("\n[color=#76829a]Right click:")[0]
		if d.up:
			o += "\n" + Data.mk_text(d.id, now.mk)
		if now.boost > 0:
			o += "\n[color=#ffb0a8]Boosted %d%%[/color]" % now.boost
		if now.kind == Data.GEN or now.kind == Data.MACH:
			var n := 0
			for t in now.made:
				n += now.made[t]
			o += "\nUp to %.0f / min, made %d worth %s" % [6.0 * game.sim._speed(now) * (100 + Data.MK_BONUS[now.mk - 1]) / now.need, n, Data.money(now.worth)]
		info_t.text = o
		if d.up:
			if now.mk >= Data.MAX_MK:
				up.text = "Top level reached"
				up.disabled = true
			else:
				var cost := Data.upgrade_cost(d.id, now.mk)
				up.text = "Upgrade to Mk %d for %s   (%s)" % [now.mk + 1, Data.money(cost), Data.mk_text(d.id, now.mk + 1)]
				up.disabled = cost > game.sim.money
		if shown[0] != now.cfg:
			shown[0] = now.cfg
			for ch in choices:
				if ch[0] == now.cfg:
					ch[1].add_theme_stylebox_override("normal", _sb(ACCENT.darkened(.5), 9, 8, ACCENT, 2))
				else:
					ch[1].remove_theme_stylebox_override("normal")
	live.call()
