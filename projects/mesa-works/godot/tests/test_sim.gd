# Run with: godot --headless --path godot --script res://tests/test_sim.gd
extends SceneTree
const D = preload("res://scripts/data.gd")
const World = preload("res://scripts/world.gd")
const N := 0
const E := 1
const S := 2
const W := 3
var fails := 0
var checks := 0

func ok(v: bool, what: String) -> void:
	checks += 1
	if not v:
		fails += 1
		print("FAIL ", what)

func mk(rb := 0) -> World:
	var w := World.new()
	w.money = 1e15
	w.plate = 3
	w.rebirths = rb
	w.settings.autobuy = true
	return w

func put(w: World, t: String, x: int, y: int, z: int, d: int, r := "") -> World.Ent:
	var err := w.place(t, Vector3i(x, y, z), d, r)
	ok(err == "", "place %s %s" % [t, err])
	return w.at(Vector3i(x, y, z))

func run(w: World, s: float) -> void:
	for i in int(s * 30): w.step(1.0 / 30.0)

func _init() -> void:
	ok(D.SPEED[7] == 2500 and D.BONUS[7] == 200 and D.SELL[7] == 1500 and D.SPEED.size() == 10, "level 8 numbers")
	var w := mk()
	put(w, "miner_iron", 0, 0, 0, E); put(w, "belt", 1, 0, 0, E); put(w, "belt", 2, 0, 0, E); put(w, "seller", 3, 0, 0, N)
	run(w, 60); ok(w.run_total >= 28 and w.run_total <= 30, "basic line %s" % w.run_total)
	w = mk(); w.up = {"miner_iron": {"s": 10, "b": 10}, "smelter": {"s": 10, "b": 10}}
	put(w, "miner_iron", 0, 0, 0, E); put(w, "belt", 1, 0, 0, E); put(w, "belt", 2, 0, 0, E); put(w, "smelter", 3, 0, 0, E); put(w, "belt", 4, 0, 0, E); put(w, "seller", 5, 0, 0, N)
	run(w, 40); ok(w.income() > 560 and w.income() < 660, "max level throughput %s of 610" % w.income())
	w = mk(); w.up = {"miner_iron": {"s": 8, "b": 8}}
	put(w, "miner_iron", 0, 0, 0, E); put(w, "seller", 1, 0, 0, N); run(w, 100)
	ok(absf(w.run_total - 3900) < 12, "level 8 is 26x speed and 3x items %s" % w.run_total)
	w = mk(); put(w, "miner_iron", 0, 0, 0, E)
	for y in 4: put(w, "lift", 1, y, 0, E)
	put(w, "belt", 2, 3, 0, E); put(w, "dropper", 3, 3, 0, N); put(w, "belt", 3, 0, 0, E); put(w, "seller", 4, 0, 0, N)
	run(w, 60); ok(w.run_total >= 25, "lift and dropper %s" % w.run_total)
	w = mk()
	for t in ["smelter", "press", "forge", "assembler"]: w.up[t] = {"s": 4, "b": 1}
	put(w, "miner_iron", -5, 0, 0, E); put(w, "smelter", -4, 0, 0, E); put(w, "press", -3, 0, 0, E); put(w, "assembler", -2, 0, 0, E, "gear")
	put(w, "assembler", -1, 0, 0, E, "motor"); put(w, "seller", 0, 0, 0, N)
	put(w, "miner_copper", -1, 0, -3, S); put(w, "smelter", -1, 0, -2, S); put(w, "press", -1, 0, -1, S)
	put(w, "miner_iron", -3, 0, 2, E); put(w, "smelter", -2, 0, 2, E); put(w, "forge", -1, 0, 2, N); put(w, "miner_coal", 0, 0, 2, W); put(w, "belt", -1, 0, 1, N)
	run(w, 120); ok(w.stats.sold.get("motor", 0) > 5, "motor chain %s" % w.stats.sold)
	w = mk()
	put(w, "miner_iron", -2, 0, 0, E); put(w, "miner_copper", -1, 0, 1, N); put(w, "belt", -1, 0, 0, E); put(w, "sorter", 0, 0, 0, E, "iron_ore")
	var a := put(w, "belt", 1, 0, 0, E); var b := put(w, "belt", 0, 0, 1, S); run(w, 10)
	ok(a.items.size() > 0 and a.items.all(func(i): return i.t == "iron_ore"), "sorter front")
	ok(b.items.size() > 0 and b.items.all(func(i): return i.t == "copper_ore"), "sorter side")
	w = mk(); put(w, "miner_iron", -1, 0, 0, E); put(w, "splitter", 0, 0, 0, E)
	var outs := [put(w, "belt", 1, 0, 0, E), put(w, "belt", 0, 0, 1, S), put(w, "belt", 0, 0, -1, N)]
	run(w, 12); ok(outs.all(func(o): return o.items.size() > 0), "splitter")
	# belt levels: one item down 20 belts, then a full line, then lifts, corners, a loop and a mixed splitter
	var last := 1e9
	for l in range(1, 11):
		w = mk(); w.up = {"belt": {"s": l, "b": 1}}
		for x in 20: w.map[Vector3i(x, 0, 0)] = w.make("belt", Vector3i(x, 0, 0), E, "")
		w.map[Vector3i(20, 0, 0)] = w.make("seller", Vector3i(20, 0, 0), N, ""); w.dirty = true; w.step(0.0)
		w.push(w.at(Vector3i.ZERO), World.Item.new("iron_ore", 1), E)
		var t := 0
		while w.run_total == 0 and t < 600: w.step(1.0 / 30.0); t += 1
		var want := 20.0 / w.belt_speed(); ok(absf(t / 30.0 - want) <= 0.067 and t / 30.0 <= last, "belt level %d: %.2f s, want %.2f" % [l, t / 30.0, want]); last = t / 30.0
	ok(last <= 0.2, "level 10 belts are near instant: %.2f s for 20 belts" % last)
	for l in [1, 5, 10]:
		w = mk(); w.up = {"belt": {"s": l, "b": 1}}
		put(w, "miner_iron", 0, 0, 0, E)
		for y in 4: put(w, "lift", 1, y, 0, E)
		put(w, "belt", 2, 3, 0, E); put(w, "dropper", 3, 3, 0, N); put(w, "belt", 3, 0, 0, S); put(w, "belt", 3, 0, 1, W); put(w, "seller", 2, 0, 1, N)
		run(w, 60); ok(w.run_total >= 24, "lifts, corners and droppers at belt level %d: %s" % [l, w.run_total])
		w = mk(); w.up = {"belt": {"s": l, "b": 1}}
		var ring := [put(w, "belt", 0, 0, 0, E), put(w, "belt", 1, 0, 0, S), put(w, "belt", 1, 0, 1, W), put(w, "belt", 0, 0, 1, N)]
		w.step(0.0); w.push(ring[0], World.Item.new("coal", 1), E); run(w, 5)
		ok(ring.reduce(func(q, o): return q + o.items.size(), 0) == 1, "a loop keeps its item at belt level %d" % l)
		w = mk(); w.up = {"belt": {"s": l, "b": 1}, "miner_iron": {"s": 6, "b": 1}}
		put(w, "miner_iron", -1, 0, 0, E); put(w, "splitter", 0, 0, 0, E)
		var three := [put(w, "seller", 1, 0, 0, E), put(w, "seller", 0, 0, 1, S), put(w, "seller", 0, 0, -1, N)]
		run(w, 20); ok(three.all(func(o): return o.pop > w.run_total * 0.2), "splitter shares fairly at belt level %d: %s" % [l, three.map(func(o): return o.pop)])
		w = mk(); w.up = {"belt": {"s": l, "b": 1}}; put(w, "miner_iron", 0, 0, 0, E)
		var stuck := []
		for x in range(1, 5): stuck.append(put(w, "belt", x, 0, 0, E))
		run(w, 60); var gaps := true
		for o in stuck: for j in range(1, o.items.size()): gaps = gaps and o.items[j - 1].p - o.items[j].p >= D.GAP - 0.001
		ok(gaps and stuck[0].items.size() > 0, "a blocked line queues up neatly at belt level %d" % l)
	w = mk(); w.money = 1e12
	for i in 9: ok(w.upgrade("belt", "s"), "buy belt level %d" % (i + 2))
	ok(w.lvl("belt", "s") == 10 and not w.upgrade("belt", "s") and not w.upgrade("belt", "b"), "belts stop at level 10")
	w = mk(); a = put(w, "belt", 0, 0, 0, E); b = put(w, "belt", 1, 0, 0, E); var c := put(w, "seller", 2, 0, 0, N)
	var bp := World.blueprint([a, b, c]); var r := World.rotated(bp, 1)
	ok(r.map(func(q): return [q.x, q.z, q.d]) == [[0, 0, S], [0, 1, S], [0, 2, E]], "rotate"); ok(World.rotated(bp, 4) == bp, "rotate x4")
	ok(w.paste(r, Vector3i(5, 0, 5)).err == "" and w.map.size() == 6, "paste"); ok(w.paste(r, Vector3i(5, 0, 5)).err == "blocked", "paste blocked")
	ok(w.move([a, b, c], bp, Vector3i(1, 0, 0), 0) and w.at(Vector3i(3, 0, 0)) == c and w.at(Vector3i.ZERO) == null, "move")
	var had := w.count("belt"); ok(w.remove([a, b, c]) == 3 and w.count("belt") == had + 2, "mass delete")
	w.undo(); ok(w.at(Vector3i(3, 0, 0)) == c, "undo delete"); w.undo(); ok(w.at(Vector3i(2, 0, 0)) == c, "undo move"); w.undo(); ok(w.map.size() == 3, "undo paste")
	w = World.new(); ok(not w.buy("miner_gold", 1), "gold locked"); w.money = 1e6; w.place("miner_iron", Vector3i.ZERO, 0); w.sell_level = 5; w.plate = 2
	ok(w.rebirth() and w.map.is_empty() and w.sell_level == 1 and w.sell_mult() == 2.0 and w.plate == 2 and w.unlocked("miner_gold"), "rebirth")
	w = mk(5); w.bps = [{"name": "A", "parts": bp}]; put(w, "belt", 0, 0, 0, E); put(w, "assembler", 1, 0, 0, E, "circuit"); w.upgrade("belt", "s") if false else null
	var v := World.new(); ok(v.load_text(w.save_text()), "load"); ok(v.save_text() == w.save_text(), "save round trip"); ok(not v.load_text("nonsense"), "bad save refused")
	ok(D.money(6000) == "$6.00K" and D.money(1e6) == "$1.00M" and D.fmt(2.5) == "2.5", "number text %s %s" % [D.money(6000), D.money(1e6)])
	# hotbar: used up parts leave, new ones take the first free slot from the left
	w = World.new(); w.money = 1e6; w.tidy_hotbar()
	ok(w.hotbar.slice(0, 4) == ["miner_iron", "belt", "seller", ""], "starting hotbar")
	w.inv.miner_iron = 0; ok(w.tidy_hotbar() and w.hotbar.slice(0, 3) == ["", "belt", "seller"], "used up part leaves, others stay put")
	w.buy("smelter", 1); w.tidy_hotbar(); ok(w.hotbar[0] == "smelter", "new part takes the first free slot")
	w.buy("miner_iron", 1); w.tidy_hotbar(); ok(w.hotbar[3] == "miner_iron" and w.hotbar.count("miner_iron") == 1, "old slot is not remembered")
	w.set_slot(0, "belt"); ok(w.hotbar.slice(0, 4) == ["belt", "smelter", "seller", "miner_iron"], "moving to a taken slot trades places")
	w.inv.belt = 0; w.tidy_hotbar("belt"); ok(w.hotbar[0] == "belt", "part in hand stays"); ok(not w.tidy_hotbar("belt"), "nothing to change")
	for t in D.PARTS: w.give(t, 1)
	w.tidy_hotbar(); ok(not w.hotbar.has("") and w.hotbar.size() == 9, "full hotbar"); w.sell_back(w.hotbar[4]); w.tidy_hotbar(); ok(w.hotbar[4] != "" , "a freed slot gets a waiting part")
	var Models = load("res://scripts/models.gd")
	for n in ["smelter", "belt", "item_gear", "item_robot", "island_14", "seller_spin"]:
		var tones := {}
		for i in Models.named(n).get_surface_count():
			for tone in Models.named(n).surface_get_arrays(i)[Mesh.ARRAY_COLOR]: tones[tone.to_rgba32()] = true
		ok(tones.size() >= 3, "colors came through for " + n)
	for t in D.PARTS: ok(Models.model(t).body != null, "model for " + t)
	for i in D.ITEMS: ok(Models.item(i) != null, "model for item " + i)
	for q in D.PLATES: ok(Models.named("island_%d" % q.size) != null and Models.named("island_%d_water" % q.size) != null, "island for plate %d" % q.size)
	print("%d checks, %d failed" % [checks, fails])
	quit(1 if fails else 0)
