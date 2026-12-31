extends Node
## All game content: items, recipes, buildings, prices. Tweak balance here.

enum { BELT, GEN, MACH, SELL, SPLIT, FILTER, LIFT, DROP, BOOST, BLOCK, FLOOR }

## Machines and sellers go up to Mk 8. Generators have no levels. Speed and bonus items match the original on every level. Mk 8: 2567% faster,
## 200% bonus items (3 of everything) and 1500% more money.
const MK_SPEED := [100, 125, 167, 250, 333, 667, 1333, 2667]      # percent
const MK_BONUS := [0, 10, 20, 35, 50, 100, 150, 200]   # percent extra items
const SELL_BONUS := [0, 10, 25, 50, 100, 300, 700, 1500]         # percent extra money
const MK_COST := [0, 4, 40, 500, 9000, 1000000, 4000000, 15000000]       # x base price
# What the levels that no longer exist used to cost, to pay them back when an older save is opened.
const OLD_MK_COST := [0, 4, 40, 500, 9000, 1000000, 4000000, 15000000, 50000000, 200000000]
const OLD_GEN_MK_COST := [0, 3, 10, 40, 200, 1000, 2500, 6000, 12000, 25000]
const MK_COLOR := [Color("f2994a"), Color("4cc38a"), Color("f5c542"), Color("3fd6e8"), Color("b56bff"), Color("ff4f79"),
	Color("4f8dff"), Color("fff6c8")]
const MAX_MK := 8
const BELT_SPEED := [1, 2, 4, 8, 8, 8]                # cells per second
const BELT_STACK := [1, 1, 1, 1, 2, 4]                # items per stack
const BORDER := [[17, 0], [25, 1500], [33, 40000], [49, 1000000], [65, 30000000], [81, 800000000], [97, 10000000000]]
const MAX_LEVEL := 10
const START_MONEY := 100

