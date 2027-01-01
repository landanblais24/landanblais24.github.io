# Plays the real game with simulated input. Uses its own save file, never yours.
# godot --path godot --windowed --position -4000,0 --resolution 1600x900 --script res://tests/play_test.gd -- <folder for pictures>
extends SceneTree
const D = preload("res://scripts/data.gd")
const World = preload("res://scripts/world.gd")
const Main = preload("res://scripts/main.gd")
const Prefs = preload("res://scripts/prefs.gd")
const PREFS := "user://play_test_settings.json"
const SAVE := "user://play_test.json"
var m
var dir := ""
var fails := 0
var real := 0

func ok(v: bool, what: String) -> void:
	print("ok   " if v else "FAIL ", what)
	if not v: fails += 1

func frames(n: int) -> void:
	for i in n: await process_frame

func spot(x: float, y: float, z: float) -> Vector2:
	return m.view.cam.unproject_position(Vector3(x + 0.5, y, z + 0.5))

func motion(p: Vector2, held := 0) -> void:
	var e := InputEventMouseMotion.new()
	e.position = p
	e.global_position = p
	e.button_mask = held
	root.push_input(e, true)

func button(p: Vector2, down: bool, b := MOUSE_BUTTON_LEFT) -> void:
	var e := InputEventMouseButton.new()
	e.position = p
	e.global_position = p
	e.button_index = b
	e.pressed = down
	root.push_input(e, true)

func drag(a: Vector2, b: Vector2, which := MOUSE_BUTTON_LEFT) -> void:
	motion(a)
	await frames(2)
	button(a, true, which)
	if a != b: motion(b, 1)
	await frames(2)
	button(b, false, which)
	await frames(2)

func key(k: int, ctrl := false) -> void:
	for down in [true, false]:
		var e := InputEventKey.new()
		e.physical_keycode = k
		e.keycode = k
		e.pressed = down
		e.ctrl_pressed = ctrl
		root.push_input(e, true)
	await frames(2)

func find_button(text: String) -> Button:
	for b in m.ui.find_children("*", "Button", true, false): if b.is_visible_in_tree() and b.text == text: return b
	return null

func press(text: String) -> void:
	var b := find_button(text); ok(b != null, "there is a %s button" % text)
	if b: var at := b.get_global_rect().get_center(); await drag(at, at); await frames(3)

func key_button(id: String) -> Button:
	for b in m.ui.menu_box.find_children("*", "Button", true, false): if b.get_meta("key", "") == id: return b
	return null

func slide(id: String, part: float) -> void:
	var r: Rect2 = m.ui.menu_box.find_child(id, true, false).get_global_rect()
	var y := r.get_center().y; await drag(Vector2(r.position.x + r.size.x * 0.5, y), Vector2(r.position.x + r.size.x * part, y))

