# Mouse, keyboard, camera, menus, saving and the main loop.
extends Node3D

const D = preload("res://scripts/data.gd")
const World = preload("res://scripts/world.gd")
const View = preload("res://scripts/view.gd")
const UI = preload("res://scripts/ui.gd")
const Prefs = preload("res://scripts/prefs.gd")
const STEP := 1.0 / 30.0
const BAD := Color("#8c2f25")
const GOOD := Color("#2c6b3c")
const ERR = {"blocked": "Something is in the way", "locked": "You need more rebirths for that", "empty": "You have none left. Buy more in the shop", "money": "Not enough money"}

static var save_path := "user://save.json"
static var skip_menu := false # after New game, go straight in
var prefs := Prefs.new()
var menu_yaw := 0.6
var can_save := true
var ready_ := false
var w := World.new()
var view := View.new()
var ui := UI.new()
var acc := 0.0
# orbit camera
var target := Vector3.ZERO
var yaw := 0.6
var pitch := 0.6
var dist := 20.0
# walking
var walking := false
var me := Vector3.ZERO
var me_vy := 0.0
var me_yaw := 0.0
var me_pitch := -0.2
var grounded := true
# building
var tool := "none" # none, place, select, paste, move
var held := ""
var src: Array = []
var bp: Array = []
var bp_rot := 0
var moving: Array = []
var clip: Array = []
var rot := 1
var level := 0
var one_level := false
var drag := {}
var ray := {}
var cell = null # the grid spot you are pointing at, or null
var hint := ""
var hint_bad := false
var mouse := Vector2.ZERO # last known pointer spot
var slow := 1.0
var pop_t := 0.0
var save_t := 0.0
var speaker := AudioStreamPlayer.new()
var tones := {}

func _ready() -> void:
	_load()
	add_child(view)
	view.setup(w)
	add_child(ui)
	if prefs.is_new and not w.settings.get("sound", true): prefs.volume = 0.0 # the old sound switch was off
	ui.prefs = prefs
	ui.setup(w, act)
	speaker.max_polyphony = 8
	add_child(speaker)
	speaker.stream = AudioStreamPolyphonic.new()
	speaker.play()
	set_tool("none")
	_camera(0.0)
	view.draw(0.0, 0.0)
	ui.ic = await view.icons()
	ui._hsig = ""
	ui._sig = ""
	ui.refresh()
	_goals()
	ui.loading.queue_free()
	ready_ = true
	menu("" if skip_menu else "main")
	skip_menu = false

# ---- Saving ----
func _load() -> void:
	if not FileAccess.file_exists(save_path): return
	if not w.load_text(FileAccess.get_file_as_string(save_path)):
		DirAccess.copy_absolute(save_path, save_path + ".broken") # keep it, just in case
		w = World.new()

func save() -> void:
	if not can_save: return
	# Write to a second file first, so a crash can never leave half a save
	var f := FileAccess.open(save_path + ".new", FileAccess.WRITE)
	if f == null: return
	f.store_string(w.save_text())
	f.close()
	DirAccess.rename_absolute(save_path + ".new", save_path)

func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_CLOSE_REQUEST:
		if ready_: save()
		prefs.save()
		get_tree().quit()

# ---- Main menu, Esc menu and settings ----
func menu(page: String) -> void:
	var from := ui.page
	if from == "settings" and page != "settings": prefs.save()
	drag = {}
	view.show_box(false)
	if page == "main":
		if walking: _toggle_walk()
		set_tool("none")
		ui.inspect(null)
		if ui.tab != "": ui.show_tab(ui.tab)
		view.show_level(0)
		if from != "": save()
	ui.show_menu(page)
	if page == "" and from != "":
		for e in view.by.get("seller", []): e.pop = 0.0
		_goals() # the tips name your keys
		view.cam.h_offset = 0.0
		selbar()
		if walking: Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	elif page != "": Input.mouse_mode = Input.MOUSE_MODE_VISIBLE

# Behind the main menu the camera drifts around your island
func _menu_camera(dt: float) -> void:
	menu_yaw += dt * 0.04
	var far := w.half() * 2.3 + 16.0
	view.cam.position = Vector3(sin(menu_yaw) * 0.88, 0.48, cos(menu_yaw) * 0.88) * far
	view.cam.look_at(Vector3(0, -1, 0))
	view.cam.h_offset = -far * 0.24

