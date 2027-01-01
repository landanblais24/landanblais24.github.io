# All game numbers live here. Change these to rebalance the game.
extends RefCounted

# ---- Upgrades: the same 10-level table is used by every machine ----
const MAX_LEVEL := 10
const SPEED = [0,50,125,250,500,900,1500,2500,4000,6000]  # % faster, levels 1 to 10
const BONUS = [0,15,30,50,75,100,150,200,300,400]  # % more items
const SELL = [100,150,225,350,500,750,1100,1500,2200,3000]  # % sell price
# Upgrade price = the machine's shop price x this (from level 1->2, 2->3, ...)
const UP_COST = [15,50,175,650,2500,10000,45000,200000,1000000]
const BONUS_COST_MULT := 1.5
const SELL_COST = [1500,12000,90000,700000,6000000,60000000,800000000,12000000000,200000000000]
# Belts use the SPEED table too: level 10 crosses the biggest plate in under a second
const BELT_COST = [500,3500,25000,180000,1300000,10000000,120000000,2000000000,50000000000]

# ---- Items: v = what one sells for ----
const ITEMS = {
	"iron_ore": {"name":"Iron Ore","v":1,"color":"#a8705a"},
	"coal": {"name":"Coal","v":2,"color":"#2f3336"},
	"copper_ore": {"name":"Copper Ore","v":3,"color":"#e08a4a"},
	"iron_ingot": {"name":"Iron Ingot","v":4,"color":"#b9c2c7"},
	"copper_ingot": {"name":"Copper Ingot","v":10,"color":"#e07b3c"},
	"iron_plate": {"name":"Iron Plate","v":12,"color":"#cfd8dc"},
	"copper_wire": {"name":"Copper Wire","v":14,"color":"#f0934e"},
	"steel": {"name":"Steel","v":34,"color":"#6f8594"},
	"gear": {"name":"Gear","v":50,"color":"#9fb0b8"},
	"circuit": {"name":"Circuit","v":120,"color":"#3fa45b"},
	"motor": {"name":"Motor","v":420,"color":"#3e78b8"},
	"gold_ore": {"name":"Gold Ore","v":60,"color":"#f2c033"},
	"gold_bar": {"name":"Gold Bar","v":200,"color":"#ffd24a"},
	"processor": {"name":"Processor","v":1800,"color":"#7a4fb0"},
	"crystal": {"name":"Raw Crystal","v":500,"color":"#6fe0e8"},
	"lens": {"name":"Lens","v":1800,"color":"#b5f3f5"},
	"laser": {"name":"Laser","v":14000,"color":"#e8405f"},
	"titanium_ore": {"name":"Titanium Ore","v":4000,"color":"#8e9bb5"},
	"titanium_bar": {"name":"Titanium Bar","v":14000,"color":"#c4d0ea"},
	"robot": {"name":"Robot","v":160000,"color":"#f29b38"},
	"uranium_ore": {"name":"Uranium Ore","v":35000,"color":"#7ccf3e"},
	"fuel_rod": {"name":"Fuel Rod","v":130000,"color":"#a6f25a"},
	"reactor": {"name":"Reactor","v":1200000,"color":"#4fc97a"},
	"void_ore": {"name":"Voidstone","v":400000,"color":"#6a3fd0"},
	"quantum_core": {"name":"Quantum Core","v":1600000,"color":"#b07cff"},
	"android": {"name":"Android","v":22000000,"color":"#ff6fae"},
}