func menus() -> void:
	var t0: float = m.w.time
	await key(KEY_ESCAPE); ok(m.ui.page == "pause", "Esc opens the menu"); await shot("14_pause")
	t0 = m.w.time; await frames(20); ok(m.w.time == t0, "the game is paused")
	await key(KEY_ESCAPE); ok(m.ui.page == "", "Esc again resumes"); await frames(20); ok(m.w.time > t0, "the game runs again")
	await key(KEY_ESCAPE); await press("Settings"); await shot("15_settings")
	await slide("sens", 0.98); ok(m.prefs.sens > 2.7, "sensitivity slider: %s" % m.prefs.sens)
	await slide("volume", 0.75); ok(absf(m.prefs.volume - 0.75) < 0.06, "volume slider: %s" % m.prefs.volume)
	# give the shop the T key, then take Inventory's key for it
	var at := func(id): m.ui.menu_box.find_child("keys", true, false).ensure_control_visible(key_button(id))
	for step in [[KEY_T, KEY_I], [KEY_I, KEY_T]]:
		at.call("shop"); await frames(3); var c := key_button("shop").get_global_rect().get_center(); await drag(c, c); await frames(3)
		ok(m.ui.waiting == "shop", "clicking a key waits for a new one"); await key(KEY_4); ok(m.prefs.keys.shop != KEY_4 and m.ui.note != "", "hotbar numbers can't be taken")
		await key(step[0]); ok(m.prefs.keys.shop == step[0] and m.prefs.keys.inv == step[1], "key changed, a used key trades places")
	await frames(3); await shot("16_keys")
	await press("Back"); ok(m.ui.page == "pause", "Back returns to the Esc menu"); await press("Resume")
	await key(KEY_I); ok(m.ui.tab == "shop" and m.ui.tab_btn.shop.text == "Shop  I", "the new key opens the shop: " + m.ui.tab_btn.shop.text); await key(KEY_I)
	await key(KEY_B); ok(m.ui.tab == "", "the old key does nothing")
	var y0: float = m.yaw; button(spot(0, 0, 0), true, MOUSE_BUTTON_RIGHT); await frames(1)
	var e := InputEventMouseMotion.new(); e.position = spot(0, 0, 0); e.relative = Vector2(50, 0); root.push_input(e, true); button(spot(0, 0, 0), false, MOUSE_BUTTON_RIGHT)
	ok(absf((y0 - m.yaw) - 50 * 0.006 * m.prefs.sens) < 0.001, "looking around uses the sensitivity")
	var again := Prefs.new(); ok(again.keys.shop == KEY_I and again.keys.inv == KEY_T and again.sens == m.prefs.sens and absf(again.volume - m.prefs.volume) < 0.001, "settings are saved")
	await key(KEY_ESCAPE); await press("Settings"); await press("Reset keys"); ok(m.prefs.keys.shop == KEY_B and m.prefs.keys.inv == KEY_I, "Reset keys"); m.prefs.volume = 0.0; m.prefs.sens = 1.0; await key(KEY_ESCAPE)
	# walking: Esc frees the mouse, Resume goes back to walking
	await press("Resume"); await key(KEY_F); await key(KEY_ESCAPE); ok(m.walking and m.ui.page == "pause" and Input.mouse_mode == Input.MOUSE_MODE_VISIBLE, "Esc while walking opens the menu")
	await press("Main menu"); ok(m.ui.page == "main" and not m.walking and not m.ui.root.visible, "back to the main menu"); await frames(20); await shot("17_menu_factory")
	var parts: int = m.w.map.size(); await press("Continue"); ok(m.w.map.size() == parts and m.ui.page == "", "Continue goes back to your factory")

func new_game() -> void:
	m.save(); await key(KEY_ESCAPE); await press("Main menu"); await press("New game"); ok(m.w.map.size() > 0, "New game asks first"); await shot("18_new_game")
	await press("Click again to start over"); await frames(5); m = current_scene
	if Main.save_path != SAVE: print("FAIL wrong save file, stopping"); quit(1); return
	while not m.ready_: await process_frame
	ok(m.ui.page == "" and m.w.map.is_empty() and m.w.rebirths == 0 and FileAccess.file_exists(SAVE + ".old"), "New game starts fresh and keeps the old save as a spare")

func shot(name_: String) -> void:
	await frames(3)
	await RenderingServer.frame_post_draw
	if dir != "": root.get_texture().get_image().save_png(dir + "/" + name_ + ".png")

func _init() -> void:
	# keep the window off the screen and deaf to the real mouse and keyboard
	root.mode = Window.MODE_WINDOWED
	root.unfocusable = true
	root.mouse_passthrough = true
	root.size = Vector2i(1600, 900)
	root.position = Vector2i(-6000, 0)
	var args := OS.get_cmdline_user_args()
	if args.size(): dir = args[0]
	_run.call_deferred()

