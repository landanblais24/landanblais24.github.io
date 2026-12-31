class_name Sim extends RefCounted
## The whole factory as pure, deterministic logic. No rendering in here.
## Every player runs the same Sim and applies the same commands on the same tick,
## so nothing in this file may use randomness, floats that drift, or the clock.

const TPS := 10
const SPACING := 250     # gap between items; 1000 = one cell
const HOLD := 875        # where a blocked item waits
const MOST := 9000000000000000000
const MAX_GROUP := 2000   # most things you can copy, move or pick up in one go
const BUF := 8           # how many of each input a machine stores
const DV: Array[Vector3i] = [Vector3i(0, 0, -1), Vector3i(1, 0, 0), Vector3i(0, 0, 1), Vector3i(-1, 0, 0), Vector3i(0, 1, 0), Vector3i(0, -1, 0)]
const FACING := [Data.BELT, Data.GEN, Data.MACH, Data.FILTER]   # things with a front
enum { ST_WORK, ST_WAIT, ST_BLOCK }


class BeltItem:
	var t: int
	var n: int
	var p: int
	var f: int                  # direction it travelled when entering (4 up, 5 down)
	var a := Vector3.ZERO       # drawing only: last and current position
	var b := Vector3.ZERO
	var fresh := true


class B:
	var id: String
	var kind: int
	var cell: Vector3i
	var dir: int
	var mk := 1
	var paid := 0
	var tier := 0
	var items: Array = []       # belts: BeltItem, front first. splitters etc: [type, count, dir]
	var buf := {}               # machine inputs
	var cur := -1               # recipe being made
	var prog := 0
	var need := 0
	var bonus := 0
	var out_t := -1
	var out_n := 0
	var cfg := -1               # locked recipe, or filter item
	var rr := 0
	var boost := 0
	var made := {}              # item -> count
	var worth := 0
	var status := ST_WAIT
	var fixed := false          # a player chose this direction, so never turn it by itself
	var plan := false           # stands still: only there to look at and copy
	var pop := 0                # drawing only: money to show floating up
	var cash_now := 0           # sellers, only for showing: money this second
	var cash_log: Array[int] = []    # and in each of the last 30 full seconds


var tick := 0
var money := Data.START_MONEY
var total_earned := 0
var grid := {}
var floors := {}
var owned := {}
var inv := {}                    # key -> [how many, how many of those were free]
var border := 0
var ring: Array[int] = []        # money earned per second, last 30 s
var ring_i := 0
var ring_n := 0                  # full seconds measured since money started coming in
var events: Array = []           # [what, cell] for the view
var gens := 0
var machines := 0


func _init() -> void:
	ring.resize(30)
	ring.fill(0)


func new_game() -> void:
	_put("seller", Vector3i(0, 0, 0), 2, 0)


# ---------------------------------------------------------------- commands

func half() -> int:
	return (int(Data.BORDER[border][0]) - 1) / 2


func price_of(id: String) -> int:
	# The first seller and generator are free, so you can never get stuck.
	if id == "gen_coal" and gens == 0 and money < 25:
		for k in inv:
			if Data.buildings[Data.id_of(k)].kind == Data.GEN:
				return Data.buildings[id].price
		return 0
	if id == "seller":
		for k in inv:
			if Data.id_of(k) == "seller":
				return Data.buildings[id].price
		for c in grid:
			if grid[c].kind == Data.SELL:
				return Data.buildings[id].price
		return 0
	return Data.buildings[id].price


# The inventory is shared by everyone in the factory, like the money.

func count(key: String) -> int:
	return inv[key][0] if inv.has(key) else 0


func _store(key: String, n: int, free: int) -> void:
	var e: Array = inv.get(key, [0, 0])
	inv[key] = [e[0] + n, e[1] + free]


func _pick_up(id: String, mk: int, paid: int) -> void:
	# Something you got for free must not turn into money.
	var key := Data.key_of(id, mk)
	_store(key, 1, 1 if paid < Data.full_value(key) else 0)


func _take(key: String) -> int:
	## Take one out to place it. Returns what was paid for it. Free ones go first.
	var e: Array = inv[key]
	var free: bool = e[1] > 0
	if e[0] <= 1:
		inv.erase(key)
	else:
		inv[key] = [e[0] - 1, e[1] - (1 if free else 0)]
	return Data.full_value(key) - (int(Data.buildings[Data.id_of(key)].price) if free else 0)


func sell_value(key: String, n: int) -> int:
	## What selling n of these gives. Ones you paid for are sold first.
	if not inv.has(key):
		return 0
	var e: Array = inv[key]
	n = mini(n, e[0])
	return n * Data.full_value(key) - maxi(0, n - (e[0] - e[1])) * int(Data.buildings[Data.id_of(key)].price)


