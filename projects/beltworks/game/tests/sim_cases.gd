extends RefCounted

func V(x, y, z) -> Vector3i: return Vector3i(x, y, z)

func rich() -> Sim:
	var s := Sim.new()
	s.money = 1000000000000000000
	for id in Data.buildings: s.owned[id] = true
	s.border = 6
	return s

func put(s: Sim, id: String, x: int, z: int, d: int, y := 0) -> Sim.B:
	s.apply(["buy", id, 1])
	var e := s.apply(["place", id, V(x, y, z), d, true])
	if e != "": print("   place error: ", id, " ", e)
	return s.grid.get(V(x, y, z))

func lay(s: Sim, id: String, x: int, z: int, look := 0) -> Sim.B:
	## Place it the way a player does, without choosing a direction.
	s.apply(["buy", id, 1])
	s.apply(["place", id, V(x, 0, z), s.auto_dir(id, V(x, 0, z), look)])
	return s.grid.get(V(x, 0, z))

func groups(t) -> void:
	## Copying, moving and picking up many things at once.
	var s := rich()
	put(s, "gen_coal", 0, 1, 0); put(s, "splitter", 0, 0, 0); put(s, "belt1", 1, 0, 1); put(s, "belt1", 2, 0, 1)
	put(s, "booster", 1, 1, 0); put(s, "filter", 3, 0, 1); put(s, "smelter", 5, 5, 0)
	s.apply(["cfg", V(3, 0, 0), 2])
	s.apply(["buy", "floor", 1]); s.apply(["place", "floor", V(0, 1, 0), 0])
	for i in 60: s.step()
	while s.tick < 200 and s.grid[V(1, 0, 0)].items.is_empty(): s.step()
	var cells := [V(0, 0, 1), V(0, 0, 0), V(1, 0, 0), V(2, 0, 0), V(1, 0, 1), V(3, 0, 0)]
	var worth := func() -> int:
		var n := s.money
		for c in s.grid: n += s.grid[c].paid
		for k in s.inv: n += s.sell_value(k, s.count(k))
		return n + s.floors.size() * int(Data.buildings.floor.price)
	var w0: int = worth.call()
	var held: int = s.grid[V(1, 0, 0)].items.size() + s.grid[V(2, 0, 0)].items.size()
	var bad := s.checksum()
	t.ok(s.apply(["move", cells, [], V(0, 0, 0), V(5, 0, 5), 0]) != "" and s.checksum() == bad and s.grid.size() == 7, "a move into something changes nothing")
	t.ok(s.apply(["move", cells, [], V(0, 0, 0), V(9999, 0, 5), 0]) != "" and s.grid.size() == 7, "nor does a move outside the border")
	t.ok(s.apply(["move", cells, [V(0, 1, 0)], V(0, 0, 0), V(1, 0, 0), 1]) == "", "moving onto squares it is leaving works")
	# turned once: +x becomes +z, +z becomes -x
	var g: Sim.B = s.grid.get(V(0, 0, 0))
	t.ok(g != null and g.id == "gen_coal" and g.dir == 1 and g.boost == 25 and g.cell == V(0, 0, 0), "a moved generator turns and keeps its booster")
	t.ok(s.grid[V(1, 0, 3)].cfg == 2 and s.grid[V(1, 0, 3)].dir == 2 and s.floors.keys() == [V(1, 1, 0)], "filters keep their item, floors come along")
	t.ok(held > 0 and s.grid[V(1, 0, 1)].items.size() + s.grid[V(1, 0, 2)].items.size() == held, "items on the belts come along (%d)" % held)
	t.ok(worth.call() == w0, "moving is free")
	var made: int = g.made[0]
	for i in 60: s.step()
	t.ok(g.made[0] > made, "and it keeps working")
	for i in 3: s.apply(["move", s.grid.keys(), [], V(0, 0, 0), V(0, 0, 0), 1])
	t.ok(s.grid.has(V(5, 0, -5)) or s.grid.has(V(-5, 0, -5)) or s.grid.has(V(5, 0, 5)) or s.grid.has(V(-5, 0, 5)), "turning everything in place works")
	var list := [["smelter", 3, V(10, 0, 10), 2, 0, true], ["belt2", 1, V(10, 0, 9), 0, -1, false], ["floor", 1, V(10, 1, 10), 0, -1, false]]
	s.inv.clear()
	w0 = worth.call()
	var cost := s.paste_cost(list)
	t.ok(cost == Data.full_value("smelter#3") + int(Data.buildings.belt2.price) + int(Data.buildings.floor.price), "a copy costs its parts and upgrades")
	t.ok(s.apply(["paste", list]) == "" and s.grid[V(10, 0, 10)].mk == 3 and s.grid[V(10, 0, 10)].cfg == 0 and worth.call() == w0, "pasting builds it with its settings and loses no value")
	t.ok(s.apply(["paste", list]) != "" and worth.call() == w0, "pasting twice in the same place is refused")
	s.apply(["delete", [V(10, 0, 10), V(10, 0, 9), V(77, 0, 0)], [V(10, 1, 10)]])
	t.ok(s.inv == {"smelter#3": [1, 0], "belt2": [1, 0], "floor": [1, 0]} and s.paste_cost(list) == 0 and worth.call() == w0, "picking up a group puts all of it in the inventory")
	s.money = 0
	t.ok(s.apply(["paste", list]) == "" and s.inv.is_empty() and s.money == 0, "pasting uses the inventory before money")
	for e in list: e[2] += V(3, 0, 0)
	t.ok(s.apply(["paste", list]) != "" and not s.grid.has(V(13, 0, 10)), "with too little money nothing is built")
	var poor := Sim.new(); poor.new_game(); poor.money = 1000000000
	for q in [[["gen_raw_gold", 1, V(3, 0, 3), 0, -1, false]], [["nope", 1, V(3, 0, 3), 0, -1, false]], [["smelter", 99, V(3, 0, 3), 0, -1, false]], [["belt1", 3, V(3, 0, 3), 0, -1, false]], [["belt1", 1, V(3, 0, 3), 0, -1, false], ["belt1", 1, V(3, 0, 3), 0, -1, false]], []]:
		t.ok(poor.apply(["paste", q]) != "" and poor.grid.size() == 1, "won't paste %s" % [q])
	t.ok(poor.apply(["move", [V(0, 0, 0), V(0, 0, 0)], [], V(0, 0, 0), V(1, 0, 0), 0]) != "" and poor.grid.size() == 1, "won't move the same thing twice")
	# both players' copies agree after all this
	var s2 := Sim.new(); s2.restore(bytes_to_var(var_to_bytes(s.snapshot())))
	for i in 300: s.step(); s2.step()
	t.ok(s2.checksum() == s.checksum(), "a rearranged factory runs the same after loading")