# ---- Recipes: tier = how many rebirths you need ----
const RECIPES = {
	"iron_ingot": {"m":"smelter","tier":0,"in":{"iron_ore":1},"out":{"iron_ingot":1}},
	"copper_ingot": {"m":"smelter","tier":0,"in":{"copper_ore":1},"out":{"copper_ingot":1}},
	"gold_bar": {"m":"smelter","tier":1,"in":{"gold_ore":1},"out":{"gold_bar":1}},
	"titanium_bar": {"m":"smelter","tier":3,"in":{"titanium_ore":1},"out":{"titanium_bar":1}},
	"iron_plate": {"m":"press","tier":0,"in":{"iron_ingot":1},"out":{"iron_plate":1}},
	"copper_wire": {"m":"press","tier":0,"in":{"copper_ingot":1},"out":{"copper_wire":2}},
	"steel": {"m":"forge","tier":0,"in":{"iron_ingot":1,"coal":1},"out":{"steel":1}},
	"gear": {"m":"assembler","tier":0,"in":{"iron_plate":2},"out":{"gear":1}},
	"circuit": {"m":"assembler","tier":0,"in":{"iron_plate":1,"copper_wire":2},"out":{"circuit":1}},
	"motor": {"m":"assembler","tier":0,"in":{"gear":1,"copper_wire":2,"steel":1},"out":{"motor":1}},
	"processor": {"m":"assembler","tier":1,"in":{"circuit":2,"gold_bar":1},"out":{"processor":1}},
	"lens": {"m":"cutter","tier":2,"in":{"crystal":1},"out":{"lens":1}},
	"laser": {"m":"assembler","tier":2,"in":{"lens":1,"processor":1},"out":{"laser":1}},
	"robot": {"m":"assembler","tier":3,"in":{"titanium_bar":2,"laser":1,"motor":2},"out":{"robot":1}},
	"fuel_rod": {"m":"enricher","tier":4,"in":{"uranium_ore":1},"out":{"fuel_rod":1}},
	"reactor": {"m":"assembler","tier":4,"in":{"fuel_rod":2,"titanium_bar":2,"processor":2},"out":{"reactor":1}},
	"quantum_core": {"m":"fabricator","tier":5,"in":{"void_ore":1},"out":{"quantum_core":1}},
	"android": {"m":"assembler","tier":5,"in":{"quantum_core":1,"robot":1,"reactor":1},"out":{"android":1}},
}

# ---- Things you can buy: k = how it behaves, h = height used for clicking and walking ----
const PARTS = {
	"miner_iron": {"name":"Iron Miner","cat":"Miners","cost":25,"tier":0,"k":"miner","ore":"iron_ore","time":2,"h":1,"desc":"Digs up iron ore."},
	"miner_copper": {"name":"Copper Miner","cat":"Miners","cost":150,"tier":0,"k":"miner","ore":"copper_ore","time":2,"h":1,"desc":"Digs up copper ore."},
	"miner_coal": {"name":"Coal Miner","cat":"Miners","cost":400,"tier":0,"k":"miner","ore":"coal","time":2,"h":1,"desc":"Digs up coal. You need it for steel."},
	"miner_gold": {"name":"Gold Miner","cat":"Miners","cost":40000,"tier":1,"k":"miner","ore":"gold_ore","time":2,"h":1,"desc":"Digs up gold ore."},
	"miner_crystal": {"name":"Crystal Miner","cat":"Miners","cost":1500000,"tier":2,"k":"miner","ore":"crystal","time":2,"h":1,"desc":"Digs up raw crystal."},
	"miner_titanium": {"name":"Titanium Miner","cat":"Miners","cost":50000000,"tier":3,"k":"miner","ore":"titanium_ore","time":2,"h":1,"desc":"Digs up titanium ore."},
	"miner_uranium": {"name":"Uranium Miner","cat":"Miners","cost":1500000000,"tier":4,"k":"miner","ore":"uranium_ore","time":2,"h":1,"desc":"Digs up uranium ore."},
	"miner_void": {"name":"Void Miner","cat":"Miners","cost":50000000000,"tier":5,"k":"miner","ore":"void_ore","time":2,"h":1,"desc":"Digs up voidstone."},
	"smelter": {"name":"Smelter","cat":"Machines","cost":100,"tier":0,"k":"machine","auto":true,"time":2,"h":1,"desc":"Melts any ore into ingots."},
	"press": {"name":"Press","cat":"Machines","cost":600,"tier":0,"k":"machine","auto":true,"time":2,"h":1,"desc":"Iron ingots become plates. Copper ingots become 2 wire."},
	"forge": {"name":"Steel Forge","cat":"Machines","cost":2500,"tier":0,"k":"machine","auto":true,"time":3,"h":1,"desc":"Iron ingot + coal makes steel."},
	"assembler": {"name":"Assembler","cat":"Machines","cost":6000,"tier":0,"k":"machine","time":4,"h":1,"desc":"Builds the best items. Click it to pick a recipe."},
	"cutter": {"name":"Crystal Cutter","cat":"Machines","cost":4000000,"tier":2,"k":"machine","auto":true,"time":2,"h":1,"desc":"Cuts raw crystal into lenses."},
	"enricher": {"name":"Enricher","cat":"Machines","cost":4000000000,"tier":4,"k":"machine","auto":true,"time":3,"h":1,"desc":"Turns uranium ore into fuel rods."},
	"fabricator": {"name":"Quantum Fabricator","cat":"Machines","cost":150000000000,"tier":5,"k":"machine","auto":true,"time":3,"h":1,"desc":"Turns voidstone into quantum cores."},
	"seller": {"name":"Seller","cat":"Machines","cost":200,"tier":0,"k":"seller","h":1,"desc":"Sells anything you send into it, from any side."},
	"belt": {"name":"Belt","cat":"Transport","cost":2,"tier":0,"k":"belt","h":0.3,"desc":"Moves items. Drag to lay a line."},
	"lift": {"name":"Lift","cat":"Transport","cost":25,"tier":0,"k":"lift","h":1,"desc":"Stack 2 or more. Items ride up and leave the front of the top one."},
	"dropper": {"name":"Dropper","cat":"Transport","cost":25,"tier":0,"k":"drop","h":1,"desc":"Drops items straight down onto whatever is below it."},
	"splitter": {"name":"Splitter","cat":"Transport","cost":60,"tier":0,"k":"split","h":0.75,"desc":"Takes items from the back, shares them front, left and right."},
	"sorter": {"name":"Sorter","cat":"Transport","cost":150,"tier":0,"k":"sort","h":0.75,"desc":"Your chosen item goes forward, the rest go left and right."},
	"block": {"name":"Building Block","cat":"Building","cost":3,"tier":0,"k":"deco","paint":true,"h":1,"desc":"A solid block for floors, walls and towers. Click it to paint."},
	"glass": {"name":"Glass Block","cat":"Building","cost":5,"tier":0,"k":"deco","paint":true,"h":1,"desc":"See-through block. Click it to tint."},
	"light": {"name":"Light Block","cat":"Building","cost":10,"tier":0,"k":"deco","paint":true,"h":1,"desc":"Glows. Click it to pick a color."},
}
const COLORS = ["#d8d3c6","#8d979b","#39444a","#e8672a","#f2b632","#5fa35a","#3e8fb0","#c4483f","#8a62b5","#f4f1ea"]