func can_place(key: String, c: Vector3i, dir: int) -> String:
	## Empty string when allowed, otherwise the reason.
	var id := Data.id_of(key)
	if not Data.buildings.has(id):
		return "Unknown building"
	var h := half()
	if absi(c.x) > h or absi(c.z) > h or c.y < 0 or c.y >= Data.MAX_LEVEL:
		return "Outside your border"
	var d = Data.buildings[id]
	if d.kind == Data.FLOOR:
		if c.y == 0 or floors.has(c):
			return "There is already a floor here"
	elif grid.has(c):
		var o: B = grid[c]
		if o.kind != Data.BELT or d.kind != Data.BELT:
			return "Something is already here"
		if o.id == id and o.dir == dir:
			return "Already placed"
		if o.id == id:
			return ""   # only turning it
	if count(key) <= 0:
		return "You have no %s left. The shop is on E" % Data.key_name(key)
	return ""


func apply(cmd: Array) -> String:
	if cmd.is_empty():
		return "Bad command"
	match cmd[0]:
		"place":
			var key: String = cmd[1]
			var id := Data.id_of(key)
			var c: Vector3i = cmd[2]
			var dir: int = posmod(cmd[3], 4)
			var fixed: bool = cmd.size() > 4 and cmd[4]
			var err := can_place(key, c, dir)
			if err != "":
				return err
			if Data.buildings[id].kind == Data.FLOOR:
				_take(key)
				floors[c] = true
				events.append(["floor", c])
				return ""
			if grid.has(c):
				var o: B = grid[c]
				o.dir = dir
				o.fixed = fixed
				if o.id != id:
					_pick_up(o.id, o.mk, o.paid)
					o.paid = _take(key)
					o.id = id
				o.tier = Data.buildings[id].tier
				events.append(["mod", c])
				_turn_neighbours(o)
				return ""
			var b := _put(id, c, dir, _take(key), Data.mk_of(key))
			b.fixed = fixed
			_turn_neighbours(b)
		"turn":
			var b: B = grid.get(cmd[1])
			if b == null or not b.kind in FACING:
				return "This has no front to turn"
			b.dir = posmod(cmd[2], 4)
			b.fixed = true
			events.append(["mod", b.cell])
			_turn_neighbours(b)
		"buy":
			var id: String = cmd[1]
			if not Data.buildings.has(id):
				return "Unknown building"
			var d = Data.buildings[id]
			if d.get("req", "") != "" and not owned.has(d.req):
				return "Own a %s first" % Data.buildings[d.req].name
			var cost := price_of(id)
			if cost == 0:
				_store(id, 1, 1)
			else:
				# Buying 10 or 100 gets you as many as you can afford.
				var n := mini(clampi(cmd[2], 1, 1000), money / cost)
				if n <= 0:
					return "You need %s" % Data.money(cost)
				money -= cost * n
				_store(id, n, 0)
			owned[id] = true
		"sell":
			var key: String = cmd[1]
			if not inv.has(key) or cmd[2] < 1:
				return "You have none of those"
			var n := mini(cmd[2], inv[key][0])
			money += sell_value(key, n)
			var left: int = inv[key][0] - n
			if left <= 0:
				inv.erase(key)
			else:
				inv[key] = [left, mini(inv[key][1], left)]
		"remove":
			var c: Vector3i = cmd[1]
			if not grid.has(c):
				return "Nothing here"
			var b: B = grid[c]
			_pick_up(b.id, b.mk, b.paid)
			grid.erase(c)
			_count(b, -1)
			if b.kind == Data.BOOST:
				_boost_around(c, -25)
			events.append(["del", c])
		"delete":
			var n := 0
			for c in cmd[1]:
				n += 1 if apply(["remove", c]) == "" else 0
			for c in cmd[2]:
				n += 1 if apply(["rmfloor", c]) == "" else 0
			if n == 0:
				return "Nothing here"
		"paste":
			return _paste(cmd[1])
		"move":
			return _move(cmd[1], cmd[2], cmd[3], cmd[4], posmod(cmd[5], 4))
		"rmfloor":
			if not floors.has(cmd[1]):
				return "Nothing here"
			floors.erase(cmd[1])
			_store("floor", 1, 0)
			events.append(["nofloor", cmd[1]])
		"up":
			var b: B = grid.get(cmd[1])
			if b == null or not Data.buildings[b.id].up:
				return "This can't be upgraded"
			if b.mk >= Data.MAX_MK:
				return "Already at the top level"
			var cost := Data.upgrade_cost(b.id, b.mk)
			if cost > money:
				return "You need %s" % Data.money(cost)
			money -= cost
			b.paid += cost
			b.mk += 1
			events.append(["mod", b.cell])
		"cfg":
			var b: B = grid.get(cmd[1])
			if b == null:
				return "Nothing here"
			b.cfg = cmd[2]
			if b.kind == Data.MACH and b.cfg >= 0:
				# Throw away stored inputs the chosen recipe can't use, so they can't clog it.
				if b.cfg >= Data.recipes[b.id].size():
					b.cfg = -1
				else:
					for t in b.buf.keys():
						if not t in Data.recipes[b.id][b.cfg].ins:
							b.buf.erase(t)
			events.append(["mod", b.cell])
		"border":
			if border + 1 >= Data.BORDER.size():
				return "Your border is as big as it gets"
			var cost := int(Data.BORDER[border + 1][1])
			if cost > money:
				return "You need %s" % Data.money(cost)
			money -= cost
			border += 1
			events.append(["border", Vector3i.ZERO])
		_:
			return "Bad command"
	return ""


