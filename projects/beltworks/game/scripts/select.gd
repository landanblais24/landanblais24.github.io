extends Node3D
## The select tool (G): click or drag over placed things, then copy, move or delete them all.
## ui.gd shows what the keys do in a bar above the hotbar.

enum { OFF, PICK, STAMP }

var game
var mode := OFF
var cells := {}              # selected buildings
var floors := {}             # selected floor tiles
var keep_c := {}             # what was selected before this click or drag
var keep_f := {}
var from = null              # corners of the box being dragged
var to = null
# The thing on your crosshair while pasting or moving
var clip: Array = []         # last copy: [id, mk, place, dir, cfg, fixed, mesh], places relative to the middle
var clip_y := 0
var stamp: Array = []
var moving := false
var pivot := Vector3i.ZERO
var rot := 0
var y := 0
var spot = null
var why := ""
var cost := 0
var seen: Array = []         # what the last check was for
var had_mode := OFF

var glow := MultiMeshInstance3D.new()
var box := MeshInstance3D.new()
var holder := Node3D.new()
var mat_ok := _mat(Color(0.35, 1.0, 0.55, 0.45))
var mat_bad := _mat(Color(1.0, 0.3, 0.3, 0.5))


static func _mat(c: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.albedo_color = c
	return m


func _ready() -> void:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = BoxMesh.new()
	glow.multimesh = mm
	glow.material_override = _mat(Color(0.25, 0.85, 1.0, 0.33))
	glow.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(glow)
	box.mesh = BoxMesh.new()
	box.material_override = _mat(Color(1.0, 0.85, 0.3, 0.16))
	box.material_override.cull_mode = BaseMaterial3D.CULL_DISABLED
	box.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	box.visible = false
	add_child(box)
	add_child(holder)


# ---------------------------------------------------------------- on and off

func start() -> void:
	game.select(-1)
	mode = PICK


func stop() -> void:
	_end_stamp()
	mode = OFF
	from = null
	box.visible = false
	_choose({}, {})


func back() -> void:
	## Esc and right click go one step back.
	if mode == STAMP:
		_end_stamp()
		if had_mode == OFF:
			stop()
	elif count() > 0:
		from = null
		box.visible = false
		_choose({}, {})
	else:
		stop()


func count() -> int:
	return cells.size() + floors.size()


func key(k: int) -> bool:
	## Returns true when the tool used this key.
	if mode == STAMP:
		match k:
			KEY_R: rot = (rot + 1) % 4
			KEY_C: y = mini(y + 1, Data.MAX_LEVEL - 1)
			KEY_Z: y = maxi(y - 1, 0)
			KEY_X, KEY_M, KEY_V: pass
			_: return false
		return true
	if mode != PICK or not k in [KEY_C, KEY_M, KEY_X, KEY_DELETE, KEY_BACKSPACE, KEY_Z]:
		return false
	if k == KEY_Z or from != null:
		return true
	if count() == 0:
		_pick_aimed()
	if count() == 0:
		game.ui.toast("Click something first, or point at it")
		return true
	match k:
		KEY_C:
			copy()
			paste()
		KEY_M: _start_move()
		_: game.request(["delete", cells.keys(), floors.keys()])
	return true


func _pick_aimed() -> void:
	## Nothing is selected, so use the thing under the crosshair.
	if game.aim.is_empty():
		return
	var c: Vector3i = game.aim.hit
	if game.sim.grid.has(c):
		_choose({c: true}, {})
	elif game.sim.floors.has(c):
		_choose({}, {c: true})


func click() -> void:
	if mode == STAMP:
		_put_down()
	elif mode == PICK and not game.aim.is_empty():
		keep_c = cells.duplicate()
		keep_f = floors.duplicate()
		from = game.aim.hit
		to = null
		_drag_to(from)


# ---------------------------------------------------------------- selecting

func _drag_to(c: Vector3i) -> void:
	if c == to:
		return
	to = c
	var lo := Vector3i(mini(from.x, c.x), mini(from.y, c.y), mini(from.z, c.z))
	var hi := Vector3i(maxi(from.x, c.x), Data.MAX_LEVEL, maxi(from.z, c.z))
	if c == from:
		hi.y = c.y   # one click is one thing, a box takes everything above it too
	var nc := keep_c.duplicate()
	var nf := keep_f.duplicate()
	for part in [[game.sim.grid, nc], [game.sim.floors, nf]]:
		for q: Vector3i in part[0]:
			if q.x >= lo.x and q.x <= hi.x and q.z >= lo.z and q.z <= hi.z and q.y >= lo.y and q.y <= hi.y:
				part[1][q] = true
	if nc.size() + nf.size() > Sim.MAX_GROUP:
		game.ui.toast("You can select up to %d things at once" % Sim.MAX_GROUP)
		return
	box.visible = true
	var a := WorldView.to_world(Vector3i(lo.x, lo.y, lo.z))
	var b := WorldView.to_world(Vector3i(hi.x, lo.y, hi.z))
	box.position = (a + b) / 2 + Vector3(0, 1.6, 0)
	box.scale = Vector3(b.x - a.x + 2.1, 3.3, b.z - a.z + 2.1)
	_choose(nc, nf)


func _choose(c: Dictionary, f: Dictionary) -> void:
	cells = c
	floors = f
	var mm := glow.multimesh
	mm.instance_count = count()
	var i := 0
	for q: Vector3i in cells:
		var h: float = Data.buildings[game.sim.grid[q].id].h + 0.06
		mm.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3(2.03, h, 2.03)), WorldView.to_world(q) + Vector3(0, h / 2, 0)))
		i += 1
	for q: Vector3i in floors:
		mm.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3(2.03, 0.16, 2.03)), WorldView.to_world(q) + Vector3(0, -0.03, 0)))
		i += 1