## id: [name, sell price, colour, shape]. Names and prices are the ones the original shop shows (recording of 2026-12-30).
## The ids keep their first names (voltite is Redstone, obsidium is Netherite, pulse is Echo) so that older saves still open.
const ITEM_DEFS := {
	coal = ["Coal", 2, "3a3f4a", "chunk"],
	raw_copper = ["Raw Copper", 4, "e08455", "chunk"],
	raw_iron = ["Raw Iron", 11, "d8b8a0", "chunk"],
	voltite = ["Redstone", 69, "ff3b3b", "gem"],
	raw_gold = ["Raw Gold", 116, "f7c531", "chunk"],
	quartz = ["Quartz", 385, "f4ece6", "gem"],
	diamond = ["Diamond", 847, "5fe8ee", "gem"],
	raw_obsidium = ["Ancient Debris", 1925, "6b4a55", "chunk"],
	emerald = ["Emerald", 4235, "2fd46b", "gem"],
	amethyst = ["Amethyst Shard", 10010, "a868f0", "gem"],
	pulse_shard = ["Echo Shard", 26950, "1c8fa8", "gem"],
	fallen_star = ["Fallen Star", 77000, "fff2a0", "star"],
	moon_rock = ["Moon Rock", 192500, "c4cad8", "chunk"],
	sun_shard = ["Sun Shard", 462000, "ff9a1f", "gem"],
	void_shard = ["Void Shard", 1150000, "4a1f8a", "gem"],
	galaxy_shard = ["Galaxy Shard", 3080000, "f06bd8", "gem"],
	copper_dust = ["Copper Dust", 12, "e08455", "dust"],
	iron_dust = ["Iron Dust", 36, "d9dde3", "dust"],
	gold_dust = ["Gold Dust", 389, "f7c531", "dust"],
	obsidium_dust = ["Debris Dust", 6668, "6b4a55", "dust"],
	pulse_dust = ["Echo Dust", 103180, "1c8fa8", "dust"],
	star_dust = ["Star Dust", 223300, "fff2a0", "dust"],
	moon_dust = ["Moon Dust", 585200, "c4cad8", "dust"],
	copper_ingot = ["Copper Ingot", 25, "e08455", "ingot"],
	iron_ingot = ["Iron Ingot", 76, "dfe4ea", "ingot"],
	gold_ingot = ["Gold Ingot", 701, "f7c531", "ingot"],
	obsidium_scrap = ["Netherite Scrap", 15246, "7a5560", "plate"],
	pulse_pearl = ["Echo Pearl", 254870, "25c4dd", "orb"],
	star_crystal = ["Star Crystal", 508200, "fff2a0", "gem"],
	moon_glass = ["Moon Glass", 1340000, "dfe8ff", "lens"],
	copper_plate = ["Copper Plate", 47, "e08455", "plate"],
	iron_plate = ["Iron Plate", 135, "dfe4ea", "plate"],
	gold_plate = ["Gold Plate", 1140, "f7c531", "plate"],
	quartz_lens = ["Quartz Lens", 1332, "e8f4ff", "lens"],
	steel_beam = ["Steel Beam", 527, "8b98a8", "beam"],
	copper_wire = ["Copper Wire", 76, "e08455", "coil"],
	gold_rod = ["Gold Rod", 1525, "f7c531", "rod"],
	steel = ["Steel", 258, "8b98a8", "ingot"],
	obsidium_ingot = ["Netherite Ingot", 45815, "4a3a4c", "ingot"],
	lantern = ["Lantern", 400, "ffb347", "lantern"],
	compass = ["Compass", 732, "ff5a4e", "dial"],
	clock = ["Clock", 3018, "f7c531", "dial"],
	spyglass = ["Spyglass", 4381, "e08455", "scope"],
	drill_bit = ["Diamond Drill Bit", 9779, "5fe8ee", "drill"],
	obsidium_core = ["Netherite Core", 109340, "7d5bd0", "core"],
	circuit = ["Circuit", 986, "2f9e5b", "circuit"],
	motor = ["Motor", 4774, "4a7fd0", "motor"],
	radio = ["Radio", 14522, "d0584a", "radio"],
	laser = ["Laser", 15323, "ff3b5c", "scope"],
	crown = ["Crown", 49819, "f7c531", "crown"],
	bomb = ["Bomb", 1155, "2d323c", "bomb"],
	battery = ["Battery", 539, "4cc38a", "battery"],
	rocket_fuel = ["Rocket Fuel", 231, "ff7a2f", "barrel"],
	plasma = ["Plasma", 3850000, "ff5ce0", "orb"],
	robot = ["Robot", 51128, "f2b84a", "robot"],
	jetpack = ["Jetpack", 449680, "d0584a", "jetpack"],
	satellite = ["Satellite", 631400, "4a7fd0", "satellite"],
	rocket = ["Rocket", 2710000, "f4f6fa", "rocket"],
	teleporter = ["Teleporter", 2670000, "8a5cf0", "portal"],
	warp_core = ["Warp Core", 13990000, "3fd6e8", "core"],
	phone = ["Phone", 12705, "3fa0e8", "phone"],
	car = ["Car", 20020, "e8483f", "car"],
	drone = ["Drone", 84700, "5a6475", "drone"],
	space_suit = ["Space Suit", 5390000, "f4f6fa", "robot"],
	fusion_reactor = ["Fusion Reactor", 9240000, "ff9a1f", "portal"],
	black_hole = ["Black Hole", 23100000, "14101f", "hole"],
	cut_diamond = ["Cut Diamond", 4435, "9af7fa", "cut"],
	cut_emerald = ["Cut Emerald", 23562, "5cf08f", "cut"],
	amethyst_prism = ["Amethyst Prism", 55440, "c79aff", "cut"],
	galaxy_gem = ["Galaxy Gem", 13090000, "ff9aea", "cut"],
	charged_battery = ["Charged Battery", 2002, "ffe14a", "battery"],
	charged_void = ["Charged Void", 4620000, "8a4aff", "orb"],
	hard_steel = ["Hard Steel", 1694, "a8d4f0", "beam"],
	frozen_sun = ["Frozen Sun", 1840000, "8fdcff", "orb"],
	moon_base = ["Moon Base", 19250000, "e4e9f4", "base"],
	time_machine = ["Time Machine", 61600000, "3fd6e8", "portal"],
	pocket_universe = ["Pocket Universe", 231000000, "b56bff", "universe"],
}