# ---------------------------------------------------------------- many things at once

static func turned(v: Vector3i, rot: int) -> Vector3i:
	## Quarter turns clockwise, the same way directions count.
	for i in rot:
		v = Vector3i(-v.z, v.y, v.x)
	return v


func group_blocked(list: Array, gone := {}, gone_floors := {}, moving := false) -> Array:
	## Can all of these [id, mk, cell, ...] go here? Returns [reason or "", {index: true} of the ones that can't].
	## "gone" are squares that will be empty, because their things are the ones being moved.
	var why := ""
	var bad := {}
	var used := {}
	var used_floors := {}
	var h := half()
	for i in list.size():
		var c: Vector3i = list[i][2]
		var is_floor: bool = Data.buildings[list[i][0]].kind == Data.FLOOR
		var mine := used_floors if is_floor else used
		var err := ""
		if absi(c.x) > h or absi(c.z) > h or c.y < 0 or c.y >= Data.MAX_LEVEL:
			err = "Outside your border"
		elif is_floor and c.y == 0:
			err = "Floors can't go on the ground"
		elif mine.has(c):
			err = "Something is already here"
		elif is_floor:
			# Pasting over a floor just uses the one that is there.
			if moving and floors.has(c) and not gone_floors.has(c):
				err = "There is already a floor here"
		elif grid.has(c) and not gone.has(c):
			err = "Something is already here"
		mine[c] = true
		if err != "":
			bad[i] = true
			if why == "":
				why = err
	return [why, bad]


func paste_cost(list: Array) -> int:
	## Things in the inventory are used first. This is the price of the rest, upgrades included.
	var need := {}
	for e in list:
		if Data.buildings[e[0]].kind != Data.FLOOR or not floors.has(e[2]):
			var key := Data.key_of(e[0], e[1])
			need[key] = need.get(key, 0) + 1
	var sum := 0
	for key in need:
		var n := maxi(0, need[key] - count(key))
		var each := Data.full_value(key)
		if n > 0 and each > (MOST - sum) / n:
			return MOST   # a bigger number would wrap around to a negative price
		sum += n * each
	return sum


func _paste(list: Array) -> String:
	## Each entry: [id, mk, cell, dir, cfg, fixed].
	if list.is_empty():
		return "Nothing to paste"
	for e in list:
		var d = Data.buildings.get(e[0])
		if d == null:
			return "Unknown building"
		if e[1] < 1 or e[1] > Data.top_mk(e[0]):
			return "Unknown building"
		if d.get("req", "") != "" and not owned.has(d.req) and not owned.has(e[0]):
			return "Own a %s first" % Data.buildings[d.req].name
	var err: String = group_blocked(list)[0]
	if err != "":
		return err
	var cost := paste_cost(list)
	if cost > money:
		return "You need %s" % Data.money(cost)
	money -= cost
	for e in list:
		var key := Data.key_of(e[0], e[1])
		var c: Vector3i = e[2]
		var is_floor: bool = Data.buildings[e[0]].kind == Data.FLOOR
		if is_floor and floors.has(c):
			continue
		var paid := _take(key) if count(key) > 0 else Data.full_value(key)
		if is_floor:
			floors[c] = true
			events.append(["floor", c])
			continue
		var b := _put(e[0], c, posmod(e[3], 4), paid, e[1])
		b.fixed = e[5]
		if b.kind == Data.FILTER or (b.kind == Data.MACH and e[4] < Data.recipes[b.id].size()):
			b.cfg = e[4]
	return ""