func shortages(t) -> void:
	## Finding what a factory is short of.
	var W = load("res://scripts/watch.gd")
	var run := func(s: Sim, w, n: int) -> void:
		for i in n: s.step(); w.tick(s)
	var item := func(n: String) -> int: return Data.item_index[n]
	# one slow generator into a fast crusher and a smelter behind it
	var s := rich()
	put(s, "gen_raw_iron", 0, 3, 0); put(s, "crusher", 0, 2, 0); put(s, "smelter", 0, 1, 0); put(s, "seller", 0, 0, 0)
	for i in 5: s.apply(["up", V(0, 0, 2)]); s.apply(["up", V(0, 0, 1)])
	var w = W.new()
	run.call(s, w, 30)
	t.ok(w.shortages().is_empty(), "says nothing before it has watched for a while")
	var chk := s.checksum()
	w.tick(s); w.shortages()
	t.ok(s.checksum() == chk, "watching never changes the factory")
	run.call(s, w, 500)
	var l: Array = w.shortages()
	t.ok(l.size() == 2 and l[0][0] == item.call("raw_iron") and l[0][2] and "can't keep up" in l[0][3], "the slow generator is named first %s" % [l])
	t.ok(l.size() == 2 and not l[1][2] and "short too" in l[1][3], "what comes after it is short because of it")
	s.apply(["remove", V(0, 0, 2)]); put(s, "crusher", 0, 2, 0)
	for c in [[1, 3], [-1, 3], [0, 4]]: put(s, "booster", c[0], c[1], 0)
	run.call(s, w, 900)
	t.ok(not w.shortages().any(func(e): return e[0] == item.call("raw_iron")), "once the generator is fast enough it is off the list %s" % [w.shortages()])
	# two inputs, one of them missing
	for id in Data.recipes:
		var two: Array = Data.recipes[id].filter(func(r): return r.ins.size() == 2)
		if two.is_empty(): continue
		var r: Dictionary = two[0]
		s = rich()
		var b := put(s, id, 0, 0, 0)
		s.apply(["cfg", V(0, 0, 0), Data.recipes[id].find(r)])
		if s.missing(b) != r.ins: t.ok(false, "%s misses both" % id)
		b.buf[r.ins[0]] = 8
		if s.missing(b) != [r.ins[1]]: t.ok(false, "%s misses the second" % id)
		s.apply(["cfg", V(0, 0, 0), -1])
		var fits: int = Data.recipes[id].filter(func(q): return r.ins[0] in q.ins).size()
		if s.missing(b) != ([r.ins[1]] if fits == 1 else []): t.ok(false, "%s guesses only when it is sure" % id)
		b.out_t = r.out
		if s.missing(b) != [r.ins[1]]: t.ok(false, "%s goes by what it made last" % id)
		w = W.new(); run.call(s, w, 80)
		l = w.shortages()
		if l.size() != 1 or l[0][0] != r.ins[1] or not "Nothing makes it" in l[0][3]: t.ok(false, "%s shortage %s" % [id, l])
	t.ok(true, "machines with two inputs name the one that is missing")
	s.apply(["remove", V(0, 0, 0)]); run.call(s, w, 20)
	t.ok(w.at.is_empty() and w.shortages().is_empty(), "forgets machines that are gone")

