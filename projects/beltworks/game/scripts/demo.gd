class_name Demo extends RefCounted
## A ready-made factory: the background of the main menu, also used for test pictures.

static func build(s: Sim) -> void:
	s.money = 1000000000000000000
	for id in Data.buildings:
		s.owned[id] = true
	s.border = 2
	var put := func(id: String, x: int, z: int, d: int, mk := 1, y := 0) -> void:
		s.apply(["buy", id, 1])
		s.apply(["place", id, Vector3i(x, y, z), d, true])
		for i in mk - 1:
			s.apply(["up", Vector3i(x, y, z)])
	# Main belt running along z = 0 into the seller, with production lines feeding it.
	for x in range(-13, 11):
		put.call("belt3", x, 0, 1)
	put.call("seller", 11, 0, 1, 5)
	var ores := ["gen_raw_copper", "gen_raw_iron", "gen_raw_gold"]
	for i in 3:
		var x := -12 + i * 3
		put.call(ores[i], x, -5, 2, 2 + i)
		put.call("belt1", x, -4, 2)
		put.call("crusher", x, -3, 2, 1 + i)
		put.call("smelter", x, -2, 2, 2 + i)
		put.call("press", x, -1, 2, 2 + i)
	# Lasers
	put.call("gen_quartz", -3, -4, 2, 4)
	put.call("press", -3, -3, 2, 4)
	put.call("belt2", -3, -2, 1)
	put.call("gen_diamond", -1, -5, 2, 4)
	put.call("gem_cutter", -1, -4, 2, 4)
	put.call("belt2", -1, -3, 2)
	put.call("belt2", -1, -2, 3)
	put.call("assembler", -2, -2, 2, 4)
	put.call("belt2", -2, -1, 2)
	# Steel
	put.call("gen_coal", 2, -2, 1, 3)
	put.call("gen_raw_iron", 3, -5, 2, 3)
	put.call("crusher", 3, -4, 2, 3)
	put.call("smelter", 3, -3, 2, 3)
	put.call("alloy_furnace", 3, -2, 2, 4)
	put.call("press", 3, -1, 2, 4)
	# The other side of the belt
	put.call("gen_voltite", -10, 4, 0, 3)
	put.call("belt1", -10, 3, 0)
	put.call("splitter", -10, 2, 0)
	put.call("belt1", -10, 1, 0)
	put.call("belt1", -9, 2, 1)
	put.call("belt1", -8, 2, 0)
	put.call("belt1", -8, 1, 0)
	put.call("gen_emerald", -5, 3, 0, 5)
	put.call("gem_cutter", -5, 2, 0, 5)
	put.call("belt2", -5, 1, 0)
	put.call("gen_amethyst", -2, 3, 0, 6)
	put.call("gem_cutter", -2, 2, 0, 6)
	put.call("belt2", -2, 1, 0)
	put.call("booster", -1, 3, 0)
	put.call("fabricator", 2, 1, 0, 5)
	put.call("charger", 4, 1, 0, 4)
	put.call("mixer", 6, 1, 0, 4)
	put.call("wire_mill", 8, 1, 0, 3)
	put.call("freezer", 4, 4, 0, 4)
	put.call("mega_builder", 7, 4, 0, 6)
	put.call("filter", 2, 4, 0)
	put.call("lift", 0, 4, 0)
	put.call("lamp", -13, 2, 0)
	put.call("lamp", 10, 2, 0)