func _move(cells: Array, tiles: Array, pivot: Vector3i, to: Vector3i, rot: int) -> String:
	## Things keep everything inside them, their upgrades and their settings.
	var gone := {}
	var gone_floors := {}
	var list := []
	for c in cells:
		if not grid.has(c) or gone.has(c):
			return "Something you selected is gone"
		gone[c] = true
		list.append([grid[c].id, 1, to + turned(c - pivot, rot)])
	for c in tiles:
		if not floors.has(c) or gone_floors.has(c):
			return "Something you selected is gone"
		gone_floors[c] = true
		list.append(["floor", 1, to + turned(c - pivot, rot)])
	if list.is_empty():
		return "Nothing here"
	var err: String = group_blocked(list, gone, gone_floors, true)[0]
	if err != "":
		return err
	var things: Array = []
	for c in gone:
		var b: B = grid[c]
		things.append(b)
		grid.erase(c)
		if b.kind == Data.BOOST:
			_boost_around(c, -25)
		events.append(["del", c])
	for c in gone_floors:
		floors.erase(c)
		events.append(["nofloor", c])
	for i in things.size():
		var b: B = things[i]
		b.cell = list[i][2]
		b.dir = (b.dir + rot) % 4
		if b.kind == Data.SPLIT:
			b.rr = (b.rr + rot) % 4
		for it in b.items:
			if it is BeltItem:
				it.f = (it.f + rot) % 4 if it.f < 4 else it.f
				it.fresh = true
			elif it[2] < 4:
				it[2] = (it[2] + rot) % 4
		grid[b.cell] = b
		_boost_new(b)
		events.append(["add", b.cell])
	for i in range(things.size(), list.size()):
		floors[list[i][2]] = true
		events.append(["floor", list[i][2]])
	return ""


func _boost_new(b: B) -> void:
	## Work out boosters for something that was just put down.
	b.boost = 0
	if b.kind == Data.BOOST:
		_boost_around(b.cell, 25)
	for v in DV:
		var o: B = grid.get(b.cell + v)
		if o != null and o.kind == Data.BOOST:
			b.boost += 25


func _put(id: String, c: Vector3i, dir: int, paid: int, mk := 1) -> B:
	var d = Data.buildings[id]
	var b := B.new()
	b.id = id
	b.kind = d.kind
	b.cell = c
	b.dir = dir
	b.paid = paid
	b.mk = mk
	b.tier = d.get("tier", 0)
	b.need = roundi(d.get("ticks", 0) * 100)
	grid[c] = b
	owned[id] = true
	_count(b, 1)
	_boost_new(b)
	events.append(["add", c])
	return b


func _count(b: B, k: int) -> void:
	if b.kind == Data.GEN:
		gens += k
	elif b.kind == Data.MACH or b.kind == Data.SELL:
		machines += k


func _boost_around(c: Vector3i, k: int) -> void:
	for v in DV:
		var o: B = grid.get(c + v)
		if o != null:
			o.boost += k


# ---------------------------------------------------------------- facing the right way

func _outputs(id: String, cfg := -1, items: Array = []) -> Array:
	## Item types that can come out of a building. -1 means anything.
	match Data.buildings[id].kind:
		Data.GEN:
			return [Data.buildings[id].item]
		Data.MACH:
			if cfg >= 0:
				return [Data.recipes[id][cfg].out]
			return Data.recipes[id].map(func(r: Dictionary) -> int: return r.out)
		Data.BELT:
			if not items.is_empty():
				return items.map(func(it: BeltItem) -> int: return it.t)
	return [-1]


func fits(types: Array, c: Vector3i, d: int) -> bool:
	## Would something at c, facing d, hand any of these items to a building there?
	var nb: B = grid.get(c + DV[d])
	if nb == null:
		return false
	for t in types:
		if _can_ever_take(nb, t, d) == "":
			return true
	return false


func feeds(b: B) -> bool:
	## Is the front of this building connected to something that can use what it makes?
	return fits(_outputs(b.id, b.cfg if b.kind == Data.MACH else -1, b.items if b.kind == Data.BELT else []), b.cell, b.dir)


func auto_dir(key: String, c: Vector3i, want: int) -> int:
	## The direction a new building should face at c. "want" is where the player is looking.
	var id := Data.id_of(key)
	var kind: int = Data.buildings[id].kind
	if not kind in FACING:
		return want
	if grid.has(c):
		return grid[c].dir
	var into: Array = []       # directions things already arrive from
	var maybe: Array = []      # neighbours that could start sending here
	var types: Array = []
	for d in 4:
		var o: B = grid.get(c - DV[d])
		if o == null:
			continue
		if o.kind in [Data.BELT, Data.GEN, Data.MACH] and o.dir == d:
			into.append(d)
			types.append_array(_outputs(o.id, o.cfg, o.items if o.kind == Data.BELT else []))
		elif o.kind == Data.SPLIT or (o.kind == Data.FILTER and d != (o.dir + 2) % 4):
			maybe.append(d)
		elif o.kind in [Data.GEN, Data.MACH] and not o.fixed and not feeds(o):
			maybe.append(d)
	if kind == Data.GEN or kind == Data.MACH:
		types = _outputs(id)
	elif types.is_empty() or kind == Data.FILTER:
		types = [-1]
	if fits(types, c, want):
		return want
	var best := -1
	var score := 0
	for d in [want, (want + 1) % 4, (want + 3) % 4, (want + 2) % 4]:
		if not fits(types, c, d):
			continue
		var k: int = grid[c + DV[d]].kind
		var v := 3 if k == Data.MACH else 2 if k == Data.SELL else 1
		if kind == Data.BELT or kind == Data.FILTER:
			# Belts laid side by side stay separate lines, and a belt with nothing coming in leads away from a machine.
			v = 2 if k == Data.SELL else 3 if k == Data.MACH and not into.is_empty() else 0
		if v > score:
			score = v
			best = d
	if best >= 0:
		return best
	if into.is_empty() and kind == Data.BELT:
		into = maybe
	if into.is_empty() or want in into or kind == Data.GEN:
		return want
	return into[0]


