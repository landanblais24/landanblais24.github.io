extends Node3D
## Runs everything: the clock, input, saving and multiplayer.
## The host decides which commands happen on which tick; every player simulates the same factory.

const VERSION := "0.6.8"
const PORT := 24565
var port := PORT                          # tests use another one, so they never reach a real game
const MAX_PLAYERS := 8
const TICK := 1.0 / Sim.TPS
const COLORS := [Color("ff8a3d"), Color("3fb8ff"), Color("7be37b"), Color("e07bff"), Color("ffd84a"), Color("ff6b8a"), Color("4ae0d0"), Color("b0b8ff")]

var sim := Sim.new()
var view: WorldView
var player: Player
var ui: UI
var sfx: Sfx

var playing := false
var online := false
var is_host := true
var slot := 1
var acc := 0.0
var pending: Array = []        # [command, player id] waiting for the next tick (host)
var inbox: Array = []          # [tick, commands, checksum] from the host (client)
var ready_peers := {}          # peers that have the world
var peers := {}                # id -> name
var avatars := {}              # id -> Node3D
var save_t := 0.0
var send_t := 0.0
var settings := {name = "Player", sens = 1.0, volume = 0.6, last_ip = "", join_hotbar = [], waits = true}

var settings_file := "user://settings.cfg"
const HOTBAR := ["", "", "", "", "", "", "", "", ""]
var hotbar: Array = HOTBAR.duplicate()   # keys of things in the inventory
var slot_i := -1
var held := ""                           # the key in your hand
var manual := -1                         # direction chosen with R, or -1 to face by itself
var arrow := Node3D.new()
var level := 0
var aim := {}
var ghost: MeshInstance3D
var ghost_mat := StandardMaterial3D.new()
var drag_last = null
var drag_from := Vector3i.ZERO   # the square the click landed on
var drag_floor = null            # the floor square under the crosshair at that moment
var drag_time := 0.0
var remove_hold := 0.0
var tool = preload("res://scripts/select.gd").new()
var menu_cam: Camera3D


func _ready() -> void:
	load_settings()
	view = WorldView.new()
	add_child(view)
	player = Player.new()
	add_child(player)
	sfx = Sfx.new()
	add_child(sfx)
	ghost = MeshInstance3D.new()
	ghost_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	ghost_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	ghost.material_override = ghost_mat
	ghost.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	ghost.visible = false
	add_child(ghost)
	_make_arrow()
	tool.game = self
	add_child(tool)
	menu_cam = Camera3D.new()
	menu_cam.fov = 60
	add_child(menu_cam)
	ui = UI.new()
	ui.game = self
	add_child(ui)
	view.pictures = ui.icons
	multiplayer.peer_disconnected.connect(_peer_left)
	multiplayer.connected_to_server.connect(func() -> void: net_hello.rpc_id(1, settings.name, VERSION))
	multiplayer.connection_failed.connect(func() -> void: _kicked("Could not reach that factory. Check the address, and that your friend is hosting."))
	multiplayer.server_disconnected.connect(func() -> void: _kicked("The host closed the factory."))
	apply_settings()
	show_menu()


# ---------------------------------------------------------------- starting and stopping

func show_menu() -> void:
	playing = false
	view.show_waits = false
	tool.stop()
	sim = Sim.new()
	Demo.build(sim)
	for i in 200:
		sim.step()
	view.show_sim(sim)
	menu_cam.make_current()
	arrow.visible = false
	player.active = false
	player.process_mode = Node.PROCESS_MODE_DISABLED
	ghost.visible = false
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	ui.open("main")


func start_slot(n: int) -> void:
	slot = n
	sim = Sim.new()
	var s = load_save(n)
	if s != null:
		sim.restore(s)
	else:
		sim.new_game()
	is_host = true
	online = false
	_enter()
	var me = s.get("me") if s != null else null
	_set_hotbar(me.hotbar if me is Dictionary else HOTBAR)
	if me is Dictionary:
		player.global_position = me.pos
		player.yaw = me.yaw
		player.pitch = me.pitch
		player.set_flying(me.fly)
	if s != null:
		_earn_away(int(Time.get_unix_time_from_system()) - int(s.get("at", FileAccess.get_modified_time(save_path(n)))))