func _rebind(ev: InputEventKey) -> void:
	var c := ev.physical_keycode if ev.physical_keycode else ev.keycode
	var id := ui.waiting
	ui.waiting = ""
	ui.note = ""
	if c != KEY_ESCAPE:
		if c in Prefs.TAKEN: 
			ui.waiting = id
			ui.note = "The game needs that key. Press a different one."
		else:
			var other := prefs.bind(id, c)
			if other != "": ui.note = "%s was using that key, so it now uses %s." % [prefs.title(other), prefs.label(other)]
			prefs.save()
			snd("place")
	ui.show_keys()

# ---- Sound ----
func beep(freq: float, length: float, delay := 0.0, vol := -20.0) -> void:
	if prefs.volume <= 0.0: return
	if delay > 0: await get_tree().create_timer(delay).timeout
	var k := "%d %f" % [freq, length]
	if not tones.has(k):
		var n := int(22050 * length)
		var data := PackedByteArray()
		data.resize(n * 2)
		var ph := 0.0
		for i in n:
			var q := float(i) / n
			ph += freq * pow(0.7, q) / 22050.0
			data.encode_s16(i * 2, int((absf(fmod(ph, 1.0) * 4.0 - 2.0) - 1.0) * 30000 * pow(1.0 - q, 2.0)))
		var s := AudioStreamWAV.new()
		s.format = AudioStreamWAV.FORMAT_16_BITS
		s.mix_rate = 22050
		s.data = data
		tones[k] = s
	var pb := speaker.get_stream_playback() as AudioStreamPlaybackPolyphonic
	if pb: pb.play_stream(tones[k], 0.0, vol + linear_to_db(prefs.volume * 2.0))

func snd(kind: String) -> void:
	match kind:
		"place": beep(320, 0.09)
		"take": beep(190, 0.11)
		"no": beep(120, 0.18)
		"buy":
			beep(660, 0.1)
			beep(990, 0.12, 0.06)
		"up":
			beep(520, 0.14)
			beep(660, 0.14, 0.07)
			beep(880, 0.16, 0.14)

func bad(msg: String) -> void:
	ui.toast(msg, BAD)
	snd("no")

# ---- Tools ----
func set_tool(k: String) -> void:
	tool = k
	drag = {}
	view.show_box(false)
	view.ghosts = []
	if k != "place": ui.slot = -1
	var sel := k in ["select", "paste", "move"]
	if not sel: view.selected.clear()
	if k != "none": ui.inspect(null)
	ui.b_select.theme_type_variation = "ModeOn" if sel else "Mode"
	selbar()
	ui.refresh()

func hold(t: String, s: int) -> void:
	if tool == "place" and held == t and s == ui.slot:
		set_tool("none")
		return
	held = t
	set_tool("place")
	ui.slot = s
	ui.refresh()

func selbar() -> void:
	ui.select_bar(tool == "select", view.selected.size(), one_level)

func selection() -> Array:
	return view.selected.keys().filter(func(e): return w.at(e.pos) == e)

func start_paste(parts: Array) -> void:
	view.selected.clear()
	src = parts
	bp = parts
	bp_rot = 0
	set_tool("paste")

func copy() -> void:
	var s := selection()
	if s.is_empty(): return bad("Select something first")
	clip = World.blueprint(s)
	start_paste(clip)

func start_move() -> void:
	moving = selection()
	if moving.is_empty(): return bad("Select something first")
	src = World.blueprint(moving)
	bp = src
	bp_rot = 0
	set_tool("move")

func delete_selected() -> void:
	var n := w.remove(selection())
	view.selected.clear()
	selbar()
	if n:
		snd("take")
		ui.toast("%d parts went to your inventory. Ctrl Z brings them back" % n)

func pickup(e: World.Ent) -> void:
	if e == null: return
	w.remove([e])
	snd("take")

func turn(back: bool) -> void:
	var k := 3 if back else 1
	if tool == "place": rot = (rot + k) % 4
	elif tool == "paste" or tool == "move":
		bp_rot = (bp_rot + k) % 4
		bp = World.rotated(src, bp_rot)
	else:
		var e: World.Ent = ray.get("e")
		if e == null: e = ui.ins
		if e and not D.PARTS[e.t].has("paint"):
			e.d = (e.d + k) % 4
			w.touch()
			snd("place")