func _turn_neighbours(n: B) -> void:
	## Things next to n that lead nowhere yet turn to face it. Connected or hand-turned ones stay put.
	for d in 4:
		var o: B = grid.get(n.cell + DV[d])
		if o == null or o.fixed:
			continue
		if not (o.kind in [Data.GEN, Data.MACH] or (o.kind == Data.BELT and n.kind in [Data.SELL, Data.MACH])):
			continue
		if (n.kind in FACING and n.dir == d and feeds(n)) or feeds(o):
			continue
		var toward := (d + 2) % 4
		if fits(_outputs(o.id, o.cfg if o.kind == Data.MACH else -1, o.items if o.kind == Data.BELT else []), o.cell, toward):
			o.dir = toward
			events.append(["mod", o.cell])


# ---------------------------------------------------------------- simulation

func step() -> void:
	tick += 1
	if tick % TPS == 0:
		var quiet := true
		for v in ring:
			if v > 0:
				quiet = false
				break
		ring_n = 0 if quiet else mini(ring_n + 1, ring.size() - 1)
		ring_i = (ring_i + 1) % ring.size()
		ring[ring_i] = 0
	for c in grid:
		var b: B = grid[c]
		if b.plan:
			continue
		if b.kind == Data.SELL and tick % TPS == 0:
			_log_cash(b)
		match b.kind:
			Data.BELT: 
				if not b.items.is_empty():
					_belt(b)
			Data.GEN: _generator(b)
			Data.MACH: _machine(b)
			Data.SPLIT: _splitter(b)
			Data.FILTER: _filter(b)
			Data.LIFT: _lift(b, 4)
			Data.DROP: _lift(b, 5)


func _log_cash(b: B) -> void:
	# Starts with the first sale, and starts over when nothing was sold for 30 seconds.
	if b.cash_log.is_empty() and b.cash_now == 0:
		return
	b.cash_log.append(b.cash_now)
	b.cash_now = 0
	if b.cash_log.size() > 30:
		b.cash_log.pop_front()
	if b.cash_log.max() == 0:
		b.cash_log.clear()


func seller_per_minute(b: B) -> int:
	## What one seller makes a minute, averaged over the last 30 seconds. -1 while it is still measuring.
	if b.cash_log.is_empty():
		return 0 if b.cash_now == 0 else -1
	if b.cash_log.size() < 3:
		return -1
	var sum := 0
	for v in b.cash_log:
		sum += v
	return sum * 60 / b.cash_log.size()


func per_minute() -> int:
	## Average over the full seconds measured so far, so it is right from the start.
	if ring_n == 0:
		return 0
	var s := 0
	for v in ring:
		s += v
	return (s - ring[ring_i]) * 60 / maxi(ring_n, 3)


func give(b: B, t: int, n: int, f: int, p: int, obj: BeltItem = null) -> int:
	## Offer n of item t to building b, travelling in direction f. Returns how many it took.
	match b.kind:
		Data.BELT:
			if f < 4 and f == (b.dir + 2) % 4:
				return 0
			var lim: int = Data.BELT_STACK[b.tier]
			var maxp := 999
			if not b.items.is_empty():
				var last: BeltItem = b.items[-1]
				maxp = last.p - SPACING
				if maxp < 0:
					if last.t == t and last.n < lim:
						var k := mini(n, lim - last.n)
						last.n += k
						return k
					return 0
			var it := obj
			if it == null:
				# Freshly made items land as far along as the belt could have carried them, so fast belts fill up.
				p = Data.BELT_SPEED[b.tier] * 1000 / TPS - 1
			var took := mini(n, lim)
			if it == null or took < n:
				it = BeltItem.new()
				it.t = t
			it.n = took
			it.f = f
			it.p = clampi(p, 0, mini(maxp, 999))
			b.items.append(it)
			return took
		Data.MACH:
			if f < 4 and f == (b.dir + 2) % 4:
				return 0
			if b.cfg >= 0:
				if not t in Data.recipes[b.id][b.cfg].ins:
					return 0
			elif not Data.accepts[b.id].has(t):
				return 0
			var have: int = b.buf.get(t, 0)
			var k := mini(n, BUF - have)
			if k > 0:
				b.buf[t] = have + k
			return k
		Data.SELL:
			var cash: int = Data.item_value[t] * n * (100 + Data.SELL_BONUS[b.mk - 1]) / 100
			money += cash
			total_earned += cash
			ring[ring_i] += cash
			b.worth += cash
			b.cash_now += cash
			b.made[t] = b.made.get(t, 0) + n
			b.pop += cash
			b.status = ST_WORK
			return n
		Data.SPLIT, Data.LIFT, Data.DROP, Data.FILTER:
			if b.kind == Data.FILTER and f < 4 and f == (b.dir + 2) % 4:
				return 0
			if b.items.size() >= 4:
				return 0
			b.items.append([t, n, f])
			return n
	return 0