func _earn_away(secs: int) -> void:
	## Pays what the factory would have made while it was closed, at the pace it had when it was saved.
	var cash := int(minf(sim.per_minute() / 60.0 * maxi(secs, 0), 1e17))
	if cash <= 0:
		return
	sim.money += cash
	sim.total_earned += cash
	if secs >= 60:
		var m := secs / 60
		var t := "%d min" % m if m < 60 else "%d h %d min" % [m / 60, m % 60] if m < 1440 else "%d days %d h" % [m / 1440, m / 60 % 24]
		ui.toast("Welcome back! Your factory made %s in %s" % [Data.money(cash), t], 8.0)


func _set_hotbar(list: Array) -> void:
	hotbar = HOTBAR.duplicate()
	for i in mini(list.size(), 9):
		hotbar[i] = list[i] if Data.buildings.has(Data.id_of(list[i])) else ""
	select(-1)
	_drop_empty()


func _enter() -> void:
	view.show_waits = settings.waits
	tool.stop()
	playing = true
	acc = 0.0
	save_t = 0.0
	pending.clear()
	inbox.clear()
	view.show_sim(sim)
	player.process_mode = Node.PROCESS_MODE_INHERIT
	player.global_position = Vector3(-5, 0.2, 9)
	player.velocity = Vector3.ZERO
	player.yaw = -0.5
	player.pitch = -0.2
	player.set_flying(false)
	player.cam.make_current()
	select(-1)
	ui.open("")
	if sim.total_earned == 0:
		ui.toast("Welcome! E opens the shop, Tab your inventory, H the help", 6.0)


func leave() -> void:
	save_game()
	_close_net()
	show_menu()


func _close_net() -> void:
	if online:
		if playing and not is_host:
			settings.join_hotbar = hotbar.duplicate()
			apply_settings()
		multiplayer.multiplayer_peer.close()
		multiplayer.multiplayer_peer = OfflineMultiplayerPeer.new()
	online = false
	is_host = true
	ready_peers.clear()
	peers.clear()
	inbox.clear()
	for id in avatars:
		avatars[id].queue_free()
	avatars.clear()


func _kicked(why: String) -> void:
	_close_net()
	show_menu()
	ui.message(why)


func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_CLOSE_REQUEST:
		save_game()
		_close_net()
		get_tree().quit()


# ---------------------------------------------------------------- saving

func save_path(n: int) -> String:
	return "user://factory_%d.save" % n


func save_game() -> void:
	if not playing or not is_host:
		return
	var p := save_path(slot)
	var f := FileAccess.open_compressed(p + ".new", FileAccess.WRITE, FileAccess.COMPRESSION_ZSTD)
	if f == null:
		ui.toast("Could not save!", 5.0)
		return
	var s := sim.snapshot()
	s.at = int(Time.get_unix_time_from_system())
	s.me = {hotbar = hotbar.duplicate(), pos = player.global_position, yaw = player.yaw, pitch = player.pitch, fly = player.flying}
	f.store_var(s)
	f.close()
	# Keep the previous save as a backup in case something goes wrong mid-write.
	var d := DirAccess.open("user://")
	if FileAccess.file_exists(p):
		d.rename(p, p + ".bak")
	d.rename(p + ".new", p)


func load_save(n: int) -> Variant:
	for p in [save_path(n), save_path(n) + ".bak"]:
		if not FileAccess.file_exists(p):
			continue
		var f := FileAccess.open_compressed(p, FileAccess.READ, FileAccess.COMPRESSION_ZSTD)
		if f == null:
			continue
		var s = f.get_var()
		if s is Dictionary and s.has("grid"):
			return s
	return null


func delete_save(n: int) -> void:
	for p in [save_path(n), save_path(n) + ".bak"]:
		if FileAccess.file_exists(p):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(p))


func load_settings() -> void:
	var c := ConfigFile.new()
	if c.load(settings_file) == OK:
		for k in settings:
			settings[k] = c.get_value("s", k, settings[k])


func apply_settings() -> void:
	player.sens = 0.0022 * float(settings.sens)
	sfx.volume = settings.volume
	var c := ConfigFile.new()
	for k in settings:
		c.set_value("s", k, settings[k])
	c.save(settings_file)


# ---------------------------------------------------------------- the clock