# ---- Aiming ----
func pointer() -> Vector2:
	return get_viewport().get_visible_rect().size / 2 if walking else mouse

func on_world() -> bool:
	return walking or get_viewport().gui_get_hovered_control() == null

func on_plate(c) -> bool:
	return c != null and w.in_bounds(Vector3i(c.x, maxi(0, c.y), c.z))

func aim(lock_y := -1, skip := {}) -> void:
	ray = view.pick(pointer(), skip)
	var e: World.Ent = ray.e
	if lock_y >= 0: cell = view.plane_hit(ray, lock_y)
	elif level > 0: cell = view.plane_hit(ray, level)
	elif e and tool == "place" and held == "belt" and e.t == "belt": cell = e.pos
	elif e: cell = e.pos + ray.n
	else: cell = view.plane_hit(ray, 0)

func paste_origin() -> Vector3i:
	var mx := 0
	var mz := 0
	for b in bp:
		mx = maxi(mx, b.x)
		mz = maxi(mz, b.z)
	return cell - Vector3i(mx / 2, 0, mz / 2)

func clamp_cell(c: Vector3i) -> Vector3i:
	var h := w.half()
	return Vector3i(clampi(c.x, -h, h - 1), c.y, clampi(c.z, -h, h - 1))

func update_hover() -> void:
	view.ghosts = []
	hint = ""
	hint_bad = false
	view.show_level(level if tool != "none" else 0)
	if not on_world() and drag.is_empty():
		cell = null
		ray = {}
		return
	match tool:
		"place":
			aim(drag.y if drag.get("k") == "paint" else -1)
			var p: Dictionary = D.PARTS[held]
			var have: bool = w.count(held) > 0 or (w.settings.autobuy and w.money >= p.cost)
			if on_plate(cell):
				var on := w.at(cell)
				view.ghosts = [{"t": held, "c": cell, "d": rot, "ok": (held == "belt" and on and on.t == "belt") or (on == null and have)}]
			if not have:
				hint = "%s: none left. Buy more in the shop (%s)" % [p.name, prefs.label("shop")]
				hint_bad = true
			else: hint = "%s. %s%s" % [p.name, "" if p.has("paint") else prefs.label("turn") + " turns it. ", "Building at height %d" % level if level else prefs.label("higher") + " builds higher"]
		"paste", "move":
			var mv := tool == "move"
			var own := {}
			if mv: for e in moving: own[e] = true
			aim(-1, own)
			var q := w.quote_bp(bp)
			var poor: bool = not mv and q.cost > w.money
			if on_plate(cell):
				var o := paste_origin()
				for b in bp:
					var c := World.bp_cell(b, o)
					var there := w.at(c)
					var fits := w.in_bounds(c) and (there == null or own.has(there))
					if not fits: hint_bad = true
					view.ghosts.append({"t": b.t, "c": c, "d": b.d, "ok": fits and not poor})
			hint_bad = hint_bad or poor
			if mv: hint = "Move %d parts. Click to put them down, %s turns them, Esc cancels" % [bp.size(), prefs.label("turn")]
			else: hint = "Paste %d parts. %s. %s turns them, Esc cancels" % [bp.size(), "Missing parts cost " + D.money(q.cost) if q.cost > 0 else "You have all the parts", prefs.label("turn")]
		"select":
			ray = view.pick(pointer())
			if drag.get("k") == "box":
				var c = view.plane_hit(ray, drag.a.y)
				if c != null: drag.b = clamp_cell(c)
				if drag.b != drag.a: drag.moved = true
				var top := 1
				for e in w.map.values(): top = maxi(top, e.pos.y + 1)
				if one_level: view.show_box(true, drag.a, drag.b, drag.a.y, drag.a.y + 1)
				else: view.show_box(true, drag.a, drag.b, 0, top)
			elif view.selected.is_empty(): hint = "Drag over machines to select them"
		_:
			ray = view.pick(pointer())
			if ray.e: hint = "%s. %s" % [D.PARTS[ray.e.t].name, ui.status(ray.e)]
			elif walking: hint = "Walking. %s goes back to the normal camera" % prefs.label("walk")