func _belt(b: B) -> void:
	var speed: int = Data.BELT_SPEED[b.tier] * 1000 / TPS
	var limit := 100000
	var i := 0
	while i < b.items.size():
		var it: BeltItem = b.items[i]
		var np := it.p + speed
		if i == 0 and np >= 1000:
			var nb: B = grid.get(b.cell + DV[b.dir])
			var took := 0
			var had := it.n
			if nb != null:
				took = give(nb, it.t, it.n, b.dir, np - 1000, it)
			if took >= had:
				b.items.pop_front()
				continue
			it.n = had - took
			it.p = maxi(it.p, HOLD)
		else:
			it.p = maxi(it.p, mini(np, limit))
		limit = it.p - SPACING
		i += 1


func _send(b: B) -> void:
	## Push finished items out of the front.
	if b.out_n <= 0:
		return
	var nb: B = grid.get(b.cell + DV[b.dir])
	if nb == null:
		return
	b.out_n -= give(nb, b.out_t, b.out_n, b.dir, 0)


func _speed(b: B) -> int:
	return Data.MK_SPEED[b.mk - 1] * (100 + b.boost) / 100


func _finish(b: B, t: int) -> void:
	b.bonus += Data.MK_BONUS[b.mk - 1]
	var n := 1 + b.bonus / 100
	b.bonus %= 100
	b.out_t = t
	b.out_n += n
	b.made[t] = b.made.get(t, 0) + n
	b.worth += Data.item_value[t] * n


func _generator(b: B) -> void:
	_send(b)
	if b.out_n >= BUF:
		b.status = ST_BLOCK
		return
	b.status = ST_WORK
	b.prog += _speed(b)
	if b.prog >= b.need:
		b.prog -= b.need
		_finish(b, Data.buildings[b.id].item)


func _machine(b: B) -> void:
	_send(b)
	var fuel := _speed(b)
	# The fastest machines finish more than one thing per tick.
	while _work(b, fuel) and b.prog >= b.need:
		fuel = 0


func _work(b: B, fuel: int) -> bool:
	## Start something if it is idle, work on it, and finish it if there is room. False if it is stuck.
	if b.cur < 0:
		var list: Array = Data.recipes[b.id]
		for i in list.size():
			if b.cfg >= 0 and i != b.cfg:
				continue
			var ok := true
			for t in list[i].ins:
				if b.buf.get(t, 0) < 1:
					ok = false
					break
			if ok:
				for t in list[i].ins:
					b.buf[t] -= 1
					if b.buf[t] == 0:
						b.buf.erase(t)
				b.cur = i
				break
		if b.cur < 0:
			if fuel > 0:
				b.status = ST_WAIT
			b.prog = 0
			return false
	b.status = ST_WORK
	if b.prog < b.need:
		b.prog += fuel
	if b.prog >= b.need:
		var out: int = Data.recipes[b.id][b.cur].out
		if b.out_n >= BUF or (b.out_n > 0 and b.out_t != out):
			b.prog = b.need
			b.status = ST_BLOCK
			return false
		b.prog -= b.need
		b.cur = -1
		_finish(b, out)
	return true


func _splitter(b: B) -> void:
	var tries := 8
	while tries > 0 and not b.items.is_empty():
		tries -= 1
		var e: Array = b.items[0]
		var sent := false
		for i in 4:
			var d := (b.rr + i) % 4
			var nb: B = grid.get(b.cell + DV[d])
			if nb == null or nb.kind != Data.BELT or nb.dir == (d + 2) % 4:
				continue
			var k := give(nb, e[0], e[1], d, 0)
			if k > 0:
				e[1] -= k
				b.rr = (d + 1) % 4
				sent = true
				break
		if not sent:
			b.status = ST_BLOCK
			return
		if e[1] <= 0:
			b.items.pop_front()
	b.status = ST_WORK