func _process(delta: float) -> void:
	acc += delta
	if online and not is_host:
		# Follow the host. Speed up a little if we fall behind.
		var need := TICK * (0.5 if inbox.size() > 3 else 1.0)
		while acc >= need and not inbox.is_empty():
			acc -= need
			var m: Array = inbox.pop_front()
			_run_tick(m[1])
			if m[2] != 0 and m[2] != sim.checksum():
				inbox.clear()
				net_resync.rpc_id(1)
				break
		acc = minf(acc, TICK)
	else:
		var n := 0
		while acc >= TICK and n < 4:
			acc -= TICK
			n += 1
			var cmds := pending
			pending = []
			_run_tick(cmds)
			if online and not ready_peers.is_empty():
				var chk := sim.checksum() if sim.tick % 50 == 0 else 0
				for id in ready_peers:
					net_tick.rpc_id(id, sim.tick, cmds, chk)
		if n == 4:
			acc = 0.0
	view.set_alpha(acc / TICK)
	if not playing:
		var a := Time.get_ticks_msec() * 0.00006
		menu_cam.position = Vector3(cos(a) * 25.0, 12.0, sin(a) * 25.0)
		menu_cam.look_at(Vector3(0, 0.5, 0))
		return
	save_t += delta
	if save_t > 60.0:
		save_t = 0.0
		save_game()
	if online:
		send_t += delta
		if send_t > 0.06:
			send_t = 0.0
			net_player.rpc(player.global_position, player.yaw, player.pitch)
		for id in avatars:
			var av: Node3D = avatars[id]
			var k := 1.0 - exp(-delta * 12.0)
			av.position = av.position.lerp(av.get_meta("to", av.position), k)
			av.rotation.y = lerp_angle(av.rotation.y, av.get_meta("yaw", 0.0), k)
	_aim(delta)


func _run_tick(cmds: Array) -> void:
	for e in cmds:
		var before: Dictionary = {}
		if e[1] == my_id() and e[0][0] in ["remove", "rmfloor", "delete"]:
			before = sim.inv.duplicate()
		var err := sim.apply(e[0])
		if e[1] == my_id() and e[0][0] in ["remove", "rmfloor", "delete"]:
			for k in sim.inv:
				if sim.inv[k] != before.get(k):
					_auto_slot(k)
		if e[1] == my_id():
			if err != "":
				ui.toast(err)
				sfx.play("error")
			else:
				if e[0][0] == "buy":
					_auto_slot(e[0][1])
				sfx.play({place = "place", remove = "remove", rmfloor = "remove", up = "upgrade", turn = "click", buy = "place", sell = "upgrade", border = "upgrade", cfg = "click", delete = "remove", move = "place", paste = "place"}[e[0][0]])
		if err == "" and e[0][0] == "place":
			_stand_on(Data.id_of(e[0][1]), e[0][2])
		elif err == "" and e[0][0] == "paste":
			for p in e[0][1]:
				_stand_on(p[0], p[2])
		elif err == "" and e[0][0] == "move":
			for q in e[0][1]:
				var c: Vector3i = e[0][4] + Sim.turned(q - e[0][3], posmod(e[0][5], 4))
				_stand_on(sim.grid[c].id if sim.grid.has(c) else "floor", c)
			if e[1] == my_id():
				tool.moved(e[0])
	if playing and not cmds.is_empty():
		_drop_empty()
		ui.refresh_hotbar()
		tool.refresh()
	sim.step()
	view.after_tick()


func my_id() -> int:
	return multiplayer.get_unique_id() if online else 1


func request(cmd: Array) -> void:
	if online and not is_host:
		net_request.rpc_id(1, cmd)
	else:
		pending.append([cmd, 1])