func facing(t) -> void:
	var s := Sim.new()
	s.new_game()
	for d in 4:
		var c: Vector3i = -Sim.DV[d]
		for look in 4:
			if s.auto_dir("gen_coal", c, look) != d: t.ok(false, "gen beside seller, side %d look %d" % [d, look])
	lay(s, "gen_coal", 1, 0, 1)
	for i in 100: s.step()
	t.ok(s.total_earned >= 6, "a generator right next to the Seller earns money ($%d)" % s.total_earned)

	s = rich()
	var g := lay(s, "gen_raw_copper", 0, 5, 1)
	t.ok(g.dir == 1, "with nothing around it faces where you look")
	var cr := lay(s, "crusher", 0, 4, 1)
	t.ok(g.dir == 0, "an unconnected generator turns to a new machine")
	var sm := lay(s, "smelter", 1, 4, 2)
	t.ok(cr.dir == 1, "the crusher turns to the smelter")
	var se := lay(s, "seller", 1, 3)
	t.ok(sm.dir == 0 and se != null, "the smelter turns to the seller")
	for i in 400: s.step()
	t.ok(se.made.has(Data.item_index.copper_ingot), "generator, crusher, smelter, seller work with no conveyor %s" % [se.made])
	lay(s, "seller", -1, 5); lay(s, "belt1", 0, 6)
	t.ok(g.dir == 0 and cr.dir == 1 and sm.dir == 0, "connected things don't change when you build next to them")
	s.apply(["turn", V(0, 0, 5), 3])
	t.ok(g.dir == 3 and g.fixed, "you can force it to the other seller")
	s.apply(["turn", V(0, 0, 5), 2 + 4])
	t.ok(g.dir == 2, "and turn it again")
	s.apply(["turn", V(0, 0, 5), 1])
	lay(s, "seller", 0, 7)
	t.ok(g.dir == 1, "a direction you forced is never changed")
	t.ok(s.apply(["turn", V(1, 0, 3), 1]) != "" and s.apply(["turn", V(9, 0, 9), 1]) != "", "things without a front can't be turned")

	s = rich()
	g = lay(s, "gen_coal", 0, 5, 1)
	cr = lay(s, "crusher", 0, 4)
	t.ok(g.dir == 1, "a generator doesn't turn to a machine that can't use its item")
	var b := lay(s, "belt1", 1, 5, 3)
	t.ok(b.dir == 1 and g.dir == 1, "a conveyor leads away from the generator, not into it (%d)" % b.dir)
	var b2 := lay(s, "belt1", 2, 5, 0)
	t.ok(b2.dir == 1, "the next conveyor carries on the same way")
	lay(s, "seller", 2, 4)
	t.ok(b2.dir == 0, "the loose end of a line turns into a new seller")
	var p := lay(s, "belt1", 1, 6, 1)
	t.ok(p.dir == 1 and b.dir == 1, "lines laid side by side stay separate")
	s.apply(["buy", "belt2", 1]); s.apply(["place", "belt2", V(2, 0, 5), s.auto_dir("belt2", V(2, 0, 5), 3)])
	t.ok(b2.dir == 0 and b2.id == "belt2", "a better conveyor keeps the direction of the old one")
	var z := Sim.new()
	z.restore(bytes_to_var(var_to_bytes(s.snapshot())))
	t.ok(z.checksum() == s.checksum(), "directions are saved")
	var old: Dictionary = s.snapshot()
	for e in old.grid: e.resize(17)
	z = Sim.new(); z.restore(old)
	t.ok(z.grid.size() == s.grid.size(), "saves from before still load")