# ---- Placing by click and drag ----
func put(c: Vector3i, d: int) -> String:
	var err := w.place(held, c, d)
	if err == "":
		drag.n += 1
		drag.mine[w.at(c)] = true
		snd("place")
	return err

func paint_to(c: Vector3i) -> void:
	for guard in 200:
		var dx: int = c.x - drag.last.x
		var dz: int = c.z - drag.last.z
		if dx == 0 and dz == 0: return
		var d: int = drag.d
		if d < 0 or dx * World.DIR[d].x + dz * World.DIR[d].z <= 0:
			d = (1 if dx > 0 else 3) if absi(dx) >= absi(dz) else (2 if dz > 0 else 0)
		drag.d = d
		var belt := held == "belt"
		if belt:
			var prev := w.at(drag.last)
			if prev and drag.mine.has(prev) and prev.d != d:
				prev.d = d
				w.touch()
			rot = d
		var nx: Vector3i = drag.last + World.DIR[d]
		var there := w.at(nx)
		if there:
			if belt and there.t != "belt":
				drag.stop = true
				return
		else:
			var err := put(nx, rot)
			if err != "":
				drag.stop = true
				return bad(ERR[err])
		drag.last = nx

func left_down(shift: bool, alt: bool) -> void:
	update_hover()
	match tool:
		"place":
			if not on_plate(cell): return
			drag = {"k": "paint", "y": cell.y, "last": cell, "n": 0, "mine": {}, "d": -1, "tap": null, "stop": not D.PARTS[held].cat in ["Transport", "Building"]}
			var on := w.at(cell)
			if on and held == "belt" and on.t == "belt":
				drag.mine[on] = true
				drag.tap = on
				return
			var err := put(cell, rot)
			if err != "":
				drag = {}
				bad(ERR[err])
		"paste":
			if not on_plate(cell): return
			var r := w.paste(bp, paste_origin())
			if r.err != "": bad("You need %s for the missing parts" % D.money(r.cost) if r.err == "money" else ERR[r.err])
			else:
				snd("up")
				ui.toast("Placed. Bought missing parts for " + D.money(r.cost) if r.cost > 0 else "Placed", GOOD)
		"move":
			if not on_plate(cell): return
			if w.move(moving, bp, paste_origin(), bp_rot):
				snd("place")
				set_tool("select")
				for e in moving: view.selected[e] = true
				selbar()
			else: bad(ERR.blocked)
		"select":
			var a = ray.e.pos if ray.get("e") else view.plane_hit(ray, level)
			if a == null: return
			a = clamp_cell(a)
			drag = {"k": "box", "a": a, "b": a, "hit": ray.e, "moved": false, "shift": shift, "alt": alt}
		_: drag = {"k": "maybe", "e": ray.get("e"), "px": 0.0}

func left_up() -> void:
	if drag.get("k") == "paint" and not drag.stop:
		update_hover()
		if on_plate(cell): paint_to(cell)
	var g := drag
	drag = {}
	match g.get("k", ""):
		"paint":
			if g.tap and g.last == g.tap.pos:
				g.tap.d = rot
				w.touch()
				snd("place")
			if g.n > 1: # one undo for the whole line
				var added := []
				for i in g.n: added.append_array(w.undo_stack.pop_back().added)
				w.push_undo({"added": added})
		"box":
			view.show_box(false)
			if not g.shift and not g.alt: view.selected.clear()
			var hit := []
			if not g.moved:
				if g.hit: hit = [g.hit]
			else:
				for e in w.map.values():
					var c: Vector3i = e.pos
					if c.x >= mini(g.a.x, g.b.x) and c.x <= maxi(g.a.x, g.b.x) and c.z >= mini(g.a.z, g.b.z) and c.z <= maxi(g.a.z, g.b.z) and (not one_level or c.y == g.a.y): hit.append(e)
			for e in hit:
				if g.alt: view.selected.erase(e)
				else: view.selected[e] = true
			selbar()
		"maybe":
			if g.px < 6:
				ui.inspect(g.e)
				if g.e: snd("place")

func right_up(px: float) -> void:
	if px >= 6: return
	update_hover()
	if tool == "paste" or tool == "move": set_tool("select")
	elif ray.get("e"): pickup(ray.e)