static func valid(c: Array) -> bool:
	## Never trust what arrives over the network.
	if c.is_empty() or not c[0] is String:
		return false
	match c[0]:
		"turn": return c.size() == 3 and c[1] is Vector3i and c[2] is int
		"place": return (c.size() == 4 or c.size() == 5 and c[4] is bool) and c[1] is String and c[2] is Vector3i and c[3] is int
		"remove", "rmfloor", "up": return c.size() == 2 and c[1] is Vector3i
		"buy", "sell": return c.size() == 3 and c[1] is String and c[2] is int and c[2] >= 1
		"cfg": return c.size() == 3 and c[1] is Vector3i and c[2] is int and c[2] >= -1 and c[2] < Data.item_ids.size()
		"border": return c.size() == 1
		"delete": return c.size() == 3 and _cells(c[1], c[2])
		"move": return c.size() == 6 and _cells(c[1], c[2]) and c[3] is Vector3i and c[4] is Vector3i and c[5] is int
		"paste":
			if c.size() != 2 or not c[1] is Array or c[1].size() > Sim.MAX_GROUP:
				return false
			for e in c[1]:
				if not (e is Array and e.size() == 6 and e[0] is String and e[1] is int and e[2] is Vector3i and e[3] is int and e[4] is int and e[5] is bool):
					return false
				if e[4] < -1 or e[4] >= Data.item_ids.size():
					return false
			return true
	return false


static func _cells(a: Variant, b: Variant) -> bool:
	if not a is Array or not b is Array or a.size() + b.size() > Sim.MAX_GROUP:
		return false
	return a.all(func(v: Variant) -> bool: return v is Vector3i) and b.all(func(v: Variant) -> bool: return v is Vector3i)


# ---------------------------------------------------------------- multiplayer

func host() -> String:
	if online:
		return ""
	var p := ENetMultiplayerPeer.new()
	if p.create_server(port, MAX_PLAYERS - 1) != OK:
		return "Could not open port %d. Is another copy of the game hosting?" % port
	multiplayer.multiplayer_peer = p
	online = true
	is_host = true
	peers = {1: settings.name}
	return ""


func join(ip: String) -> void:
	_close_net()
	settings.last_ip = ip
	apply_settings()
	var p := ENetMultiplayerPeer.new()
	if p.create_client(ip, port) != OK:
		ui.message("That address doesn't look right.")
		return
	multiplayer.multiplayer_peer = p
	online = true
	is_host = false
	ui.message("Joining...", false)


func _peer_left(id: int) -> void:
	if peers.has(id):
		ui.chat("", "%s left" % peers[id])
	peers.erase(id)
	ready_peers.erase(id)
	if avatars.has(id):
		avatars[id].queue_free()
		avatars.erase(id)
	if is_host and online:
		net_peers.rpc(peers)


@rpc("any_peer", "call_remote", "reliable", 1)
func net_hello(who: String, version: String) -> void:
	var id := multiplayer.get_remote_sender_id()
	if not is_host:
		return
	if version != VERSION:
		net_refuse.rpc_id(id, "Your game versions don't match. The host has %s and you have %s." % [VERSION, version])
		return
	peers[id] = who.strip_edges().left(20) if who.strip_edges() != "" else "Friend"
	net_state.rpc_id(id, _packed_state())
	ready_peers[id] = true
	net_peers.rpc(peers)
	ui.chat("", "%s joined" % peers[id])
	sfx.play("chat")


@rpc("authority", "call_remote", "reliable", 1)
func net_refuse(why: String) -> void:
	_kicked(why)


@rpc("any_peer", "call_remote", "reliable", 1)
func net_resync() -> void:
	var id := multiplayer.get_remote_sender_id()
	if is_host and ready_peers.has(id):
		net_state.rpc_id(id, _packed_state())


func _packed_state() -> PackedByteArray:
	var raw := var_to_bytes(sim.snapshot())
	var out := raw.compress(FileAccess.COMPRESSION_ZSTD)
	var head := PackedByteArray()
	head.resize(4)
	head.encode_u32(0, raw.size())
	return head + out


@rpc("authority", "call_remote", "reliable", 1)
func net_state(bytes: PackedByteArray) -> void:
	var s = bytes_to_var(bytes.slice(4).decompress(bytes.decode_u32(0), FileAccess.COMPRESSION_ZSTD))
	inbox.clear()
	if playing:
		sim.restore(s)
		view.show_sim(sim)
		_drop_empty()
		ui.refresh_hotbar()
		tool.refresh()
		return
	sim = Sim.new()
	sim.restore(s)
	_enter()
	_set_hotbar(settings.join_hotbar if not settings.join_hotbar.is_empty() else HOTBAR)


@rpc("authority", "call_remote", "reliable", 1)
func net_tick(n: int, cmds: Array, chk: int) -> void:
	if playing:
		inbox.append([n, cmds, chk])