func _filter(b: B) -> void:
	var tries := 8
	while tries > 0 and not b.items.is_empty():
		tries -= 1
		var e: Array = b.items[0]
		var dirs: Array = [b.dir] if e[0] == b.cfg else ([(b.dir + 1) % 4, (b.dir + 3) % 4] if b.rr == 0 else [(b.dir + 3) % 4, (b.dir + 1) % 4])
		var sent := false
		for d in dirs:
			var nb: B = grid.get(b.cell + DV[d])
			if nb == null:
				continue
			var k := give(nb, e[0], e[1], d, 0)
			if k > 0:
				e[1] -= k
				if e[0] != b.cfg:
					b.rr = 1 - b.rr
				sent = true
				break
		if not sent:
			b.status = ST_BLOCK
			return
		if e[1] <= 0:
			b.items.pop_front()
	b.status = ST_WORK


func _lift(b: B, d: int) -> void:
	var nb: B = grid.get(b.cell + DV[d])
	if d == 5:
		var c := b.cell + DV[5]
		while nb == null and c.y > 0:
			c += DV[5]
			nb = grid.get(c)
	var tries := 8
	while tries > 0 and not b.items.is_empty():
		tries -= 1
		var e: Array = b.items[0]
		var k := give(nb, e[0], e[1], d, 0) if nb != null else 0
		if k <= 0:
			b.status = ST_BLOCK
			return
		e[1] -= k
		if e[1] <= 0:
			b.items.pop_front()
	b.status = ST_WORK


func _can_ever_take(b: B, t: int, f: int) -> String:
	## Why building b will never accept item t coming in direction f. Empty if it can.
	if b == null:
		return "nothing here to take %s" % Data.item_name(t)
	var nm: String = Data.buildings[b.id].name
	var into_front := f < 4 and f == (b.dir + 2) % 4
	match b.kind:
		Data.BELT, Data.FILTER:
			return "the %s in front points the wrong way" % nm if into_front else ""
		Data.MACH:
			if into_front:
				return "this is the front of the %s, where things come out" % nm
			if t < 0:
				return ""   # not known yet what will come
			if not Data.accepts[b.id].has(t):
				return "the %s can't use %s" % [nm, Data.item_name(t)]
			if b.cfg >= 0 and not t in Data.recipes[b.id][b.cfg].ins:
				return "the %s is set to make something else, so it won't take %s" % [nm, Data.item_name(t)]
			return ""
		Data.SELL, Data.SPLIT, Data.LIFT, Data.DROP:
			return ""
	return "a %s can't take items" % nm


func missing(b: B) -> Array:
	## The items a machine still needs before it can start. Empty if there is no telling.
	if b.kind != Data.MACH or b.plan:
		return []
	var list: Array = Data.recipes[b.id]
	if b.cfg >= 0:
		list = [list[b.cfg]]
	elif list.size() > 1:
		# It makes whatever it can, so go by what it holds and what it made last.
		var fit := list.filter(func(r: Dictionary) -> bool: return r.ins.any(func(t: int) -> bool: return b.buf.get(t, 0) > 0))
		var last := (list if b.buf.is_empty() else fit).filter(func(r: Dictionary) -> bool: return r.out == b.out_t)
		list = last if not last.is_empty() else fit
		if list.size() != 1:
			return []
	return list[0].ins.filter(func(t: int) -> bool: return b.buf.get(t, 0) < 1)


func jam_reason(b: B) -> String:
	## Is something stuck here that will never sort itself out? A full belt that is still moving is not a jam.
	if b.plan:
		return ""
	match b.kind:
		Data.BELT:
			if b.items.is_empty() or b.items[0].p < HOLD:
				return ""
			var it: BeltItem = b.items[0]
			var nb: B = grid.get(b.cell + DV[b.dir])
			var why := _can_ever_take(nb, it.t, b.dir)
			if why == "" and nb.kind == Data.MACH and nb.status == ST_WAIT and nb.buf.get(it.t, 0) >= BUF:
				# The machine has plenty of this, and what it needs is queued behind it.
				for o in b.items:
					if o.t != it.t and _can_ever_take(nb, o.t, b.dir) == "" and nb.buf.get(o.t, 0) < BUF:
						return "too much %s is in the way of %s" % [Data.item_name(it.t), Data.item_name(o.t)]
			return why
		Data.GEN, Data.MACH:
			if b.out_n > 0:
				return _can_ever_take(grid.get(b.cell + DV[b.dir]), b.out_t, b.dir)
		Data.SPLIT:
			if not b.items.is_empty():
				for d in 4:
					var nb: B = grid.get(b.cell + DV[d])
					if nb != null and nb.kind == Data.BELT and nb.dir != (d + 2) % 4:
						return ""
				return "no conveyor leads away from here"
		Data.FILTER:
			if not b.items.is_empty():
				var t: int = b.items[0][0]
				var why := ""
				for d in ([b.dir] if t == b.cfg else [(b.dir + 1) % 4, (b.dir + 3) % 4]):
					why = _can_ever_take(grid.get(b.cell + DV[d]), t, d)
					if why == "":
						return ""
				return why
		Data.LIFT:
			if not b.items.is_empty():
				return _can_ever_take(grid.get(b.cell + DV[4]), b.items[0][0], 4)
		Data.DROP:
			if not b.items.is_empty():
				var c := b.cell + DV[5]
				while c.y > 0 and not grid.has(c):
					c += DV[5]
				return _can_ever_take(grid.get(c), b.items[0][0], 5)
	return ""