func refresh() -> void:
	## Someone changed the factory, so forget things that are gone.
	if mode == OFF or count() == 0:
		return
	var n := count()
	var nc := {}
	var nf := {}
	for q in cells:
		if game.sim.grid.has(q):
			nc[q] = true
	for q in floors:
		if game.sim.floors.has(q):
			nf[q] = true
	_choose(nc, nf)
	if count() != n and mode == STAMP and moving:
		_end_stamp()


func _let_go() -> void:
	## The mouse button came up. A click on something that was already selected takes it out again.
	if from != null and to == from and (keep_c.has(from) or keep_f.has(from)):
		var nc := keep_c.duplicate()
		var nf := keep_f.duplicate()
		nc.erase(from)
		nf.erase(from)
		_choose(nc, nf)
	from = null
	box.visible = false


# ---------------------------------------------------------------- copying and moving

func _gather() -> Array:
	## The selection as a list that can be pasted. Also finds its middle.
	var lo := Vector3i(99999, 99999, 99999)
	var hi := -lo
	for part in [cells, floors]:
		for q: Vector3i in part:
			lo = Vector3i(mini(lo.x, q.x), mini(lo.y, q.y), mini(lo.z, q.z))
			hi = Vector3i(maxi(hi.x, q.x), maxi(hi.y, q.y), maxi(hi.z, q.z))
	pivot = Vector3i(floori((lo.x + hi.x) / 2.0), lo.y, floori((lo.z + hi.z) / 2.0))
	var out := []
	for q: Vector3i in cells:
		var b: Sim.B = game.sim.grid[q]
		out.append([b.id, b.mk, q - pivot, b.dir, b.cfg, b.fixed, game.view._mesh_for(b)])
	for q: Vector3i in floors:
		out.append(["floor", 1, q - pivot, 0, -1, false, Models.building("floor", 1)])
	return out


func copy() -> void:
	clip = _gather()
	clip_y = pivot.y
	game.ui.toast("Copied. V pastes it again later")


func paste() -> void:
	if clip.is_empty():
		game.ui.toast("Nothing copied yet. Press G to select things first")
		return
	if mode == OFF:
		game.select(-1)
	_start_stamp(clip, false, clip_y)


func _start_move() -> void:
	_start_stamp(_gather(), true, pivot.y)


func _start_stamp(list: Array, move: bool, at_y: int) -> void:
	_end_stamp()
	from = null
	box.visible = false
	had_mode = mode
	mode = STAMP
	stamp = list
	moving = move
	rot = 0
	y = at_y
	for e in stamp:
		var n := MeshInstance3D.new()
		n.mesh = e[6]
		n.position = WorldView.to_world(e[2])
		n.rotation.y = -e[3] * PI / 2
		n.scale = Vector3.ONE * 1.01
		n.material_override = mat_ok
		n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		holder.add_child(n)
	holder.visible = false