# ---- Input ----
func _unhandled_input(ev: InputEvent) -> void:
	if not ready_: return
	if ui.page != "":
		if ev is InputEventKey and ev.pressed and not ev.echo:
			var c: int = ev.physical_keycode if ev.physical_keycode else ev.keycode
			if prefs.id_of(c) == "full": key(ev)
			elif c == KEY_ESCAPE:
				if ui.page == "settings": menu(ui.home)
				elif ui.page == "pause": menu("")
		return
	if ev is InputEventMouseButton and ev.pressed:
		if walking and Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
			Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
			return
		match ev.button_index:
			MOUSE_BUTTON_LEFT: left_down(ev.shift_pressed, ev.alt_pressed)
			MOUSE_BUTTON_RIGHT: drag = {"k": "orbit", "px": 0.0}
			MOUSE_BUTTON_MIDDLE: drag = {"k": "pan", "px": 0.0}
			MOUSE_BUTTON_WHEEL_UP: wheel(-1)
			MOUSE_BUTTON_WHEEL_DOWN: wheel(1)
	elif ev is InputEventKey and ev.pressed: key(ev)

# Releases and movement are read here so they still count when the mouse is over a panel
func _input(ev: InputEvent) -> void:
	if not ready_: return
	if ui.page != "":
		if ev is InputEventMouseMotion: mouse = ev.position
		elif ui.waiting != "" and ev is InputEventKey and ev.pressed and not ev.echo:
			get_viewport().set_input_as_handled()
			_rebind(ev)
		return
	if ev is InputEventMouseButton and not ev.pressed and not drag.is_empty():
		var k: String = drag.k
		if ev.button_index == MOUSE_BUTTON_RIGHT and k == "orbit":
			var px: float = drag.px
			drag = {}
			right_up(px)
		elif ev.button_index == MOUSE_BUTTON_MIDDLE and k == "pan": drag = {}
		elif ev.button_index == MOUSE_BUTTON_LEFT and k in ["paint", "box", "maybe"]: left_up()
	elif ev is InputEventMouseMotion:
		mouse = ev.position
		var m: Vector2 = ev.relative
		if drag.has("px"): drag.px += absf(m.x) + absf(m.y)
		m *= prefs.sens
		var k: String = drag.get("k", "")
		if walking:
			if Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
				me_yaw -= m.x * 0.0025
				me_pitch = clampf(me_pitch - m.y * 0.0025, -1.5, 1.5)
		elif k == "orbit":
			yaw -= m.x * 0.006
			pitch = clampf(pitch + m.y * 0.006, -0.6, 1.54)
		elif k == "pan" or (k == "maybe" and drag.px > 6): pan(-m.x * dist * 0.0011, m.y * dist * 0.0011 / maxf(0.4, sin(pitch)))

func wheel(s: int) -> void:
	if walking:
		var f := range(9).filter(func(i): return w.hotbar[i] != "")
		if f.is_empty(): return
		var at := f.find(ui.slot)
		var i: int = f[posmod(at + s if at >= 0 else (0 if s > 0 else -1), f.size())]
		if i != ui.slot: hold(w.hotbar[i], i)
	else: dist = clampf(dist * pow(1.13, s), 3, 150)

func key(ev: InputEventKey) -> void:
	if ev.echo: return
	var c := ev.physical_keycode if ev.physical_keycode else ev.keycode
	if ev.ctrl_pressed:
		if c == KEY_Z:
			var r := w.undo()
			if r == "ok":
				snd("take")
				ui.toast("Undone")
			else: bad("Nothing to undo" if r == "none" else "You no longer have those parts")
		elif c == KEY_C and tool == "select": copy()
		elif c == KEY_V and clip.size(): start_paste(clip)
		return
	if c >= KEY_1 and c <= KEY_9:
		var i := c - KEY_1
		if ui.hover_part != "":
			w.set_slot(i, ui.hover_part)
			ui.refresh()
			snd("place")
		elif w.hotbar[i] != "": hold(w.hotbar[i], i)
		else: set_tool("none")
	elif c == KEY_ESCAPE:
		if tool == "paste" or tool == "move": set_tool("select")
		elif tool != "none": set_tool("none")
		elif ui.ins: ui.inspect(null)
		elif ui.info != "": act("closeinfo")
		elif ui.shop_cat != "": ui.open_cat("")
		elif ui.tab != "": ui.show_tab(ui.tab)
		else: menu("pause")
	else:
		var id := prefs.id_of(c)
		match id:
			"shop", "inv", "up", "bp", "re", "help": act("tab:" + id)
			"turn": turn(ev.shift_pressed)
			"higher": level = mini(D.MAX_Y - 1, level + 1)
			"lower": level = maxi(0, level - 1)
			"select": act("select")
			"walk": act("walk")
			"onelevel": act("onelevel")
			"copy": if tool == "select": copy()
			"move": if tool == "select": start_move()
			"paste": if clip.size(): start_paste(clip)
			"delete":
				if tool == "select": delete_selected()
				elif ui.ins: pickup(ui.ins)
			"full":
				var full := DisplayServer.window_get_mode() == DisplayServer.WINDOW_MODE_FULLSCREEN
				DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_MAXIMIZED if full else DisplayServer.WINDOW_MODE_FULLSCREEN)