@rpc("any_peer", "call_remote", "reliable", 1)
func net_request(cmd: Array) -> void:
	var id := multiplayer.get_remote_sender_id()
	if is_host and ready_peers.has(id) and valid(cmd) and pending.size() < 2000:
		pending.append([cmd, id])


@rpc("authority", "call_remote", "reliable", 1)
func net_peers(list: Dictionary) -> void:
	peers = list


@rpc("any_peer", "call_remote", "unreliable_ordered", 2)
func net_player(pos: Vector3, yaw: float, _pitch: float) -> void:
	var id := multiplayer.get_remote_sender_id()
	if not peers.has(id) or not pos.is_finite():
		return
	if not avatars.has(id):
		var a := Player.avatar(peers[id], COLORS[(peers.keys().find(id)) % COLORS.size()])
		a.position = pos
		add_child(a)
		avatars[id] = a
	avatars[id].set_meta("to", pos)
	avatars[id].set_meta("yaw", yaw)


@rpc("any_peer", "call_local", "reliable", 3)
func net_chat(text: String) -> void:
	var id := multiplayer.get_remote_sender_id()
	ui.chat(peers.get(id, "?") if online else str(settings.name), text.left(200))
	if id != my_id():
		sfx.play("chat")


# ---------------------------------------------------------------- building

func select(i: int) -> void:
	if i >= 0:
		tool.stop()
	slot_i = i
	var had := held
	held = hotbar[i] if i >= 0 else ""
	if held != had:
		manual = -1
	drag_last = null
	if held != "":
		ghost.mesh = Models.building(Data.id_of(held), Data.mk_of(held))
	ui.refresh_hotbar()


func give_hand(id: String) -> void:
	## Put a building in your hand. If it isn't in the hotbar yet it takes the free slot
	## furthest to the left, or the slot you are on when the hotbar is full.
	var i := hotbar.find(id)
	if i < 0:
		i = hotbar.find("")
		if i < 0:
			i = slot_i if slot_i >= 0 else 8
		hotbar[i] = id
	select(i)


func _drop_empty() -> void:
	## Things you have none of leave the hotbar.
	for i in 9:
		if hotbar[i] != "" and sim.count(hotbar[i]) == 0:
			hotbar[i] = ""
			if i == slot_i:
				select(i)


func _auto_slot(key: String) -> void:
	## New things go into the free hotbar slot furthest to the left, if there is one.
	if key in hotbar:
		return
	var i := hotbar.find("")
	if i >= 0:
		set_slot(i, key)


func set_slot(i: int, key: String) -> void:
	## Put something from the inventory in a hotbar slot. If it was in another slot, they swap.
	var was := hotbar.find(key) if key != "" else -1
	if was >= 0:
		hotbar[was] = hotbar[i]
	hotbar[i] = key
	select(slot_i)


func _overlaps(id: String, c: Vector3i, feet: Vector3) -> bool:
	## Would this building share space with someone standing at feet?
	var p := WorldView.to_world(c)
	var floor_tile: bool = Data.buildings[id].kind == Data.FLOOR
	var lo := p.y - (0.1 if floor_tile else 0.0)
	var hi := p.y + (0.0 if floor_tile else float(Data.buildings[id].h))
	return absf(feet.x - p.x) < 1.33 and absf(feet.z - p.z) < 1.33 and feet.y < hi - 0.02 and feet.y + 1.75 > lo + 0.02


func why_not(key: String, c: Vector3i, d: int) -> String:
	## Everything can_place checks, plus nobody standing in the way.
	var id := Data.id_of(key)
	var err := sim.can_place(key, c, d)
	if err != "" or sim.grid.has(c):
		return err
	return in_the_way(id, c)


func in_the_way(id: String, c: Vector3i) -> String:
	## Is somebody standing where this would go?
	if _overlaps(id, c, player.global_position) and not _low(id, c, player.global_position):
		return "You are standing there"
	for i in avatars:
		var at: Vector3 = avatars[i].get_meta("to", avatars[i].position)
		if _overlaps(id, c, at) and not _low(id, c, at):
			return "%s is standing there" % peers.get(i, "A friend")
	return ""


func _low(id: String, c: Vector3i, feet: Vector3) -> bool:
	## Conveyors are low enough to slide under someone's feet.
	return Data.buildings[id].kind == Data.BELT and feet.y > c.y * WorldView.STOREY - 0.3