## machine: [[inputs], output, value multiplier over the sum of the inputs, only used for items with no price above]
const RECIPE_DEFS := {
	crusher = [
		[["raw_copper"], "copper_dust", 2.0], [["raw_iron"], "iron_dust", 2.0], [["raw_gold"], "gold_dust", 2.0],
		[["raw_obsidium"], "obsidium_dust", 2.0], [["pulse_shard"], "pulse_dust", 2.0], [["fallen_star"], "star_dust", 2.0],
		[["moon_rock"], "moon_dust", 2.0]],
	smelter = [
		[["copper_dust"], "copper_ingot", 3.0], [["iron_dust"], "iron_ingot", 3.0], [["gold_dust"], "gold_ingot", 3.033],
		[["obsidium_dust"], "obsidium_scrap", 3.0], [["pulse_dust"], "pulse_pearl", 3.0], [["star_dust"], "star_crystal", 3.0],
		[["moon_dust"], "moon_glass", 3.0]],
	press = [
		[["copper_ingot"], "copper_plate", 2.0], [["iron_ingot"], "iron_plate", 2.0], [["gold_ingot"], "gold_plate", 2.0],
		[["quartz"], "quartz_lens", 2.5], [["steel"], "steel_beam", 2.0]],
	wire_mill = [[["copper_ingot"], "copper_wire", 2.2], [["gold_ingot"], "gold_rod", 2.2]],
	alloy_furnace = [[["coal", "iron_ingot"], "steel", 3.0]],
	assembler = [
		[["gold_ingot", "obsidium_scrap"], "obsidium_ingot", 2.95], [["coal", "iron_plate"], "lantern", 2.5],
		[["voltite", "iron_plate"], "compass", 2.7], [["voltite", "gold_plate"], "clock", 2.7],
		[["copper_plate", "quartz_lens"], "spyglass", 2.7], [["diamond", "gold_plate"], "drill_bit", 2.7],
		[["diamond", "obsidium_ingot"], "obsidium_core", 2.95], [["voltite", "copper_wire"], "circuit", 2.8],
		[["copper_wire", "steel_beam"], "motor", 2.8], [["gold_rod", "circuit"], "radio", 2.8],
		[["quartz_lens", "cut_diamond"], "laser", 2.8], [["gold_plate", "cut_emerald"], "crown", 2.8],
		[["iron_plate", "rocket_fuel"], "bomb", 2.8], [["voltite", "copper_plate"], "battery", 2.8]],
	mixer = [[["coal", "voltite"], "rocket_fuel", 2.5], [["frozen_sun", "charged_battery"], "plasma", 2.5]],
	fabricator = [
		[["steel_beam", "circuit", "motor"], "robot", 3.5], [["obsidium_ingot", "motor", "laser"], "jetpack", 3.2],
		[["amethyst_prism", "radio", "robot"], "satellite", 3.2], [["steel_beam", "jetpack", "satellite"], "rocket", 3.2],
		[["obsidium_core", "amethyst_prism", "pulse_pearl"], "teleporter", 3.0], [["star_crystal", "crown", "teleporter"], "warp_core", 3.0],
		[["quartz_lens", "circuit", "charged_battery"], "phone", 3.5], [["motor", "rocket_fuel", "hard_steel"], "car", 3.5],
		[["motor", "laser", "charged_battery"], "drone", 3.5], [["jetpack", "moon_glass", "hard_steel"], "space_suit", 3.0],
		[["obsidium_core", "charged_battery", "plasma"], "fusion_reactor", 3.0], [["star_crystal", "charged_void", "plasma"], "black_hole", 3.0]],
	gem_cutter = [
		[["diamond"], "cut_diamond", 3.0], [["emerald"], "cut_emerald", 3.0],
		[["amethyst"], "amethyst_prism", 3.0], [["galaxy_shard"], "galaxy_gem", 3.0]],
	charger = [[["battery"], "charged_battery", 2.5], [["void_shard"], "charged_void", 3.0]],
	freezer = [[["steel_beam"], "hard_steel", 2.5], [["sun_shard"], "frozen_sun", 3.0]],
	mega_builder = [
		[["robot", "rocket", "moon_glass", "space_suit"], "moon_base", 4.0],
		[["clock", "warp_core", "charged_void", "fusion_reactor"], "time_machine", 4.0],
		[["galaxy_gem", "black_hole", "moon_base", "time_machine"], "pocket_universe", 5.0]],
}

var item_ids: Array[String] = []
var item_index := {}
var item_value: Array[int] = []
var item_color: Array[Color] = []
var recipes := {}        # machine -> [{ins:[int], out:int}]
var accepts := {}        # machine -> {item int: true}
var buildings := {}      # id -> def dictionary
var tabs := {}           # shop group -> [ids]


func _init() -> void:
	for id in ITEM_DEFS:
		item_index[id] = item_ids.size()
		item_ids.append(id)
		item_value.append(int(ITEM_DEFS[id][1]))
		item_color.append(Color(ITEM_DEFS[id][2]))
	_build_recipes()
	_build_buildings()


