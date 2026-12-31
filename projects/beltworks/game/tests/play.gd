extends Node
## Plays the start of the game with fake mouse and keyboard input.
var fails := 0
var g

func ok(c: bool, what: String) -> void:
	print(("PASS  " if c else "FAIL  ") + what)
	if not c: fails += 1

func wait(n: int) -> void:
	for i in n: await get_tree().process_frame

func secs(t: float) -> void:
	await get_tree().create_timer(t).timeout

func key(k: int, down := true) -> void:
	var e := InputEventKey.new()
	e.physical_keycode = k; e.keycode = k; e.pressed = down
	Input.parse_input_event(e)

func tap(k: int) -> void:
	key(k); await wait(2); key(k, false); await wait(2)

func mouse(b: int, down: bool) -> void:
	var e := InputEventMouseButton.new()
	e.button_index = b; e.pressed = down
	e.position = Vector2(800, 450)
	Input.parse_input_event(e)

func stock() -> void:
	for id in Data.buildings: g.sim.inv[id] = [200, 0]

func find_button(n: Node, text: String) -> Button:
	if n is Button and text in n.text and not n.is_queued_for_deletion(): return n
	for c in n.get_children():
		var r := find_button(c, text)
		if r != null: return r
	return null

func shop_card(id: String) -> Button:
	var grid: Node = g.ui.page.find_children("*", "GridContainer", true, false)[0]
	return grid.get_child(Data.tabs[g.ui.shop_tab].find(id))

func shop_clicks() -> void:
	## Click selects, hovering another card changes nothing, clicking again or Buy buys.
	var inv0: Dictionary = g.sim.inv.duplicate(true)
	var cash0: int = g.sim.money
	var bar0: Array = g.hotbar.duplicate()
	g.sim.money = 100000
	g.ui.shop_pick = ""; g.ui.shop_tab = "Belts"; g.ui.open("shop"); await wait(3)
	var n0: int = g.sim.count("belt1")
	var txt: RichTextLabel = g.ui.page.find_children("*", "RichTextLabel", true, false)[0]
	shop_card("belt1").pressed.emit(); await secs(.25)
	var said := txt.text
	ok(g.ui.shop_pick == "belt1" and g.sim.count("belt1") == n0 and Data.buildings.belt1.name in said, "first click in the shop only selects")
	shop_card("belt2").mouse_entered.emit(); await secs(.3)
	ok(txt.text == said, "pointing at something else keeps the selected text")
	shop_card("belt1").pressed.emit(); await secs(.25)
	ok(g.sim.count("belt1") == n0 + 1, "clicking it again buys 1")
	find_button(g.ui.page, "Buy 10 ").pressed.emit(); await secs(.25)
	ok(g.sim.count("belt1") == n0 + 11, "the Buy 10 button buys 10")
	g.sim.money = 0; await secs(.3)
	ok(find_button(g.ui.page, "Buy 1 ").disabled, "Buy is greyed out without money")
	g.sim.inv = inv0; g.sim.money = cash0; g.hotbar.assign(bar0)

func look_at_cell(x: int, z: int, y := 0.0) -> void:
	var d: Vector3 = Vector3(x * 2, y, z * 2) - g.player.cam.global_position
	g.player.yaw = atan2(-d.x, -d.z)
	g.player.pitch = atan2(d.y, Vector2(d.x, d.z).length())
	await secs(0.06)