func _stand_on(id: String, c: Vector3i) -> void:
	if playing and Data.buildings[id].kind == Data.BELT and _overlaps(id, c, player.global_position):
		player.global_position.y = c.y * WorldView.STOREY + float(Data.buildings[id].h) + 0.02


func _dir() -> int:
	## Which way the thing in your hand will face.
	if manual >= 0:
		return manual
	if held == "" or aim.is_empty():
		return player.facing()
	return sim.auto_dir(held, _target(), player.facing())


func _make_arrow() -> void:
	## A big arrow on the floor, drawn on top of everything, that shows where a building's front is.
	for layer in 2:
		var g := 0.13 if layer == 0 else 0.0
		var m := SurfaceTool.new()
		m.begin(Mesh.PRIMITIVE_TRIANGLES)
		var w := 0.27 + g
		var tip := -2.0 - g * 1.7
		var neck := -1.05 + g
		for v in [Vector3(-w, 0, .45 + g), Vector3(-w, 0, neck), Vector3(w, 0, neck), Vector3(-w, 0, .45 + g), Vector3(w, 0, neck), Vector3(w, 0, .45 + g),
			Vector3(-.75 - g * 2, 0, neck), Vector3(0, 0, tip), Vector3(.75 + g * 2, 0, neck)]:
			m.add_vertex(v)
		var mat := StandardMaterial3D.new()
		mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		mat.cull_mode = BaseMaterial3D.CULL_DISABLED
		mat.no_depth_test = true
		mat.render_priority = 10 + layer
		mat.albedo_color = Color("141a28") if layer == 0 else Color("ffd21f")
		var n := MeshInstance3D.new()
		n.mesh = m.commit()
		n.material_override = mat
		n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		arrow.add_child(n)
	arrow.visible = false
	add_child(arrow)


func _show_arrow(c: Vector3i, d: int, connected: bool) -> void:
	## Green when it leads into something that takes its items, yellow when it doesn't yet.
	arrow.visible = true
	var slide := (0.5 + 0.5 * sin(Time.get_ticks_msec() * 0.006)) * 0.18
	var f := Vector3(Sim.DV[d])
	var flat := WorldView.to_world(c) - player.cam.global_position
	flat.y = 0.0
	# 0 when it points away from or at the player, 1 when it points sideways.
	var side := smoothstep(0.25, 0.7, absf(flat.normalized().cross(f).y))
	arrow.position = WorldView.to_world(c) + Vector3(0, lerpf(0.66, 0.95, side), 0) + f * slide
	# Seen from the side it rolls towards the player, or it would be a thin line at eye level.
	var see := player.cam.global_position - arrow.position
	see = Vector3.UP.lerp((see - f * see.dot(f)).normalized() + Vector3.UP * 0.3, side)
	see = see.normalized() if see.length() > 0.01 else Vector3.UP
	arrow.basis = Basis(see.cross(-f), see, -f)
	arrow.get_child(1).material_override.albedo_color = Color("4dff6a") if connected else Color("ffd21f")


func _aim(delta: float) -> void:
	var free := ui.screen == ""
	player.active = free and not ui.typing()
	aim = {}
	if free:
		aim = view.pick(player.cam.global_position, -player.cam.global_basis.z, 60.0 if player.flying or tool.mode != tool.OFF else 14.0, 0 if tool.mode == tool.PICK else level)
	ghost.visible = false
	arrow.visible = false
	tool.update(player.active)
	if held != "" and not aim.is_empty():
		var c := _target()
		var d := _dir()
		var err := why_not(held, c, d)
		if err != "Already placed":
			ghost.visible = true
			ghost.position = WorldView.to_world(c) + Vector3(0, 0.02, 0)
			ghost.rotation.y = -d * PI / 2
			ghost.scale = Vector3.ONE * 1.01
			ghost_mat.albedo_color = Color(0.35, 1.0, 0.55, 0.45) if err == "" else Color(1.0, 0.3, 0.3, 0.4)
			if Data.buildings[Data.id_of(held)].kind in Sim.FACING:
				_show_arrow(c, d, sim.fits(sim._outputs(Data.id_of(held)), c, d))
	if tool.mode == tool.OFF and not aim.is_empty() and not ghost.visible and sim.grid.has(aim.hit) and sim.grid[aim.hit].kind in Sim.FACING:
		var b: Sim.B = sim.grid[aim.hit]
		_show_arrow(b.cell, b.dir, sim.feeds(b))
	if not player.active:
		drag_last = null
		return
	if Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT) and held != "" and drag_last != null:
		drag_time += delta
		var now = _floor_cell(drag_from.y)
		if drag_floor == null:
			drag_floor = now
		# Anything but a belt has to be held a moment, so a quick click only ever buys one.
		elif now != null and (drag_time > 0.2 or Data.buildings[Data.id_of(held)].kind == Data.BELT):
			_drag(drag_from + now - drag_floor)
	if Input.is_physical_key_pressed(KEY_X) and tool.mode == tool.OFF:
		remove_hold += delta
		if remove_hold > 0.4 and fmod(remove_hold, 0.12) < delta:
			_remove()
	else:
		remove_hold = 0.0
	ui.update_hud()


