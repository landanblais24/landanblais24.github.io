extends SceneTree
## Takes test pictures. godot --path game -s tests/shots.gd -- <folder>
var out := ""

func snap(n: String) -> void:
	for i in 12: await process_frame
	root.get_texture().get_image().save_png(out + "/" + n + ".png")
	print("shot ", n)

func _initialize() -> void:
	out = OS.get_cmdline_user_args()[0]
	await process_frame
	var g = load("res://main.tscn").instantiate()
	root.add_child(g)
	for i in 40: await process_frame
	await snap("1_menu")
	g.slot = 99
	g.sim.money = 1620000000
	g.playing = true
	g._enter()
	g.player.set_flying(true)
	g.player.global_position = Vector3(22, 3.2, 9)
	g.player.yaw = 0.95; g.player.pitch = -0.16
	for i in 90: await process_frame
	await snap("2_factory")
	g.player.global_position = Vector3(-8, 1.6, -13)
	g.player.yaw = PI + 0.35; g.player.pitch = -0.1
	await snap("3_close")
	g.player.global_position = Vector3(10, 4.5, 14)
	g.player.yaw = 0.0; g.player.pitch = -0.5
	g.select(1)
	await snap("4_build")
	g.ui.open("shop"); await snap("5_shop")
	for t in g.ui.SHOP_LOOK:
		g.ui.shop_tab = t; g.ui.shop_pick = {"Generators": "gen_raw_obsidium", "Belts": "belt5", "Machines": "fabricator", "Sellers and tools": "booster", "Blocks": ""}[t]; g.ui.open("shop"); await snap("6_shop_" + t)
	g.ui.open_machine(Vector3i(-2, 0, -2)); await snap("7_machine")
	g.ui.open("help"); await snap("8_help")
	g.ui.open("")
	g.player.global_position = Vector3(0, 30, 26); g.player.pitch = -0.85; g.select(-1)
	await snap("9_top")
	print("fps ", Performance.get_monitor(Performance.TIME_FPS), " draws ", Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME))
	g.playing = false
	quit()