func _ready() -> void:
	await get_tree().process_frame
	g = load("res://main.tscn").instantiate()
	g.settings_file = "user://test_settings_%d.cfg" % OS.get_process_id()
	get_tree().root.add_child(g)
	await wait(5)
	var seen := 0
	for i in 40:
		await secs(0.1)
		seen = maxi(seen, g.view.popups.get_child_count())
		if seen > 0: break
	g.delete_save(97)
	g.start_slot(97)
	await wait(2)
	ok(seen > 0 and g.view.popups.get_child_count() == 0, "menu money popups don't follow you into a game")
	await secs(0.4)
	ok(g.sim.grid.size() == 1 and g.sim.money == 100, "new factory starts with a seller and $100")
	g.player.global_position = Vector3(5, 0.1, 5)
	await tap(KEY_E); ok(g.ui.screen == "shop", "E opens the shop")
	g.request(["buy", "gen_coal", 1]); g.request(["buy", "belt1", 3]); await secs(.25)
	ok(g.sim.money == 60 and g.hotbar[0] == "gen_coal" and g.hotbar[1] == "belt1", "bought things land in the inventory and hotbar")
	await tap(KEY_E); ok(g.ui.screen == "", "E closes it")
	await tap(KEY_1)
	ok(g.held == "gen_coal", "key 1 picks the coal generator")
	await look_at_cell(0, 4)
	ok(g.aim.get("target") == Vector3i(0, 0, 4), "aim finds the right square %s" % g.aim)
	while g._dir() != 0: await tap(KEY_R)
	mouse(1, true); await wait(2); mouse(1, false); await secs(0.25)
	ok(g.sim.gens == 1, "click places it")
	await tap(KEY_2)
	await look_at_cell(0, 3)
	mouse(1, true); await wait(2)
	await look_at_cell(0, 2)
	await look_at_cell(0, 1)
	mouse(1, false); await secs(0.3)
	var good := true
	for z in [1, 2, 3]:
		var b = g.sim.grid.get(Vector3i(0, 0, z))
		if b == null or b.dir != 0: good = false
	ok(g.hotbar[0] == "" and g.hotbar[1] == "" and g.held == "" and not g.ghost.visible, "things you run out of leave the hotbar %s" % [g.hotbar])
	g.request(["buy", "belt1", 1]); await secs(.25)
	ok(g.hotbar[0] == "belt1" and g.hotbar[1] == "", "buying more puts it in the free slot furthest left, not its old one %s" % [g.hotbar])
	g.request(["sell", "belt1", 1]); await secs(.25)
	ok(good, "dragging lays a line of belts that follows the path")
	Engine.time_scale = 4.0
	await secs(16.0 )
	Engine.time_scale = 1.0
	ok(g.sim.total_earned > 0, "coal reaches the seller and earns money (%d)" % g.sim.total_earned)
	await tap(KEY_B); ok(g.ui.screen == "shop" and not g.player.active, "B opens the shop")
	for t in Data.tabs:
		g.ui.shop_tab = t; g.ui.open("shop"); await wait(3)
		for id in Data.tabs[t]: g.ui._shop_text(id)
	await shop_clicks()
	await tap(KEY_ESCAPE); ok(g.ui.screen == "", "Esc closes it")
	await look_at_cell(0, 4, 1.0)
	key(KEY_SHIFT); mouse(2, true); await wait(2); mouse(2, false); key(KEY_SHIFT, false); await wait(2)
	ok(g.ui.screen == "machine" and g.sim.gens == 1 and find_button(g.ui.page, "Upgrade to") == null, "Shift + right click opens the generator, which has no upgrade")
	await tap(KEY_E)
	var cell: Vector3i = g.sim.grid.keys().filter(func(c): return g.sim.grid[c].kind == Data.GEN)[0]
	var gen = g.sim.grid[cell]
	var old: int = g.sim.money
	g.sim.grid.erase(cell)
	g.sim.money = 100000
	g.request(["buy", "crusher", 1]); g.request(["place", "crusher", cell, 0, true]); await secs(.25)
	var made = g.sim.grid[cell]
	await look_at_cell(0, 4, 1.0)
	mouse(2, true); await wait(2); mouse(2, false); await secs(.25)
	ok(made.mk == 2 and g.ui.screen == "", "right click upgrades without opening anything (Mk %d)" % made.mk)
	g.request(["remove", cell]); await secs(.25)
	g.sim.inv.erase("crusher#2"); g._drop_empty(); g.sim.grid[cell] = gen; g.sim.events.append(["add", cell]); g.sim.money = old; await secs(.25)
	var m0: int = g.sim.money
	await look_at_cell(0, 4, 1.0)
	await tap(KEY_X); await secs(0.25)
	ok(g.sim.gens == 0 and g.sim.count("gen_coal") == 1, "X picks it up into the inventory")
	await tap(KEY_TAB); ok(g.ui.screen == "inv", "Tab opens the inventory")
	g.ui.inv_pick = "gen_coal"; g.ui.live.call()
	await tap(KEY_5)
	ok(g.hotbar[4] == "gen_coal" and g.hotbar[0] == "", "pressing 5 moves the picked thing to slot 5")
	# slowly drag it from the list to slot 8, like a person would
	var card := [Vector2.ZERO]
	var boxes := []
	var walk := func(n: Node, me: Callable) -> void:
		if n is Button and n.custom_minimum_size == Vector2(110, 124): card[0] = n.get_global_rect().get_center()
		if n is Button and n.custom_minimum_size == Vector2(84, 88): boxes.append(n.get_global_rect().get_center())
		for c in n.get_children(): me.call(c, me)
	walk.call(g.ui.page, walk)
	var vp := get_tree().root
	for st in [[card[0], 1], [card[0] + Vector2(15, 0), 0], [card[0] + Vector2(30, 5), 0], [boxes[7] - Vector2(9, 0), 0], [boxes[7], 0], [boxes[7], 2]]:
		var e: InputEventMouse = InputEventMouseMotion.new() if st[1] == 0 else InputEventMouseButton.new()
		e.position = st[0]; e.global_position = st[0]; e.button_mask = 0 if st[1] == 2 else 1
		if st[1] == 0: e.relative = Vector2(15, 0)
		else: e.button_index = 1; e.pressed = st[1] == 1
		vp.push_input(e, true); await secs(.15)
	ok(g.hotbar[7] == "gen_coal" and g.hotbar[4] == "", "dragging puts it in slot 8 %s" % [g.hotbar])
	m0 = g.sim.money
	g.ui.inv_pick = "gen_coal"; g.ui.live.call()
	find_button(g.ui.page, "Sell 1 for $25").pressed.emit(); await secs(.25)
	ok(g.sim.count("gen_coal") == 0 and g.sim.money >= m0 + 25, "selling from the inventory pays $25")
	await tap(KEY_E); ok(g.ui.screen == "shop", "E goes from inventory to shop")
	await tap(KEY_TAB); await tap(KEY_TAB); ok(g.ui.screen == "", "Tab closes the inventory")
	# movement
	g.select(-1)
	g.player.global_position = Vector3(6, 0.1, 5); g.player.yaw = PI / 2; g.player.pitch = 0
	await secs(0.2)
	key(KEY_W); await secs(1.3); key(KEY_W, false)
	ok(g.player.global_position.x < 2.0, "walks up onto and over the conveyor (x %.1f, y %.2f)" % [g.player.global_position.x, g.player.global_position.y])
	await tap(KEY_F); key(KEY_SPACE); await secs(1.0); key(KEY_SPACE, false)
	ok(g.player.flying and g.player.global_position.y > 4.0, "F flies, Space goes up (y %.1f)" % g.player.global_position.y)
	# building upstairs
	g.sim.money = 1000000
	stock()
	await tap(KEY_C)
	g.give_hand("floor")
	g.player.global_position = Vector3(8, 9, 12)
	await look_at_cell(2, 3, 3.0)
	mouse(1, true); await wait(2); mouse(1, false); await secs(0.25)
	ok(g.sim.floors.has(Vector3i(2, 1, 3)), "floors go on the second storey %s" % [g.sim.floors.keys()])
	await tap(KEY_Z)
	g.give_hand("belt1")
	await look_at_cell(2, 3, 3.0)
	mouse(1, true); await wait(2); mouse(1, false); await secs(0.25)
	ok(g.sim.grid.has(Vector3i(2, 1, 3)), "belts sit on upstairs floors")
	# facing by itself, forcing it, and the arrow
	g.level = 0
	g.player.set_flying(false); g.player.global_position = Vector3(5, .1, 5)
	g.request(["place", "seller", Vector3i(1, 0, 5), 0]); await secs(.25)
	g.give_hand("gen_coal"); await look_at_cell(2, 5); await wait(2)
	ok(g._dir() == 3 and g.arrow.visible and (-g.arrow.basis.z).distance_to(Vector3.LEFT) < .01 and "Goes into the Seller" in g.ui.info_l.text, "a generator beside the seller faces it, and says so (%s)" % g.ui.info_l.text)
	await tap(KEY_R); ok(g._dir() == 0 and "you set" in g.ui.info_l.text, "R forces another direction")
	mouse(1, true); await wait(2); mouse(1, false); await secs(.25)
	var gb = g.sim.grid.get(Vector3i(2, 0, 5))
	ok(gb != null and gb.dir == 0 and gb.fixed, "it is placed the way you forced it")
	await tap(KEY_ESCAPE); await look_at_cell(2, 5, 1.0)
	for i in 3:
		await tap(KEY_R); await secs(.2)
	ok(gb.dir == 3 and g.arrow.visible, "R with an empty hand turns what you look at (%d)" % gb.dir)
	g.request(["remove", Vector3i(2, 0, 5)]); g.request(["remove", Vector3i(1, 0, 5)]); await secs(.25)
	# typing in chat must not build
	g.level = 0
	g.player.set_flying(false); g.player.global_position = Vector3(5, .1, 5)
	g.give_hand("gen_coal"); await look_at_cell(1, 5)
	var n0: int = g.sim.grid.size()
	await tap(KEY_T); mouse(1, true); await wait(2); mouse(1, false); await secs(.25)
	ok(g.ui.typing() and g.sim.grid.size() == n0, "clicking while typing in chat builds nothing")
	await tap(KEY_ESCAPE)
	mouse(1, true); await wait(2); mouse(1, false); await secs(.25)
	ok(g.sim.grid.size() == n0 + 1, "clicking builds again after chat closes")
	# one click, even a slow one, buys exactly one, though the new building blocks the view
	for id in ["gen_coal", "wall", "press", "belt1"]:
		for hold in [0.1, 0.5]:
			g.request(["remove", Vector3i(1, 0, 5)]); await secs(.25)
			n0 = g.sim.grid.size()
			g.give_hand(id); await look_at_cell(1, 5)
			mouse(1, true); await secs(hold); mouse(1, false); await secs(.25)
			ok(g.sim.grid.size() == n0 + 1 and g.sim.grid.has(Vector3i(1, 0, 5)), "a %.1f s click buys one %s (%d)" % [hold, id, g.sim.grid.size() - n0])
	# holding and sweeping still lays a row of walls
	g.request(["remove", Vector3i(1, 0, 5)]); await secs(.25)
	n0 = g.sim.grid.size()
	g.give_hand("wall"); await look_at_cell(1, 5); mouse(1, true); await secs(.3)
	for x in [2, 3, 4]: await look_at_cell(x, 5)
	mouse(1, false); await secs(.25)
	ok(g.sim.grid.size() == n0 + 4, "sweeping lays a row of walls (%d)" % (g.sim.grid.size() - n0))
	for x in 4: g.request(["remove", Vector3i(x + 1, 0, 5)])
	await secs(.25)
	# nobody gets a wall built on them, but belts slide underfoot
	g.player.global_position = Vector3(12, .1, 8); g.give_hand("wall"); await secs(.1)
	g._place(Vector3i(6, 0, 4), 0); await secs(.25)
	ok(not g.sim.grid.has(Vector3i(6, 0, 4)), "can't build a wall on yourself")
	g.give_hand("belt1"); g._place(Vector3i(6, 0, 4), 0); await secs(.3)
	ok(g.sim.grid.has(Vector3i(6, 0, 4)) and g.player.global_position.y > .5 and absf(g.player.global_position.x - 12) < .1, "a conveyor under your feet lifts you (%s)" % g.player.global_position)
	# jam warning on screen
	g.request(["place", "gen_coal", Vector3i(-6, 0, 6), 0]); g.request(["place", "belt1", Vector3i(-6, 0, 5), 0]); g.request(["place", "crusher", Vector3i(-6, 0, 4), 0])
	Engine.time_scale = 4.0; await secs(9.0); Engine.time_scale = 1.0
	g.ui.update_hud()
	ok(g.view.jam_marks.has(Vector3i(-6, 0, 5)) and g.ui.jam_l.visible and "blocked" in g.ui.jam_l.text, "jam shows a ! and a count (%s)" % g.ui.jam_l.text)
	g.request(["remove", Vector3i(-6, 0, 4)]); g.request(["place", "seller", Vector3i(-6, 0, 4), 0]); await secs(1.5)
	ok(not g.view.jam_marks.has(Vector3i(-6, 0, 5)), "the ! goes away once it is fixed")
	# every kind of building can be placed, opened and upgraded without errors
	g.sim.money = 1000000000000000000
	stock()
	var x := -8
	var z := -8
	for id in Data.buildings:
		if Data.buildings[id].kind == Data.FLOOR: continue
		if Data.buildings[id].get("req", "") != "": g.sim.owned[Data.buildings[id].req] = true
		g.request(["place", id, Vector3i(x, 0, z), 0])
		g.request(["up", Vector3i(x, 0, z)])
		x += 2
		if x > 8: x = -8; z += 2
	await secs(0.4)
	for c in g.sim.grid.keys():
		if g.sim.grid[c].kind != Data.BLOCK:
			g.ui.open_machine(c); await wait(2)
	g.ui.open("")
	ok(g.sim.grid.size() > 38, "every building works (%d placed)" % g.sim.grid.size())
	g.hotbar[8] = "lamp"; g.player.set_flying(true); g.player.global_position = Vector3(3, 9, -4); g.player.yaw = 1.2
	g.save_game()
	var sum: int = g.sim.grid.size()
	var mon: int = g.sim.money
	g.leave(); await wait(3)
	g.start_slot(96); await wait(2)
	ok(g.hotbar[8] == "", "a new factory gets a fresh hotbar")
	g.playing = false; g.delete_save(96)
	g.start_slot(97); await wait(2)
	ok(g.sim.count("lamp") == 199 and g.sim.count("floor") == 200, "the inventory is saved (%d %d)" % [g.sim.count("lamp"), g.sim.count("floor")])
	ok(g.hotbar[8] == "lamp" and g.player.global_position.distance_to(Vector3(3, 9, -4)) < .5 and absf(g.player.yaw - 1.2) < .01 and g.player.flying, "hotbar and position are remembered")
	ok(g.sim.grid.size() == sum and absi(g.sim.money - mon) < 1000000000, "save, quit to menu and load again")
	# pretend the factory was closed for two hours, with $600 a minute coming in
	g.sim.ring.fill(10); g.sim.ring_n = 29
	var had: int = g.sim.money
	var rate: int = g.sim.per_minute()
	g.save_game(); g.playing = false
	var raw = g.load_save(97); raw.at -= 7200
	var f := FileAccess.open_compressed(g.save_path(97), FileAccess.WRITE, FileAccess.COMPRESSION_ZSTD); f.store_var(raw); f.close()
	g.start_slot(97)
	var got: int = g.sim.money - had
	ok(rate > 0 and absi(got - rate * 120) <= rate, "the factory earns while the game is closed ($%d in 2 h at $%d a minute)" % [got, rate])
	raw.at += 999999; f = FileAccess.open_compressed(g.save_path(97), FileAccess.WRITE, FileAccess.COMPRESSION_ZSTD); f.store_var(raw); f.close()
	g.start_slot(97)
	ok(g.sim.money == had, "a clock set backwards never takes money away")
	g.playing = false
	g.delete_save(97)
	DirAccess.remove_absolute(ProjectSettings.globalize_path(g.settings_file))
	print("FAILURES: ", fails)
	get_tree().quit(fails)