# ---- Every button ends up here ----
func act(a: String) -> void:
	if not ready_: return
	var p := a.split(":")
	var x := p[1] if p.size() > 1 else ""
	match p[0]:
		"tab":
			ui.show_tab(x)
			if ui.tab != "" and walking: Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
		"close": ui.show_tab(ui.tab)
		"cat": ui.open_cat(x)
		"closeins": ui.inspect(null)
		"info": ui.info = "" if ui.info == x else x
		"closeinfo": ui.info = ""
		"buy":
			_spend(w.buy(x, int(p[2])), "buy")
		"hold": hold(x, w.hotbar.find(x))
		"slot":
			if w.hotbar[int(x)] != "": hold(w.hotbar[int(x)], int(x))
			else: act("tab:inv")
		"dropped": if tool == "place": set_tool("none")
		"sellback":
			ui.toast("Sold for " + D.money(w.sell_back(x)))
			snd("buy")
		"up": _spend(w.upgrade(x, p[2]))
		"upsell": _spend(w.upgrade_sell())
		"plate": _spend(w.upgrade_plate())
		"autobuy": w.settings.autobuy = not w.settings.autobuy
		"menu": menu(x)
		"back": menu(ui.home)
		"sens":
			prefs.sens = clampf(float(x), 0.1, 3.0)
			return
		"volume":
			prefs.volume = clampf(float(x), 0.0, 1.0)
			return
		"volumedone": snd("buy")
		"rebind":
			ui.waiting = x
			ui.note = ""
			ui.show_keys()
		"resetkeys":
			prefs.reset_keys()
			prefs.save()
			ui.note = "All keys are back to normal."
			ui.show_keys()
		"select": set_tool("none" if tool in ["select", "paste", "move"] else "select")
		"walk": _toggle_walk()
		"onelevel":
			one_level = not one_level
			selbar()
		"copy": copy()
		"move": start_move()
		"del": delete_selected()
		"savebp":
			var n := 1
			while w.bps.any(func(b): return b.name == "Blueprint %d" % n): n += 1
			w.bps.append({"name": "Blueprint %d" % n, "parts": World.blueprint(selection())})
			snd("up")
			ui.toast("Blueprint saved. Press %s to see it" % prefs.label("bp"), GOOD)
			save()
		"usebp": start_paste(w.bps[int(x)].parts)
		"delbp":
			w.bps.remove_at(int(x))
			ui._sig = ""
		"recipe":
			if ui.ins:
				w.set_recipe(ui.ins, x)
				snd("place")
		"turn":
			if ui.ins:
				ui.ins.d = (ui.ins.d + 1) % 4
				w.touch()
				snd("place")
		"pickup": pickup(ui.ins)
		"goalskip":
			w.goal += 1
			_goals()
		"rebirth":
			if not w.can_rebirth(): return bad(ERR.money)
			if not ui.arm: ui.arm = true
			else:
				set_tool("none")
				ui.inspect(null)
				w.rebirth()
				level = 0
				snd("up")
				ui.show_tab("re")
				ui.toast("Rebirth %d! Everything now sells for ×%s" % [w.rebirths, D.fmt(D.rebirth_mult(w.rebirths))], GOOD)
				save()
		"wipe":
			if not ui.arm:
				ui.arm = true
				ui.show_menu("main", true)
			else:
				can_save = false
				skip_menu = true
				# the old factory is kept as save.json.old until the next new game
				DirAccess.rename_absolute(save_path, save_path + ".old")
				Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
				get_tree().reload_current_scene()
				return
		"quit":
			save()
			prefs.save()
			get_tree().quit()
	ui.refresh()