func _end_stamp() -> void:
	for n in holder.get_children():
		n.queue_free()
		holder.remove_child(n)
	stamp = []
	seen = []
	spot = null
	if mode == STAMP:
		mode = PICK


func _placed() -> Array:
	## The list to paste, with real squares and directions.
	var out := []
	for e in stamp:
		out.append([e[0], e[1], spot + Sim.turned(e[2], rot), (e[3] + rot) % 4, e[4], e[5]])
	return out


func _check() -> void:
	var now := [spot, rot, game.sim.tick, game.player.global_position.round()]
	if now == seen:
		return
	seen = now
	var list := _placed()
	var r: Array = game.sim.group_blocked(list, cells if moving else {}, floors if moving else {}, moving)
	why = r[0]
	var bad: Dictionary = r[1]
	cost = 0 if moving else game.sim.paste_cost(list)
	for i in list.size():
		var who: String = game.in_the_way(list[i][0], list[i][2])
		if who != "":
			bad[i] = true
			why = who if why == "" else why
		holder.get_child(i).material_override = mat_bad if bad.has(i) else mat_ok
	if why == "" and cost > game.sim.money:
		why = "You need %s" % Data.money(cost)
		for n in holder.get_children():
			n.material_override = mat_bad


func _put_down() -> void:
	if spot == null:
		return
	seen = []
	_check()
	if why != "":
		game.ui.toast(why)
		game.sfx.play("error")
		return
	if moving:
		game.request(["move", cells.keys(), floors.keys(), pivot, spot, rot])
		_end_stamp()
	else:
		game.request(["paste", _placed()])


func moved(cmd: Array) -> void:
	## My move went through: keep the same things selected in their new place.
	if mode == OFF:
		return
	var sets := [{}, {}]
	for i in 2:
		for q in cmd[1 + i]:
			sets[i][cmd[4] + Sim.turned(q - cmd[3], cmd[5])] = true
	_choose(sets[0], sets[1])


# ---------------------------------------------------------------- every frame

func update(free: bool) -> void:
	holder.visible = false
	if mode == PICK and from != null:
		if not free or not Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT):
			_let_go()
		elif not game.aim.is_empty():
			_drag_to(game.aim.hit)
	elif mode == STAMP and free:
		spot = game._floor_cell(y, 60.0)
		if spot != null:
			_check()
			holder.visible = true
			holder.position = WorldView.to_world(spot) + Vector3(0, 0.02, 0)
			holder.rotation.y = -rot * PI / 2


func hint() -> String:
	var soft := "[color=#a9b6cc]%s[/color]"
	var things := "%d thing%s" % [count(), "" if count() == 1 else "s"]
	if mode == STAMP:
		var o := "[color=#ffc94a][b]%s[/b][/color]" % ("Moving " + things if moving else "Pasting %d thing%s" % [stamp.size(), "" if stamp.size() == 1 else "s"])
		if spot != null:
			if why != "":
				o += "\n[color=#ff9a9a]%s[/color]" % why
			elif not moving:
				o += "\n[color=#7dff8a]%s[/color]" % ("Costs %s" % Data.money(cost) if cost > 0 else "You have everything for it")
		return o
	if count() == 0:
		return "[color=#ffc94a][b]Select[/b][/color]\n" + soft % "Click a thing, or hold and drag over many"
	return "[color=#ffc94a][b]%s selected[/b][/color]" % things


func bar() -> Array:
	## What the bar shows: [title, [[key, what it does, can be used now], ...]]
	if mode == STAMP:
		return ["MOVING" if moving else "PASTING", [["Left click", "Put it here", why == ""], ["R", "Turn", true], ["C / Z", "Storey up / down", true], ["Esc", "Back", true]]]
	var any: bool = count() > 0 or (not game.aim.is_empty() and (game.sim.grid.has(game.aim.hit) or game.sim.floors.has(game.aim.hit)))
	return ["SELECT MODE" + ("   %d selected" % count() if count() > 0 else ""), [["Left click", "Select", true], ["C", "Copy", any], ["V", "Paste", not clip.is_empty()], ["M", "Move", any], ["X", "Delete", any],
		["Esc", "Clear", true] if count() > 0 else ["G", "Exit", true]]]
