extends Node
## Two real copies of the game talking to each other. Args: host | join
var g

func secs(t: float) -> void:
	await get_tree().create_timer(t).timeout

func _ready() -> void:
	var role: String = OS.get_cmdline_user_args()[1]
	await get_tree().process_frame
	g = load("res://main.tscn").instantiate()
	g.settings_file = "user://test_settings_%d.cfg" % OS.get_process_id()
	g.port = 24999
	get_tree().root.add_child(g)
	g.settings.name = "Hosty" if role == "host" else "Joiny"
	await secs(0.3)
	if role == "host":
		g.slot = 98
		g.sim = Sim.new(); Demo.build(g.sim); g._enter()
		print("host: ", g.host() if g.host() != "" else "open")
		var t := 0
		while g.peers.size() < 2 and t < 100: await secs(0.1); t += 1
		await secs(1.0)
		g.request(["buy", "belt1", 15]); await secs(.2)
		for i in 10:
			g.request(["place", "belt1", Vector3i(-10 + i, 0, 10), 1]); await secs(0.07)
	else:
		await secs(1.5)
		var real_save: String = g.settings.last_ip
		g.join("127.0.0.1")
		var t := 0
		while not g.playing and t < 100: await secs(0.1); t += 1
		print("join: playing=", g.playing, " buildings=", g.sim.grid.size())
		await secs(1.0)
		g.request(["buy", "gen_coal", 12]); await secs(.3)
		for i in 10:
			g.request(["place", "gen_coal", Vector3i(-10 + i, 0, 11), 0]); await secs(0.05)
		g.request(["up", Vector3i(-10, 0, 11)])
		g.request(["turn", Vector3i(-9, 0, 11), 3]); g.request(["turn", 4, 3]); g.request(["place", 5, "junk"]); g.request(["buy", "belt1", -5]); g.request(["sell", "x", "y"]); g.request(["place", "#", Vector3i.ZERO, 0])
		await secs(.6)
		g.request(["paste", [["crusher", 2, Vector3i(-10, 0, 14), 1, -1, false], ["belt1", 1, Vector3i(-9, 0, 14), 1, -1, true]]])
		g.request(["move", [Vector3i(-8, 0, 11), Vector3i(-7, 0, 11)], [], Vector3i(-8, 0, 11), Vector3i(-8, 0, 15), 1])
		g.request(["delete", [Vector3i(-6, 0, 11)], []])
		g.request(["paste", 5]); g.request(["paste", [["x"]]]); g.request(["move", [1], [], 2, 3, 4]); g.request(["delete", [Vector3i.ZERO], "x"])
		await secs(.6)
		print("join: pasted=", g.sim.grid.has(Vector3i(-9, 0, 14)), " moved=", g.sim.grid.has(Vector3i(-8, 0, 16)) and not g.sim.grid.has(Vector3i(-7, 0, 11)), " deleted=", not g.sim.grid.has(Vector3i(-6, 0, 11)))
		g.net_chat.rpc("hello from joiner")
		g.settings.last_ip = real_save
	# Compare both copies at one agreed tick.
	var goal := 900
	Engine.time_scale = 1.0
	while g.sim.tick < goal:
		await get_tree().process_frame
		if g.sim.tick >= 280: break
	while g.sim.tick % 20 != 0 or g.sim.tick < 300: await get_tree().process_frame
	var cs := []
	for k in 3:
		cs.append([g.sim.tick, g.sim.checksum()])
		var n: int = g.sim.tick + 20
		while g.sim.tick < n: await get_tree().process_frame
	print(role, " RESULT ", cs, " buildings=", g.sim.grid.size(), " coal_mk=", g.sim.grid[Vector3i(-10, 0, 11)].mk, " inv=", g.sim.inv, " avatars=", g.avatars.size(), " peers=", g.peers.values())
	if role == "join":
		g.leave(); await secs(0.3)
		print("join: back at menu=", not g.playing)
	else:
		await secs(1.5)
		print("host: after leaving peers=", g.peers.values(), " avatars=", g.avatars.size())
		g.playing = false
	DirAccess.remove_absolute(ProjectSettings.globalize_path(g.settings_file))
	get_tree().quit()