func _floor_cell(storey: int, reach := 14.0):
	## The square under the crosshair on this storey's floor, looking through buildings.
	## Dragging uses this, or each new building would push the aim on to the next square.
	var o: Vector3 = player.cam.global_position
	var r: Vector3 = -player.cam.global_basis.z
	if absf(r.y) < 0.001:
		return null
	var t := (storey * WorldView.STOREY - o.y) / r.y
	if t <= 0.0 or t > (60.0 if player.flying else reach):
		return null
	var p := o + r * t
	var c0 := WorldView.to_world(Vector3i.ZERO)
	return Vector3i(roundi((p.x - c0.x) / 2.0), storey, roundi((p.z - c0.z) / 2.0))


func _target() -> Vector3i:
	# Belts can be dropped on top of belts to change them.
	if sim.grid.has(aim.hit) and sim.grid[aim.hit].kind == Data.BELT and Data.buildings[Data.id_of(held)].kind == Data.BELT:
		return aim.hit
	return aim.target


func _place(c: Vector3i, d: int, forced := manual >= 0) -> void:
	var err := why_not(held, c, d)
	if err == "Already placed":
		return
	if err != "":
		ui.toast(err)
		sfx.play("error")
		return
	request(["place", held, c, d, forced])


func _drag(c: Vector3i) -> void:
	## Hold the mouse and sweep to lay a whole line. Belts follow your path.
	if c == drag_last or c.y != drag_last.y:
		return
	var is_belt: bool = Data.buildings[Data.id_of(held)].kind == Data.BELT
	var guard := 0
	while drag_last != c and guard < 40:
		guard += 1
		var dx: int = c.x - drag_last.x
		var dz: int = c.z - drag_last.z
		var d := (1 if dx > 0 else 3) if absi(dx) >= absi(dz) else (2 if dz > 0 else 0)
		if is_belt:
			var old: Sim.B = sim.grid.get(drag_last)
			if old == null or old.kind == Data.BELT:
				_place(drag_last, d, false)
		drag_last = drag_last + Sim.DV[d]
		if not sim.grid.has(drag_last) or (is_belt and sim.grid[drag_last].kind == Data.BELT):
			var face := d
			if not is_belt:
				face = manual if manual >= 0 else sim.auto_dir(held, drag_last, player.facing())
			elif not sim.grid.has(drag_last):
				# The end of the line turns into a Seller or machine beside it.
				face = sim.auto_dir(held, drag_last, d)
				if not sim.fits([-1], drag_last, face):
					face = d
			_place(drag_last, face, manual >= 0 and not is_belt)


func _remove() -> void:
	if aim.is_empty():
		return
	if sim.grid.has(aim.hit):
		request(["remove", aim.hit])
	elif aim.floor:
		request(["rmfloor", aim.hit])