func blocked() -> int:
	var n := 0
	for c in grid:
		if grid[c].status == ST_BLOCK:
			n += 1
	return n


# ---------------------------------------------------------------- save / sync

func checksum() -> int:
	var n := 0
	var p := 0
	for c in grid:
		var b: B = grid[c]
		n += b.out_n + b.prog * 7 + b.items.size() * 13 + b.dir * 5 + (3 if b.fixed else 0)
		if b.kind == Data.BELT:
			for it in b.items:
				p += it.p * (it.t + 1) * it.n
	for k in inv:
		n += inv[k][0] * 31 + inv[k][1] * 17
	return hash([tick, money, grid.size(), floors.size(), border, n, p, inv.size()])


func snapshot() -> Dictionary:
	var list := []
	for c in grid:
		var b: B = grid[c]
		var items := []
		for it in b.items:
			if b.kind == Data.BELT:
				items.append([it.t, it.n, it.p, it.f])
			else:
				items.append(it.duplicate())
		list.append([b.id, c, b.dir, b.mk, b.paid, items, b.buf.duplicate(), b.cur, b.prog, b.bonus, b.out_t, b.out_n, b.cfg, b.rr, b.made.duplicate(), b.worth, b.status, b.fixed, b.plan])
	return {v = 1, items = Data.item_ids.duplicate(), tick = tick, money = money, total = total_earned, border = border,
		owned = owned.keys(), floors = floors.keys(), ring = ring.duplicate(), ring_i = ring_i, ring_n = ring_n, grid = list, inv = inv.duplicate(true)}


func restore(s: Dictionary) -> void:
	# Item numbers can change between versions of the game, so translate by name.
	var map := {-1: -1}
	for i in s.items.size():
		map[i] = Data.item_index.get(s.items[i], 0)
	grid.clear()
	floors.clear()
	owned.clear()
	inv.clear()
	var stock: Dictionary = s.get("inv", {})
	var refund := 0
	for k in stock:
		var id := Data.id_of(k)
		if Data.buildings.has(id):
			# Levels that no longer exist are paid back.
			refund += Data.lost_levels(id, int(k.get_slice("#", 1)) if "#" in k else 1) * int(stock[k][0])
			_store(Data.key_of(id, Data.mk_of(k)), stock[k][0], stock[k][1])
	events.clear()
	gens = 0
	machines = 0
	for e in s.grid:
		if not Data.buildings.has(e[0]):
			continue
		var back := Data.lost_levels(e[0], e[3])
		refund += back
		var b := _put(e[0], e[1], e[2], e[4] - back)
		b.mk = mini(e[3], Data.top_mk(e[0]))
		for it in e[5]:
			if b.kind == Data.BELT:
				var o := BeltItem.new()
				o.t = map[it[0]]
				o.n = it[1]
				o.p = it[2]
				o.f = it[3]
				b.items.append(o)
			else:
				b.items.append([map[it[0]], it[1], it[2]])
		for t in e[6]:
			b.buf[map[t]] = e[6][t]
		b.cur = e[7]
		if b.kind == Data.MACH and b.cur >= Data.recipes[b.id].size():
			b.cur = -1
		b.prog = e[8]
		b.bonus = e[9]
		b.out_t = map[e[10]]
		b.out_n = e[11]
		b.cfg = map.get(e[12], -1) if b.kind == Data.FILTER else e[12]
		b.rr = e[13]
		for t in e[14]:
			b.made[map[t]] = e[14][t]
		b.worth = e[15]
		b.status = e[16]
		b.fixed = e.size() > 17 and e[17]
		b.plan = e.size() > 18 and e[18]
	owned.clear()
	for o in s.owned:
		owned[o] = true
	for f in s.floors:
		floors[f] = true
	tick = s.tick
	money = s.money + refund
	total_earned = s.total
	border = s.border
	ring.assign(s.ring)
	ring_i = s.ring_i
	ring_n = s.get("ring_n", ring.size() - 1)
	events.clear()