func _spend(ok: bool, sound := "up") -> bool:
	if ok: snd(sound)
	else: bad(ERR.money)
	return ok

# ---- Camera and walking ----
func pan(r: float, f: float) -> void:
	var h := w.half() + 4.0
	target.x = clampf(target.x + r * cos(yaw) - f * sin(yaw), -h, h)
	target.z = clampf(target.z - r * sin(yaw) - f * cos(yaw), -h, h)

func _held(id: String) -> float:
	return 1.0 if Input.is_physical_key_pressed(prefs.keys[id]) else 0.0

func _toggle_walk() -> void:
	walking = not walking
	drag = {}
	ui.cross.visible = walking
	ui.b_walk.theme_type_variation = "ModeOn" if walking else "Mode"
	if walking:
		me = Vector3(target.x, 0, target.z)
		me_yaw = yaw
		me_pitch = -0.25
		me_vy = 0
		_clamp_me()
		while hits(me) and me.y < 30: me.y += 0.5
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	else:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
		target.x = me.x
		target.z = me.z
		yaw = me_yaw

func _clamp_me() -> void:
	var h := w.half() - 0.3
	me.x = clampf(me.x, -h, h)
	me.z = clampf(me.z, -h, h)

func hits(p: Vector3) -> bool:
	if p.y < 0: return true
	for x in range(floori(p.x - 0.25), floori(p.x + 0.25) + 1):
		for z in range(floori(p.z - 0.25), floori(p.z + 0.25) + 1):
			for y in range(floori(p.y), floori(p.y + 1.55) + 1):
				var e := w.at(Vector3i(x, y, z))
				if e and p.y < y + float(D.PARTS[e.t].h) - 1e-4 and p.y + 1.55 > y: return true
	return false

func _step_to(p: Vector3) -> void:
	if not hits(p): me = p
	elif grounded and not hits(p + Vector3(0, 0.32, 0)): me = p + Vector3(0, 0.32, 0)

func _walk(dt: float) -> void:
	var f := _held("forward") - _held("back")
	var r := _held("right") - _held("left")
	var go := Vector2(f, r).limit_length(1.0) * (9.0 if _held("fast") else 5.2)
	var v := Vector3(go.y * cos(me_yaw) - go.x * sin(me_yaw), 0, -go.y * sin(me_yaw) - go.x * cos(me_yaw))
	if grounded: # belts carry you too
		var e := w.at(Vector3i((me + Vector3(0, 0.01, 0)).floor()))
		if e and e.t == "belt": v += Vector3(World.DIR[e.d]) * minf(w.belt_speed(), 8.0)
	_step_to(Vector3(me.x + v.x * dt, me.y, me.z))
	_step_to(Vector3(me.x, me.y, me.z + v.z * dt))
	_clamp_me()
	if _held("jump") and grounded:
		me_vy = 7.2
		grounded = false
	me_vy -= 20 * dt
	var next := me + Vector3(0, me_vy * dt, 0)
	if hits(next):
		if me_vy < 0:
			grounded = true
			var lo := me.y
			var hi := next.y
			for i in 8:
				var mid := (lo + hi) / 2
				if hits(Vector3(me.x, mid, me.z)): hi = mid
				else: lo = mid
			me.y = lo
		me_vy = 0
	else:
		me = next
		grounded = false
	while hits(me) and me.y < 30: me.y += 0.1

func _camera(dt: float) -> void:
	if walking:
		_walk(dt)
		view.cam.position = me + Vector3(0, 1.42, 0)
		view.cam.rotation = Vector3(me_pitch, me_yaw, 0)
		return
	var v := dist * dt * (1.8 if _held("fast") else 0.9)
	if not Input.is_key_pressed(KEY_CTRL): pan((_held("right") - _held("left")) * v, (_held("forward") - _held("back")) * v)
	target.y += (level - target.y) * minf(1.0, dt * 8)
	# zoomed out you can look at the island from below, close up you stay above the plate
	pitch = maxf(pitch, 0.08 if dist < w.half() * 2.4 + 8 else -0.6)
	view.cam.position = target + Vector3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch)) * dist
	view.cam.look_at(target)