func _build_recipes() -> void:
	for m in RECIPE_DEFS:
		recipes[m] = []
		accepts[m] = {}
		for r in RECIPE_DEFS[m]:
			var ins: Array[int] = []
			for i in r[0]:
				ins.append(item_index[i])
				accepts[m][item_index[i]] = true
			recipes[m].append({ins = ins, out = item_index[r[1]], mult = r[2]})
	# Values depend on each other, so repeat until everything is priced.
	for _pass in 20:
		for m in recipes:
			for r in recipes[m]:
				if item_value[r.out] > 0:
					continue
				var total := 0
				for i in r.ins:
					if item_value[i] == 0:
						total = 0
						break
					total += item_value[i]
				if total > 0:
					item_value[r.out] = int(round(total * float(r.mult)))


func _add(tab: String, id: String, d: Dictionary) -> void:
	d.id = id
	if not d.has("h"):
		d.h = 2.5
	d.up = d.kind in [MACH, SELL]
	buildings[id] = d
	if not tabs.has(tab):
		tabs[tab] = []
	tabs[tab].append(id)


func _gen(tab: String, item: String, label: String, price: int, req: String) -> void:
	var it := item_index[item] as int
	_add(tab, "gen_" + item, {name = label + " Generator", kind = GEN, price = price, item = it, ticks = 30,
		req = ("gen_" + req) if req != "" else "", desc = "Makes %s worth %s" % [item_name(it), money(item_value[it])]})


func _mach(tab: String, id: String, label: String, price: int, ticks: float, desc: String) -> void:
	_add(tab, id, {name = label, kind = MACH, price = price, ticks = ticks, desc = desc})


func _belt(tab: String, id: String, label: String, price: int, tier: int, desc: String) -> void:
	_add(tab, id, {name = label, kind = BELT, price = price, tier = tier, desc = desc, h = 0.55})


func _build_buildings() -> void:
	# The shop shows each group in this order, six to a row.
	var a := "Generators"
	_gen(a, "coal", "Coal", 25, "")
	_gen(a, "raw_copper", "Copper", 400, "coal")
	_gen(a, "raw_iron", "Iron", 2500, "raw_copper")
	_gen(a, "voltite", "Redstone", 25000, "raw_iron")
	_gen(a, "raw_gold", "Gold", 500000, "voltite")
	_gen(a, "quartz", "Quartz", 5000000, "raw_gold")
	_gen(a, "diamond", "Diamond", 30000000, "quartz")
	_gen(a, "raw_obsidium", "Netherite", 150000000, "diamond")
	_gen(a, "emerald", "Emerald", 700000000, "raw_obsidium")
	_gen(a, "amethyst", "Amethyst", 3500000000, "emerald")
	_gen(a, "pulse_shard", "Echo", 18000000000, "amethyst")
	_gen(a, "fallen_star", "Star", 100000000000, "pulse_shard")
	_gen(a, "moon_rock", "Moon", 600000000000, "fallen_star")
	_gen(a, "sun_shard", "Sun", 3000000000000, "moon_rock")
	_gen(a, "void_shard", "Void", 15000000000000, "sun_shard")
	_gen(a, "galaxy_shard", "Galaxy", 80000000000000, "void_shard")
	var b := "Belts"
	_belt(b, "belt1", "Conveyor", 5, 0, "Carries items the way you look")
	_belt(b, "belt2", "Fast Conveyor", 250, 1, "Twice the speed, twice the items")
	_belt(b, "belt3", "Express Conveyor", 5000, 2, "Four times the speed, four times the items")
	_belt(b, "belt4", "Hyper Conveyor", 100000, 3, "Eight times the speed, eight times the items")
	_belt(b, "belt5", "Warp Conveyor", 2500000, 4, "16 times the speed, 16 times the items")
	_belt(b, "belt6", "Lightspeed Conveyor", 75000000, 5, "32 times the speed, 32 times the items")
	var c := "Machines"
	_mach(c, "crusher", "Crusher", 1000, 20, "Raw ore into dust, worth about twice as much")
	_mach(c, "smelter", "Smelter", 4000, 20, "Dust into ingots")
	_mach(c, "press", "Press", 12000, 20, "Ingots into plates")
	_mach(c, "wire_mill", "Wire Mill", 60000, 20, "Ingots into wire and rods")
	_mach(c, "mixer", "Mixer", 100000, 25, "Stirs two things together")
	_mach(c, "alloy_furnace", "Alloy Furnace", 150000, 25, "Melts two things together")
	_mach(c, "assembler", "Assembler", 250000, 30, "Builds products from two different inputs")
	_mach(c, "charger", "Charger", 1000000, 25, "Fills things with power")
	_mach(c, "fabricator", "Fabricator", 3000000, 32.35, "Builds the best products from three different inputs")
	_mach(c, "freezer", "Freezer", 5000000, 25, "Makes hot things ice cold")
	_mach(c, "gem_cutter", "Gem Cutter", 6000000, 25, "Cuts raw gems, worth about three times as much")
	_mach(c, "mega_builder", "Mega Builder", 2000000000, 70, "Builds giant things from four different inputs")
	var t := "Sellers and tools"
	_add(t, "seller", {name = "Seller", kind = SELL, price = 2500, desc = "Sells everything that rolls in"})
	_add(t, "splitter", {name = "Splitter", kind = SPLIT, price = 300, h = 1.0, desc = "Takes items from any side and shares them between all belts that lead away"})
	_add(t, "filter", {name = "Filter", kind = FILTER, price = 8000, h = 1.0, desc = "One kind of item goes ahead, the rest goes left and right"})
	_add(t, "lift", {name = "Lift", kind = LIFT, price = 3000, h = 3.0, desc = "Sends items straight up to the belt or machine above it"})
	_add(t, "dropper", {name = "Dropper", kind = DROP, price = 1500, h = 1.0, desc = "Drops items straight down onto whatever is below, even through floors"})
	_add(t, "booster", {name = "Booster", kind = BOOST, price = 400000, h = 2.0, desc = "Machines and generators touching it work 25% faster"})
	var d := "Blocks"
	_add(d, "floor", {name = "Floor", kind = FLOOR, price = 10, desc = "A platform for upper storeys. Press Z / C to change build height"})
	_add(d, "wall", {name = "Wall", kind = BLOCK, price = 10, h = 3.0, desc = "A solid wall block"})
	_add(d, "glass", {name = "Glass", kind = BLOCK, price = 20, h = 3.0, desc = "See-through wall block"})
	_add(d, "lamp", {name = "Lamp", kind = BLOCK, price = 50, h = 2.6, desc = "Lights up your factory"})