func _run() -> void:
	# set after startup, because Godot connects the window itself on the first frame
	await frames(2)
	DisplayServer.window_set_input_event_callback(func(_e): real += 1)
	DisplayServer.window_set_window_event_callback(func(_e): pass)
	DirAccess.remove_absolute(SAVE)
	DirAccess.remove_absolute(PREFS); Main.save_path = SAVE; Prefs.path = PREFS
	m = load("res://main.tscn").instantiate()
	root.add_child(m)
	current_scene = m
	while not m.ready_: await process_frame
	m.prefs.volume = 0.0
	await frames(5)
	ok(m.ui.page == "main" and not m.ui.root.visible and find_button("Continue") == null, "the game opens on the main menu"); await shot("0_menu")
	await key(KEY_B); await key(KEY_1); ok(m.ui.tab == "" and m.tool == "none", "game keys do nothing in the menu")
	await press("Play"); ok(m.ui.page == "" and m.ui.root.visible, "Play starts the game"); await frames(5)
	await shot("1_start")
	# the opening, exactly as the tips say
	await key(KEY_1); await drag(spot(-4, 0, 0), spot(-4, 0, 0))
	await key(KEY_3); await drag(spot(2, 0, 0), spot(2, 0, 0))
	await frames(2); ok(m.w.hotbar[2] == "" and m.tool == "none", "placing the only Seller empties its slot and your hand")
	await key(KEY_2); await drag(spot(-3, 0, 0), spot(1, 0, 0))
	ok(m.w.map.size() == 7 and m.w.undo_stack.size() == 3, "placed miner, seller and a belt line: %d parts, %d undos" % [m.w.map.size(), m.w.undo_stack.size()])
	await shot("1b_hotbar")
	await key(KEY_ESCAPE)
	await drag(spot(-4, 0.6, 0), spot(-4, 0.6, 0))
	ok(m.ui.inspector.visible, "clicking a machine opens its panel")
	for i in 240: m.w.step(1.0 / 30.0)
	ok(m.w.run_total > 0, "it earns money: " + D.money(m.w.run_total))
	await shot("2_first_line")
	await key(KEY_ESCAPE); ok(not m.ui.inspector.visible, "Esc closes the panel")
	# belts: L shape, then undo
	await key(KEY_2); m.w.money = 5000.0; m.w.settings.autobuy = true
	await drag(spot(-3, 0, 3), spot(0, 0, 5))
	ok(m.w.map.size() == 13, "L shaped belt: %d parts" % m.w.map.size()); await key(KEY_Z, true); ok(m.w.map.size() == 7, "one undo removes the whole line")
	# select, copy, rotate, paste, delete, undo, move, blueprint
	await key(KEY_X); await drag(spot(-5, 0, -1), spot(3, 0, 1)); ok(m.view.selected.size() == 7, "drag selects 7")
	await key(KEY_C); await key(KEY_R); motion(spot(5, 0, 0)); await shot("3_paste"); motion(spot(0, 0, 2)); await shot("3_paste_blocked"); motion(spot(5, 0, 0)); await frames(2)
	await drag(spot(5, 0, 0), spot(5, 0, 0)); ok(m.w.map.size() == 14, "rotated copy pasted")
	await key(KEY_ESCAPE); await drag(spot(4, 0, -5), spot(6, 0, 5)); var n: int = m.view.selected.size()
	await key(KEY_DELETE); ok(m.w.map.size() == 14 - n and n == 7, "mass delete %d" % n); await key(KEY_Z, true); ok(m.w.map.size() == 14, "undo brings them back")
	await drag(spot(-5, 0, -1), spot(3, 0, 1)); m.act("savebp"); ok(m.w.bps.size() == 1, "blueprint saved")
	await key(KEY_M); await drag(spot(-1, 0, 4), spot(-1, 0, 4)); ok(m.w.at(Vector3i(-4, 0, 4)) != null and m.w.at(Vector3i(-4, 0, 0)) == null, "move")
	await key(KEY_ESCAPE); await drag(spot(-4, 0.6, 4), spot(-4, 0.6, 4), MOUSE_BUTTON_RIGHT); await frames(2); ok(not m.w.hotbar.has("") or m.w.hotbar.slice(0, m.w.hotbar.find("")).all(func(t): return m.w.count(t) > 0), "hotbar has only parts you own"); ok(m.w.map.size() == 13, "right click picks up")
	# real button click on the Shop tab
	var b: Button = m.ui.tab_btn.shop; await drag(b.get_global_rect().get_center(), b.get_global_rect().get_center()); ok(m.ui.tab == "shop", "clicking the Shop tab opens it")
	await frames(3); await shot("4_shop")
	for c in m.ui.SHOP:
		var tile: Button
		for q in m.ui.scroll.find_children("*", "Button", true, false): if q.get_meta("cat", "") == c[0]: tile = q
		var mid := tile.get_global_rect().get_center(); await drag(mid, mid); await frames(3)
		var inside: Array = D.PARTS.keys().filter(func(t): return D.PARTS[t].cat == c[0] and m.w.unlocked(t))
		ok(m.ui.shop_cat == c[0] and m.ui.l_title.text == c[1] and find_button("1 for " + D.money(D.PARTS[inside[0]].cost)) != null, "the %s tile opens its page" % c[1]); await shot("4_shop_" + c[0])
		await press("← Back"); ok(m.ui.shop_cat == "" and m.ui.tab == "shop", "Back returns to the shop's main screen")
	m.act("cat:Transport"); await frames(3); await key(KEY_ESCAPE); ok(m.ui.shop_cat == "" and m.ui.tab == "shop", "Esc goes back to the shop's main screen first")
	for t in ["assembler", "miner_iron", "seller"]:
		m.act("cat:" + D.PARTS[t].cat); await frames(3)
		var card: Control
		for c in m.ui.scroll.find_children("*", "PanelContainer", true, false): if c.get_meta("part", "") == t: card = c
		m.ui.scroll.ensure_control_visible(card); await frames(3)
		var at := card.get_global_rect().position + Vector2(40, 40); await drag(at, at); await frames(2)
		ok(m.ui.info == t and m.ui.info_box.visible, "clicking %s in the shop opens its window" % t); await shot("4_info_" + t)
	m.w.sell_level = 3; m.act("info:press"); await frames(3); ok(m.ui.sells_for("copper_wire") == D.money(14 * 2.25), "prices follow the seller level"); await shot("4_info_press"); m.w.sell_level = 1
	await key(KEY_ESCAPE); ok(m.ui.info == "" and m.ui.tab == "shop" and not m.ui.info_box.visible, "Esc closes only that window")
	await key(KEY_U); await frames(3); ok(m.ui.scroll.scroll_vertical == 0, "a new tab opens at the top"); await shot("5_upgrades")
	m.w.money = D.BELT_COST[0] + 50.0; m.act("up:belt:s"); ok(m.w.lvl("belt", "s") == 2 and m.w.money == 50.0, "belt upgrade bought"); m.w.up.erase("belt"); await key(KEY_N); await shot("6_rebirth"); await key(KEY_I); await shot("7_inventory"); await key(KEY_H); await shot("8_help"); await key(KEY_H)
	# rebirth and save
	m.w.money = 1e6; m.act("rebirth"); m.ui.show_tab("re"); m.act("rebirth"); ok(m.w.rebirths == 0, "rebirth asks first"); m.act("rebirth"); ok(m.w.rebirths == 1 and m.w.map.is_empty() and m.w.bps.size() == 1, "rebirth resets, keeps blueprint"); m.act("close")
	await showcase()
	await menus()
	m.save(); var v := World.new(); ok(v.load_text(FileAccess.get_file_as_string(SAVE)) and v.map.size() == m.w.map.size(), "save file loads back")
	await new_game()
	await stress()
	m.can_save = false
	for f in [SAVE, SAVE + ".old", PREFS]: DirAccess.remove_absolute(f)
	print("%d real mouse or keyboard events ignored, window at %s" % [real, root.position])
	print("DONE, %d failed" % fails)
	quit(1 if fails else 0)