# ---- First goals ----
func _has(t: String, n: int) -> bool:
	var c := 0
	for e in w.list: if e.t == t: c += 1
	return c >= n

func _goal_state(i: int) -> Array:
	match i:
		0: return ["Press 1 and click the plate to place an Iron Miner. Press %s to turn it." % prefs.label("turn"), _has("miner_iron", 1)]
		1: return ["Press 3 and place your Seller a few squares from the miner.", _has("seller", 1)]
		2: return ["Press 2 and drag a belt from the miner's yellow spout to the Seller.", w.run_total > 0]
		3: return ["Open the shop (%s), pick Machines and buy a Smelter. Put it between the miner and the Seller to sell ingots for 4 times as much." % prefs.label("shop"), w.stats.sold.has("iron_ingot")]
		4: return ["Open Upgrades (%s) and level something up." % prefs.label("up"), w.sell_level > 1 or w.up.size() > 0]
		5: return ["Press %s, drag over your factory, then press %s to copy it. Click to paste." % [prefs.label("select"), prefs.label("copy")], w.stats.pasted > 0]
		6: return ["Make your base plate bigger in Upgrades (%s)." % prefs.label("up"), w.plate > 0]
		7: return ["Make steel: send iron ingots and coal into a Steel Forge.", w.stats.sold.has("steel")]
		8: return ["Go up a floor: stack two Lifts, then bring items back down with a Dropper.", _has("lift", 2) and _has("dropper", 1)]
		9: return ["Build an Assembler and sell a Circuit or a Motor.", w.stats.sold.has("circuit") or w.stats.sold.has("motor")]
		10: return ["Save up for your first rebirth (%s) to unlock gold." % prefs.label("re"), w.rebirths > 0]
	return []

func _goals() -> void:
	var g := _goal_state(w.goal)
	while g.size() and g[1]:
		w.goal += 1
		snd("buy")
		g = _goal_state(w.goal)
	ui.goal_box.visible = g.size() > 0
	if g.size(): ui.l_goal.text = g[0]

# Keep the hotbar matching what you own. The part in your hand stays while you are still
# dragging it, or while the shop refills it for you.
func _hotbar() -> void:
	var placing := tool == "place"
	if placing and w.count(held) < 1 and drag.is_empty() and not w.settings.autobuy:
		set_tool("none")
		placing = false
	var changed := w.tidy_hotbar(held if placing else "")
	if placing: ui.slot = w.hotbar.find(held)
	if changed: ui.hotbar()

# ---- Main loop ----
func _process(dt: float) -> void:
	if not ready_ or ui.page == "pause" or (ui.page == "settings" and ui.home == "pause"): return # paused
	acc = minf(acc + dt, STEP * 10)
	while acc >= STEP:
		acc -= STEP
		w.step(STEP)
	if ui.page != "":
		_menu_camera(minf(dt, 0.05))
		if w.dirty: w.topology()
		view.draw(dt, acc * w.belt_speed())
		return
	_hotbar()
	_camera(minf(dt, 0.05))
	update_hover()
	if drag.get("k") == "paint" and not drag.stop and on_plate(cell): paint_to(cell)
	if w.dirty: w.topology()
	view.draw(dt, acc * w.belt_speed())
	ui.hint.text = hint
	ui.hint_box.visible = hint != ""
	ui.hint.add_theme_color_override("font_color", UI.RED if hint_bad else UI.TEXT)
	ui.l_money.text = D.money(w.money)
	slow += dt
	if slow > 0.2:
		slow = 0
		ui.refresh()
		_goals()
		ui.l_rate.text = "%s a second%s" % [D.money(w.income()), ", ×%s rebirth" % D.fmt(D.rebirth_mult(w.rebirths)) if w.rebirths else ""]
	pop_t += dt
	if pop_t > 0.7:
		pop_t = 0
		for e in view.by.get("seller", []):
			if e.pop > 0:
				var p := Vector3(e.pos) + Vector3(0.5, 1.2, 0.5)
				if not view.cam.is_position_behind(p): ui.float_text(view.cam.unproject_position(p) - Vector2(16, 14), "+" + D.money(e.pop))
				e.pop = 0
	save_t += dt
	if save_t > 10:
		save_t = 0
		save()