# ---- Base plate ----
const PLATES = [{"size":14,"cost":0},{"size":20,"cost":500},{"size":28,"cost":6000},{"size":36,"cost":80000},{"size":48,"cost":2000000},{"size":60,"cost":100000000},{"size":80,"cost":10000000000},{"size":100,"cost":1000000000000}]
const MAX_Y := 24

# ---- Rebirth ----
const REBIRTH_COST = [1000000,40000000,1500000000,50000000000,2500000000000]
const STARTER = {"miner_iron":2,"seller":1,"belt":12}

const BELT_SPEED := 2.6  # squares per second at level 1
const GAP := 0.34  # space between items on a belt

const UNITS = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"]

static func rebirth_cost(n: int) -> float:
	return float(REBIRTH_COST[n]) if n < 5 else 2.5e12 * pow(40.0, n - 4)

static func rebirth_mult(n: int) -> float:
	return pow(2.0, n)

static func start_cash(n: int) -> float:
	return 60.0 if n == 0 else roundf(rebirth_cost(n - 1) * 0.02)

static func fmt(n: float) -> String:
	if is_inf(n) or is_nan(n): return "a lot"
	if n < 1000.0:
		return "%.1f" % n if n < 10.0 and fmod(n, 1.0) != 0.0 else str(int(n))
	var i := mini(UNITS.size() - 1, int(floor(log(n) / log(1000.0) + 1e-9)))
	var v := n / pow(1000.0, i)
	if v < 10.0: return "%.2f" % (floorf(v * 100.0 + 1e-6) / 100.0) + UNITS[i]
	if v < 100.0: return "%.1f" % (floorf(v * 10.0 + 1e-6) / 10.0) + UNITS[i]
	return str(int(v)) + UNITS[i]

static func money(n: float) -> String:
	return "$" + fmt(n)

static func commas(n: int) -> String:
	var s := str(n)
	var i := s.length() - 3
	while i > 0:
		s = s.insert(i, ",")
		i -= 3
	return s