func item_name(i: int) -> String:
	return ITEM_DEFS[item_ids[i]][0]


func recipe_text(r: Dictionary) -> String:
	var parts: Array[String] = []
	for i in r.ins:
		parts.append(item_name(i))
	return " + ".join(parts) + "  >  " + item_name(r.out)


func upgrade_cost(id: String, mk: int) -> int:
	## Price to go from mk to mk + 1.
	return int(buildings[id].price) * int(MK_COST[mk])


func top_mk(id: String) -> int:
	return MAX_MK if buildings[id].up else 1


func lost_levels(id: String, mk: int) -> int:
	## What was paid for levels above the highest one there is now.
	var table: Array = OLD_GEN_MK_COST if buildings[id].kind == GEN else OLD_MK_COST
	var v := 0
	for m in range(top_mk(id), mini(mk, table.size())):
		v += int(buildings[id].price) * int(table[m])
	return v


# Things in the inventory are named "smelter", or "smelter#3" for a Mk 3 one.

func key_of(id: String, mk: int) -> String:
	return id if mk <= 1 else "%s#%d" % [id, mk]


func id_of(key: String) -> String:
	return key.get_slice("#", 0)


func mk_of(key: String) -> int:
	return clampi(int(key.get_slice("#", 1)), 1, top_mk(id_of(key))) if "#" in key else 1


func key_name(key: String) -> String:
	var mk := mk_of(key)
	return buildings[id_of(key)].name + (" Mk %d" % mk if mk > 1 else "")


func full_value(key: String) -> int:
	## Price plus every upgrade that went into it.
	var id := id_of(key)
	var v := int(buildings[id].price)
	for m in range(1, mk_of(key)):
		v += upgrade_cost(id, m)
	return v


func mk_text(id: String, mk: int) -> String:
	if buildings[id].kind == SELL:
		return "Sells for %d%% more" % SELL_BONUS[mk - 1]
	return "%d%% faster, %d%% bonus items" % [MK_SPEED[mk - 1] - 100, MK_BONUS[mk - 1]]


func money(v: int) -> String:
	if v < 1000000:
		var s := str(v)
		var out := ""
		while s.length() > 3:
			out = "," + s.right(3) + out
			s = s.left(s.length() - 3)
		return "$" + s + out
	var units := [[1000000000000000000, "Qi"], [1000000000000000, "Qa"], [1000000000000, "T"], [1000000000, "B"], [1000000, "M"]]
	for i in units.size():
		var u = units[i]
		if v >= u[0]:
			var t := "%.2f" % (float(v) / float(u[0]))
			if t == "1000.00" and i > 0:
				# 999.999B rounds up to the next unit.
				t = "1.00"
				u = units[i - 1]
			return "$" + t.rstrip("0").rstrip(".") + u[1]
	return "$" + str(v)