func p(t: String, x: int, y: int, z: int, d: int, r := "") -> void:
	var err: String = m.w.place(t, Vector3i(x, y, z), d, r)
	if err != "": ok(false, "showcase %s %s" % [t, err])

func showcase() -> void:
	var w = m.w; w.fresh_run(); w.rebirths = 5; w.money = 1e13; w.plate = 1
	var mk := ["smelter", "smelter", "light", "smelter", "cutter", "smelter", "enricher", "fabricator"]; var ore := ["iron", "copper", "coal", "gold", "crystal", "titanium", "uranium", "void"]
	for i in 8:
		var x := -8 + i * 2
		p("miner_" + ore[i], x, 0, -6, 2); p("belt", x, 0, -5, 2); p("belt", x, 0, -4, 2); p(mk[i], x, 0, -3, 2); p("belt", x, 0, -2, 1); p("belt", x + 1, 0, -2, 1)
	p("seller", 8, 0, -2, 0)
	p("miner_iron", -8, 0, 3, 1); p("smelter", -7, 0, 3, 1); p("press", -6, 0, 3, 1); p("assembler", -5, 0, 3, 1, "gear")
	for y in 3: p("lift", -4, y, 3, 1)
	for x in range(-3, 2): p("belt", x, 2, 3, 1)
	p("dropper", 2, 2, 3, 1); p("belt", 2, 0, 3, 1); p("splitter", 3, 0, 3, 1); p("belt", 4, 0, 3, 1); p("seller", 5, 0, 3, 0); p("sorter", 3, 0, 4, 2, "gear"); p("seller", 3, 0, 5, 0); p("seller", 3, 0, 2, 0)
	p("miner_coal", -2, 0, 7, 0); p("forge", -2, 0, 6, 1); p("miner_iron", -4, 0, 6, 1); p("smelter", -3, 0, 6, 1); p("belt", -1, 0, 6, 1); p("seller", 0, 0, 6, 0)
	for y in 4: p("block", 6, y, 7, 0, "#e8672a"); p("glass", 7, y, 7, 0, "#3e8fb0")
	p("light", 6, 4, 7, 0, "#f2b632")
	for i in 900: w.step(1.0 / 30.0)
	ok(w.stats.sold.has("gear"), "gears go up the lift, down the dropper and get sold")
	m.dist = 21.0; m.target = Vector3.ZERO; m.ui.inspect(w.at(Vector3i(-5, 0, 3)))
	await shot("9_factory"); m.ui.inspect(null)
	w.up.belt = {"s": 10, "b": 1}
	var off := 0; var seen := 0
	for i in 60:
		w.step(1.0 / 30.0)
		for e in w.list: for it in e.items:
			for ahead in [0.0, 2.0, 5.0]:
				var at: Vector3 = m.view._item_pos(e, it, ahead); seen += 1
				var on = w.at(Vector3i((at - Vector3(0, 0.1, 0)).floor()))
				if on == null and not (at.x > 2 and at.x < 3 and at.z > 3 and at.z < 4): off += 1
	ok(seen > 0 and off == 0, "items on level 10 belts are always drawn on a belt: %d of %d off" % [off, seen]); await shot("9b_fast_belts"); w.up.erase("belt")
	m.act("walk"); m.me = Vector3(0.5, 0, 8.5); m.me_yaw = 0.35; m.me_pitch = -0.1; await frames(3); await shot("10_walk"); m.act("walk")
	var old := [m.pitch, m.dist]; m.dist = 46.0; m.pitch = 0.35; await shot("12_island"); m.pitch = -0.3; await shot("13_below"); m.pitch = old[0]; m.dist = old[1]
	ok(Input.mouse_mode == Input.MOUSE_MODE_VISIBLE, "mouse is free after walking")