func run(t, _D) -> void:
	var missing := []
	for i in Data.item_ids.size():
		if Data.item_value[i] <= 0: missing.append(Data.item_ids[i])
	t.ok(missing.is_empty(), "every item has a value %s" % [missing])
	var price := func(n: String) -> int: return Data.item_value[Data.item_index[n]]
	t.ok(price.call("moon_base") == 19250000 and price.call("space_suit") == 5390000 and price.call("obsidium_dust") == 6668 and price.call("robot") == 51128, "sell prices match the video")
	t.ok(price.call("void_shard") == 1150000 and price.call("galaxy_shard") == 3080000 and price.call("charged_void") == 4620000 and price.call("galaxy_gem") == 13090000 and price.call("pocket_universe") == 231000000, "the top prices match the shop of the original")
	t.ok(Data.ITEM_DEFS.raw_obsidium[0] == "Ancient Debris" and Data.buildings.gen_raw_obsidium.name == "Netherite Generator" and Data.ITEM_DEFS.pulse_pearl[0] == "Echo Pearl" and Data.ITEM_DEFS.voltite[0] == "Redstone", "names match the shop of the original")
	var makeable := {}
	for id in Data.buildings:
		if Data.buildings[id].kind == Data.GEN: makeable[Data.buildings[id].item] = 1
	for _i in 20:
		for m in Data.recipes:
			for r in Data.recipes[m]:
				var all := true
				for q in r.ins:
					if not makeable.has(q): all = false
				if all: makeable[r.out] = 1
	t.ok(makeable.size() == Data.item_ids.size(), "every item can be made (%d/%d)" % [makeable.size(), Data.item_ids.size()])
	var gens := 0
	var recs := 0
	for id in Data.buildings:
		if Data.buildings[id].kind == Data.GEN: gens += 1
	for m in Data.recipes: recs += Data.recipes[m].size()
	print("   items %d, generators %d, machines %d, recipes %d" % [Data.item_ids.size(), gens, Data.recipes.size(), recs])
	for n in ["gold_ingot", "obsidium_core", "robot", "rocket", "warp_core", "moon_base", "time_machine", "pocket_universe"]:
		print("   %s = %s" % [n, Data.money(Data.item_value[Data.item_index[n]])])
	t.ok(Data.upgrade_cost("smelter", 4) == 36000000 and Data.upgrade_cost("assembler", 4) == 2250000000 and Data.upgrade_cost("seller", 5) == 2500000000, "upgrade prices match the video")

	# New game: coal line into the starting seller
	var s := Sim.new()
	s.new_game()
	t.ok(s.apply(["buy", "gen_raw_copper", 1]) != "" and s.apply(["place", "gen_raw_copper", V(3, 0, 3), 0]) != "", "copper is locked at the start")
	put(s, "gen_coal", 0, 4, 0)
	for z in [3, 2, 1]: put(s, "belt1", 0, z, 0)
	t.ok(s.money == 60, "start money spent correctly (%d)" % s.money)
	for i in 1200: s.step()
	t.ok(s.money > 125 and s.money < 150, "coal line earns about $40/min (%d after 2 min)" % s.money)
	t.ok(absi(s.per_minute() - 40) <= 5, "per minute readout (%d)" % s.per_minute())
	var m0 := s.money
	s.apply(["remove", V(0, 0, 4)])
	t.ok(s.money == m0 and s.inv == {"gen_coal": [1, 0]}, "picking up puts it in the inventory")
	s.apply(["sell", "gen_coal", 5])
	t.ok(s.money == m0 + 25 and s.inv.is_empty(), "selling from the inventory pays the price back")
	t.ok(s.apply(["place", "gen_coal", V(0, 0, 4), 0]) != "", "can't place what you don't have")

	facing(t)
	groups(t)
	shortages(t)

	# Inventory rules
	var iv := Sim.new()
	iv.new_game()
	iv.apply(["remove", V(0, 0, 0)])
	t.ok(iv.price_of("seller") == 2500 and iv.sell_value("seller", 1) == 0, "the free seller can't be turned into money")
	iv.apply(["sell", "seller", 1])
	t.ok(iv.money == 100 and iv.price_of("seller") == 0, "with no seller at all, the next one is free")
	iv.apply(["buy", "belt1", 100])
	t.ok(iv.money == 0 and iv.count("belt1") == 20, "buying 100 gets as many as you can afford")
	iv.apply(["buy", "gen_coal", 10]); iv.apply(["buy", "gen_coal", 10])
	t.ok(iv.count("gen_coal") == 1 and iv.sell_value("gen_coal", 1) == 0, "only one free generator, worth nothing")
	iv = rich()
	var cash0 := iv.money
	put(iv, "smelter", 0, 0, 0)
	iv.apply(["up", V(0, 0, 0)]); iv.apply(["up", V(0, 0, 0)])
	iv.apply(["remove", V(0, 0, 0)])
	t.ok(iv.inv == {"smelter#3": [1, 0]}, "an upgraded machine keeps its level in the inventory")
	iv.apply(["place", "smelter#3", V(1, 0, 0), 0])
	t.ok(iv.grid[V(1, 0, 0)].mk == 3 and iv.inv.is_empty(), "and when placed again")
	iv.apply(["remove", V(1, 0, 0)]); iv.apply(["sell", "smelter#3", 1])
	t.ok(iv.money == cash0, "selling it pays back the upgrades too")
	put(iv, "belt1", 0, 0, 0); iv.apply(["buy", "belt2", 1]); iv.apply(["place", "belt2", V(0, 0, 0), 1])
	t.ok(iv.inv == {"belt1": [1, 0]} and iv.grid[V(0, 0, 0)].id == "belt2", "a better belt swaps with the old one")
	iv.apply(["place", "belt2", V(0, 0, 0), 2])
	t.ok(iv.grid[V(0, 0, 0)].dir == 2 and iv.inv == {"belt1": [1, 0]}, "turning a belt costs nothing")
	for bad in [["place", "nope#9", V(3, 0, 3), 0], ["place", "smelter#99", V(3, 0, 3), 0], ["buy", "nope", 1], ["sell", "nope", 1], ["place", "", V(3, 0, 3), 0]]:
		t.ok(iv.apply(bad) != "", "refuses %s" % [bad])

	var early := Sim.new()
	early.new_game()
	put(early, "gen_coal", 0, 2, 0); put(early, "belt1", 0, 1, 0)
	var rates := []
	for i in 160:
		early.step()
		if i in [79, 109, 159]: rates.append(early.per_minute())
	t.ok(rates.all(func(r): return r >= 30 and r <= 65), "per minute is right within seconds %s" % [rates])

	# The Seller of the user's own farm in the original says $138.41B a minute, with a Mk 7 Fabricator and no booster
	var warp := rich()
	var fab := put(warp, "fabricator", 0, 0, 1); var shop := put(warp, "seller", 1, 0, 0)
	fab.mk = 7; shop.mk = 8
	for i in 6000:
		for n in ["star_crystal", "crown", "teleporter"]: fab.buf[Data.item_index[n]] = 8
		warp.step()
	t.ok(absi(shop.worth / 10 - 138410000000) < 500000000, "a Mk 7 Fabricator makes as many Warp Cores as in the original (%s a minute)" % Data.money(shop.worth / 10))

	# and their three Mk 4 Mega Builders on Moon Bases sell about $27B a minute there
	var moon := rich()
	var mega := put(moon, "mega_builder", 0, 0, 1); var stall := put(moon, "seller", 1, 0, 0)
	mega.mk = 4; stall.mk = 8
	for i in 6000:
		for n in ["robot", "rocket", "moon_glass", "space_suit"]: mega.buf[Data.item_index[n]] = 8
		moon.step()
	t.ok(absi(stall.worth * 3 / 10 - 27000000000) < 700000000, "three Mk 4 Mega Builders make as many Moon Bases as in the original (%s a minute)" % Data.money(stall.worth * 3 / 10))

	# and their Black Hole farm says $55.44B: one Void Generator, Mk 6 Charger, Mk 7 Fabricator, and two boosters at the generator
	var hole := rich()
	put(hole, "gen_void_shard", 0, 0, 2); put(hole, "booster", 1, 0, 0); put(hole, "booster", 0, -1, 0)
	put(hole, "charger", 0, 1, 2).mk = 6
	var last := put(hole, "fabricator", 0, 2, 1); var kiosk := put(hole, "seller", 1, 2, 0)
	last.mk = 7; kiosk.mk = 8
	for i in 6100:
		for n in ["star_crystal", "plasma"]: last.buf[Data.item_index[n]] = 8
		hole.step()
		if i == 99: kiosk.worth = 0
	t.ok(absi(kiosk.worth / 10 - 55440000000) < 400000000, "a Black Hole farm earns as much as in the original (%s a minute)" % Data.money(kiosk.worth / 10))

	# Each seller shows its own income
	var two := rich()
	put(two, "gen_coal", 0, 1, 0); put(two, "seller", 0, 0, 0)
	put(two, "gen_raw_iron", 5, 1, 0); put(two, "seller", 5, 0, 0); put(two, "seller", 9, 0, 0)
	for i in 5: two.step()
	t.ok(two.seller_per_minute(two.grid[V(0, 0, 0)]) == 0, "a seller that sold nothing yet makes nothing")
	for i in 600: two.step()
	var each := [0, 5, 9].map(func(x: int) -> int: return two.seller_per_minute(two.grid[V(x, 0, 0)]))
	t.ok(absi(each[0] - 40) <= 4 and absi(each[1] - 220) <= 22 and each[2] == 0, "each seller shows its own money per minute %s" % [each])
	t.ok(absi(each[0] + each[1] - two.per_minute()) <= 30, "together they match the total (%d)" % two.per_minute())
	two.apply(["remove", V(5, 0, 1)])
	for i in 320: two.step()
	t.ok(two.seller_per_minute(two.grid[V(5, 0, 0)]) == 0, "a seller that stops selling goes back to nothing")
	t.ok(Data.money(999999999999) == "$1T" and Data.money(999999999) == "$1B" and Data.money(1620000000) == "$1.62B" and Data.money(999990000) == "$999.99M", "money rounds up to the next unit")

	# Jam warnings: only for things that will never clear
	s = rich()
	put(s, "gen_raw_copper", 0, 5, 0); put(s, "gen_coal", 1, 4, 3); put(s, "belt1", 0, 4, 0); put(s, "belt1", 0, 3, 0); put(s, "crusher", 0, 2, 0); put(s, "belt1", 0, 1, 0); put(s, "seller", 0, 0, 0)
	for i in 600: s.step()
	var why := s.jam_reason(s.grid[V(0, 0, 3)])
	t.ok("Crusher can't use Coal" in why, "coal in front of a crusher is a jam (%s)" % why)
	t.ok(s.jam_reason(s.grid[V(0, 0, 4)]) == "" and s.jam_reason(s.grid[V(0, 0, 5)]) == "", "only the stuck spot is marked")
	s = rich()
	for x in range(-10, 11): put(s, "belt1", x, 5, 1); put(s, "gen_coal", x, 6, 0)
	put(s, "seller", 11, 5, 1)
	var false_alarms := 0
	for i in 900:
		s.step()
		for c0 in s.grid:
			if s.jam_reason(s.grid[c0]) != "": false_alarms += 1
	t.ok(false_alarms == 0, "a full but moving belt is not a jam (%d)" % false_alarms)
	s = rich()
	put(s, "gen_coal", 0, 2, 0); put(s, "belt1", 0, 1, 0)
	put(s, "gen_coal", 5, 2, 0); put(s, "splitter", 5, 1, 0)
	put(s, "gen_coal", 9, 2, 0); put(s, "lift", 9, 1, 0)
	for i in 300: s.step()
	t.ok(s.jam_reason(s.grid[V(0, 0, 1)]) != "" and s.jam_reason(s.grid[V(5, 0, 1)]) != "" and s.jam_reason(s.grid[V(9, 0, 1)]) != "", "belts, splitters and lifts leading nowhere are marked")

	# Full gold chain: raw > dust > ingot > plate, machine straight into machine
	s = rich()
	put(s, "gen_raw_gold", 0, 6, 0)
	put(s, "crusher", 0, 5, 0)
	put(s, "belt1", 0, 4, 0)
	put(s, "smelter", 0, 3, 0)
	put(s, "press", 0, 2, 0)
	put(s, "belt1", 0, 1, 0)
	var sel := put(s, "seller", 0, 0, 0)
	for i in 1200: s.step()
	t.ok(sel.made.keys() == [Data.item_index.gold_plate] and sel.made.values()[0] > 30, "gold chain sells plates %s" % sel.made)

	# Assembler, two inputs from the sides
	s = rich()
	put(s, "gen_diamond", -2, 0, 1)
	put(s, "belt1", -1, 0, 1)
	put(s, "gen_quartz", 4, 0, 3)
	put(s, "press", 3, 0, 3)
	put(s, "belt1", 2, 0, 3)
	var gc := put(s, "gem_cutter", -1, 0, 1)
	s.apply(["remove", V(-1, 0, 0)])
	gc = put(s, "gem_cutter", -1, 0, 1)
	var asm := put(s, "assembler", 0, 0, 0)
	put(s, "belt1", 1, 0, 3)
	sel = put(s, "seller", 0, -1, 0)
	for i in 900: s.step()
	t.ok(sel.made.keys() == [Data.item_index.laser] and sel.made.values()[0] > 15, "assembler makes lasers %s" % sel.made)

	# Splitter shares evenly
	s = rich()
	put(s, "gen_coal", 0, 3, 0)
	put(s, "belt1", 0, 2, 0)
	put(s, "splitter", 0, 1, 0)
	put(s, "belt1", 1, 1, 1); put(s, "belt1", -1, 1, 3); put(s, "belt1", 0, 0, 0)
	var a := put(s, "seller", 2, 1, 0); var b := put(s, "seller", -2, 1, 0); var c := put(s, "seller", 0, -1, 0)
	for i in 1230: s.step()
	var na: int = a.made.values()[0]; var nb: int = b.made.values()[0]; var nc: int = c.made.values()[0]
	t.ok(absi(na - nb) <= 1 and absi(nb - nc) <= 1 and na > 10, "splitter shares evenly (%d %d %d)" % [na, nb, nc])

	# Filter
	s = rich()
	put(s, "gen_coal", 0, 5, 0); put(s, "gen_raw_iron", 1, 4, 3)
	for z in [4, 3, 2]: put(s, "belt1", 0, z, 0)
	var f := put(s, "filter", 0, 1, 0)
	s.apply(["cfg", V(0, 0, 1), Data.item_index.coal])
	a = put(s, "seller", 0, 0, 0); b = put(s, "seller", 1, 1, 0); c = put(s, "seller", -1, 1, 0)
	for i in 900: s.step()
	t.ok(a.made.keys() == [Data.item_index.coal] and not b.made.has(Data.item_index.coal) and b.made.size() == 1 and c.made.size() == 1, "filter sorts items")

	# Lift up and dropper down
	s = rich()
	put(s, "gen_coal", 0, 3, 0)
	put(s, "lift", 0, 2, 0)
	put(s, "belt1", 0, 2, 0, 1); put(s, "belt1", 0, 1, 0, 1)
	put(s, "dropper", 0, 0, 0, 1)
	put(s, "belt1", 0, 0, 0)
	sel = put(s, "seller", 0, -1, 0)
	for i in 600: s.step()
	t.ok(sel.worth > 26, "lift and dropper carry items between storeys (%d)" % sel.worth)

	# Belt capacity per tier
	for tier in 6:
		s = rich()
		var bid := "belt%d" % (tier + 1)
		for z in range(1, 12): put(s, bid, 0, z, 0)
		sel = put(s, "seller", 0, 0, 0)
		for i in 600:
			for k in 8: s.give(s.grid[V(0, 0, 11)], 0, 4, 0, 0)
			s.step()
		var rate: float = float(sel.made[0]) / 60.0
		print("   %s: %.1f items/s" % [bid, rate])
		t.ok(rate > 3.0 * [1, 2, 4, 8, 16, 32][tier], "belt tier %d is about %dx" % [tier + 1, [1, 2, 4, 8, 16, 32][tier]])

	# Building height
	s = rich()
	s.apply(["buy", "wall", 2])
	t.ok(s.apply(["place", "wall", V(0, 9, 0), 0, true]) == "" and s.grid.has(V(0, 9, 0)), "you can build on storey 10")
	t.ok(s.apply(["place", "wall", V(0, 10, 0), 0, true]) != "" and not s.grid.has(V(0, 10, 0)), "but not on storey 11")

	# Booster and Mk bonus
	s = rich()
	var g := put(s, "crusher", 0, 1, 0); put(s, "seller", 0, 0, 0)
	put(s, "booster", 1, 1, 0)
	var ore: int = Data.item_index.raw_iron
	var dust: int = Data.item_index.iron_dust
	for i in 5: s.apply(["up", V(0, 0, 1)])
	for i in 600: g.buf[ore] = 8; s.step()
	t.ok(g.mk == 6 and g.boost == 25 and absi(g.made[dust] - 500) < 8, "Mk 6 + booster output (%d)" % g.made[dust])
	for i in 4: s.apply(["up", V(0, 0, 1)])
	g.made.clear(); g.boost = 0
	for i in 600: g.buf[ore] = 8; s.step()
	t.ok(g.mk == 8 and absi(g.made[dust] - 2400) < 15, "Mk 8 is 2567%% faster and makes 3 of everything (%d)" % g.made[dust])
	t.ok(s.apply(["up", V(0, 0, 1)]) != "", "Mk 8 is the highest")
	var till: Sim.B = s.grid[V(0, 0, 0)]
	for i in 9: s.apply(["up", V(0, 0, 0)])
	var before := s.money
	s.give(till, Data.item_index.coal, 1, 0, 0)
	t.ok(till.mk == 8 and s.money - before == 16 * Data.item_value[Data.item_index.coal], "a Mk 8 Seller pays 1500% more")
	put(s, "gen_coal", 5, 5, 0)
	t.ok(s.apply(["up", V(5, 0, 5)]) != "" and s.grid[V(5, 0, 5)].mk == 1, "generators have no levels")
	t.ok(s.apply(["paste", [["gen_coal", 2, V(6, 0, 5), 0, -1, false]]]) != "", "and an upgraded one can't be pasted")

	# Saves from when there were 10 levels, and levels for generators
	s = rich()
	put(s, "crusher", 0, 0, 0); put(s, "gen_coal", 1, 0, 0); put(s, "smelter", 2, 0, 0)
	s.apply(["up", V(2, 0, 0)])
	var was: Dictionary = s.snapshot()
	was.grid[0][3] = 10; was.grid[0][4] = 1000 * (1 + 4 + 40 + 500 + 9000 + 1000000 + 4000000 + 15000000 + 50000000 + 200000000)
	was.grid[1][3] = 3; was.grid[1][4] = 25 * (1 + 3 + 10)
	was.inv = {"press#9": [2, 1], "gen_coal#2": [1, 0], "gen_coal": [4, 0]}
	was.money = 5
	s = Sim.new(); s.restore(was)
	t.ok(s.grid[V(0, 0, 0)].mk == 8 and s.grid[V(1, 0, 0)].mk == 1 and s.grid[V(2, 0, 0)].mk == 2, "old levels come down to the new top")
	t.ok(s.money == 5 + 250000000000 + 325 + 2 * 12000 * 50000000 + 75, "and what they cost is paid back (%d)" % s.money)
	t.ok(s.grid[V(0, 0, 0)].paid == Data.full_value("crusher#8") and s.grid[V(1, 0, 0)].paid == 25 and s.inv == {"press#8": [2, 1], "gen_coal": [5, 0]}, "with nothing paid twice %s" % [s.inv])
	var once := s.money
	was = s.snapshot(); s = Sim.new(); s.restore(was)
	t.ok(s.money == once, "loading again pays nothing more")

	# Building plans stand still
	was = s.snapshot()
	for e in was.grid: e[18] = true
	s = Sim.new(); s.restore(was)
	for i in 100: s.step()
	t.ok(s.grid[V(1, 0, 0)].made.is_empty() and s.jam_reason(s.grid[V(1, 0, 0)]) == "" and s.snapshot().grid[0][18], "plans do nothing and stay plans")
	t.ok(Data.MK_SPEED == [100, 125, 167, 250, 333, 667, 1333, 2667] and Data.MK_BONUS == [0, 10, 20, 35, 50, 100, 150, 200], "level speeds and bonus items match the original game")
	for table in [Data.MK_SPEED, Data.MK_BONUS, Data.SELL_BONUS, Data.MK_COST, Data.MK_COLOR]:
		t.ok(table.size() == Data.MAX_MK, "every Mk has its numbers")
	var dear := true
	for bid in Data.buildings:
		for m in range(1, Data.MAX_MK + 1): dear = dear and Data.full_value(Data.key_of(bid, m)) > 0
	t.ok(dear and s.paste_cost(range(50).map(func(i: int) -> Array: return ["mega_builder", 8, V(i, 0, 0), 0, -1, false])) > 1000000000000000000, "huge prices never wrap around")

	# Save, load, and keep running identically
	s = rich()
	for x in range(-10, 11):
		put(s, "gen_raw_gold", x * 2, 8, 0); put(s, "crusher", x * 2, 7, 0); put(s, "smelter", x * 2, 6, 0); put(s, "belt3", x * 2, 5, 0)
	for x in range(-20, 41): put(s, "belt6", x, 4, 1)
	put(s, "splitter", 41, 4, 0); put(s, "belt1", 41, 3, 0); put(s, "belt4", 42, 4, 1); put(s, "seller", 43, 4, 1); put(s, "seller", 41, 2, 0)
	for i in 333: s.step()
	var bytes := var_to_bytes(s.snapshot())
	var s2 := Sim.new()
	s2.restore(bytes_to_var(bytes))
	t.ok(s2.checksum() == s.checksum(), "save and load keeps everything")
	for i in 1500:
		if i == 100:
			for q in [s, s2]: q.apply(["buy", "belt1", 3]); q.apply(["place", "belt1", V(0, 0, 10), 1]); q.apply(["remove", V(2, 0, 7)]); q.apply(["up", V(0, 0, 8)])
		s.step(); s2.step()
	t.ok(s2.checksum() == s.checksum(), "two copies stay identical for 1500 ticks (multiplayer)")

	# Speed with a very big factory
	s = rich()
	for z in range(-40, 40, 4):
		for x in range(-40, 40):
			put(s, "belt4", x, z, 1)
			if x % 2 == 0: put(s, "gen_coal", x, z + 1, 0)
		put(s, "seller", 40, z, 0)
	for i in 300: s.step()
	var t0 := Time.get_ticks_usec()
	for i in 100: s.step()
	var ms := (Time.get_ticks_usec() - t0) / 100000.0
	t.ok(ms < 35.0, "%d buildings take %.1f ms per step (10 steps/s)" % [s.grid.size(), ms])