func _unhandled_input(e: InputEvent) -> void:
	if not playing:
		return
	if e is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		player.look(e.relative)
	elif e is InputEventMouseButton and e.pressed and ui.screen == "" and not ui.typing():
		if tool.mode != tool.OFF:
			if e.button_index == MOUSE_BUTTON_LEFT:
				tool.click()
			elif e.button_index == MOUSE_BUTTON_RIGHT:
				tool.back()
			return
		match e.button_index:
			MOUSE_BUTTON_LEFT:
				if held != "" and not aim.is_empty():
					drag_last = _target()
					drag_from = drag_last
					drag_floor = _floor_cell(drag_from.y)
					drag_time = 0.0
					_place(drag_last, _dir())
				elif held == "":
					_open_aimed()
			MOUSE_BUTTON_RIGHT:
				var b: Sim.B = null if aim.is_empty() else sim.grid.get(aim.hit)
				var shift: bool = e.shift_pressed or Input.is_physical_key_pressed(KEY_SHIFT)
				if b != null and Data.buildings[b.id].up and b.mk < Data.MAX_MK and not shift:
					_upgrade_aimed()
				else:   # filters and belts have no upgrade, so they just open
					_open_aimed()
			MOUSE_BUTTON_WHEEL_UP:
				select(posmod(slot_i - 1, 9))
			MOUSE_BUTTON_WHEEL_DOWN:
				select((slot_i + 1) % 9)
	elif e is InputEventMouseButton and not e.pressed and e.button_index == MOUSE_BUTTON_LEFT:
		drag_last = null
	elif e is InputEventKey and e.pressed and not e.echo:
		_key(e.physical_keycode)


func _upgrade_aimed() -> void:
	if not aim.is_empty() and sim.grid.has(aim.hit):
		request(["up", aim.hit])


func _open_aimed() -> void:
	if not aim.is_empty() and sim.grid.has(aim.hit) and sim.grid[aim.hit].kind != Data.BLOCK:
		ui.open_machine(aim.hit)


func _key(k: int) -> void:
	if ui.typing():
		return
	if k == KEY_ESCAPE:
		if ui.screen != "":
			ui.open("")
		elif tool.mode != tool.OFF:
			tool.back()
		elif held != "":
			select(-1)
		else:
			ui.open("pause")
		return
	if ui.screen == "inv" and k >= KEY_1 and k <= KEY_9:
		ui.inv_to_slot(k - KEY_1)
		return
	if ui.screen in ["shop", "inv"] and k in [KEY_TAB, KEY_B, KEY_E, KEY_I]:
		var to := "inv" if k in [KEY_TAB, KEY_I] else "shop"
		ui.open("" if ui.screen == to else to)
		return
	if ui.screen != "":
		if (k in [KEY_E, KEY_TAB] and ui.screen == "machine") or (k == KEY_H and ui.screen == "help"):
			ui.open("")
		return
	if tool.key(k):
		return
	match k:
		KEY_G:
			if tool.mode == tool.OFF:
				tool.start()
			else:
				tool.stop()
		KEY_V: tool.paste()
		KEY_L:
			settings.waits = not settings.waits
			view.show_waits = settings.waits
			apply_settings()
			ui.toast("Showing what machines wait for" if settings.waits else "Hiding what machines wait for")
		KEY_E, KEY_B: ui.open("shop")
		KEY_TAB, KEY_I: ui.open("inv")
		KEY_H: ui.open("help")
		KEY_F: player.set_flying(not player.flying)
		KEY_SPACE: player.jump_pressed()
		KEY_R:
			if held != "" and not Input.is_key_pressed(KEY_SHIFT):
				manual = (_dir() + 1) % 4
			elif not aim.is_empty() and sim.grid.has(aim.hit):
				request(["turn", aim.hit, sim.grid[aim.hit].dir + 1])
		KEY_X: _remove()
		KEY_U:
			_upgrade_aimed()
		KEY_Q:
			if not aim.is_empty() and sim.grid.has(aim.hit):
				var b: Sim.B = sim.grid[aim.hit]
				var key := Data.key_of(b.id, b.mk)
				if sim.count(key) == 0:
					key = b.id
				if sim.count(key) > 0:
					give_hand(key)
				else:
					ui.toast("You have no %s left. The shop is on E" % Data.key_name(key))
		KEY_C:
			level = mini(level + 1, Data.MAX_LEVEL - 1)
			ui.toast("Building on storey %d" % (level + 1))
		KEY_Z:
			level = maxi(level - 1, 0)
			ui.toast("Building on storey %d" % (level + 1) if level > 0 else "Building where you point")
		KEY_T, KEY_ENTER: ui.start_chat()
		_:
			if k >= KEY_1 and k <= KEY_9:
				var i := k - KEY_1
				select(-1 if i == slot_i else i)