func stress() -> void:
	var w = m.w; w.fresh_run(); w.plate = 6; w.money = 1e30; w.settings.autobuy = true
	for t in ["miner_iron", "smelter"]: w.up[t] = {"s": 10, "b": 10}
	var c := 0
	for z in range(-39, 39, 2):
		for k in 5:
			var x := -39 + k * 15
			var L := ["miner_iron", "belt", "belt", "smelter"]
			for i in 9: L.append("belt")
			L.append("seller")
			for i in L.size(): p(L[i], x + i, 0, z, 1); c += 1
	m.dist = 70.0
	for i in 300: w.step(1.0 / 30.0)
	var t0 := Time.get_ticks_usec()
	for i in 60: w.step(1.0 / 30.0)
	var step_ms := (Time.get_ticks_usec() - t0) / 60000.0
	t0 = Time.get_ticks_usec()
	for i in 30: m.view.draw(0.016, 0.0)
	var draw_ms := (Time.get_ticks_usec() - t0) / 30000.0
	DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_DISABLED)
	await frames(10); t0 = Time.get_ticks_usec(); await frames(120)
	print("speed: %d parts, factory step %.1f ms, draw %.1f ms, %d fps" % [c, step_ms, draw_ms, 120e6 / (Time.get_ticks_usec() - t0)])
	await shot("11_stress")
