# The factory itself: placing parts, moving items, money. No graphics in here.
extends RefCounted

const D = preload("res://scripts/data.gd")
const DIR = [Vector3i(0, 0, -1), Vector3i(1, 0, 0), Vector3i(0, 0, 1), Vector3i(-1, 0, 0)] # north, east, south, west
const UP := 4
const DOWN := 5
enum K { MINER, MACHINE, SELLER, BELT, LIFT, DROP, SPLIT, SORT, DECO }
const KIND = {"miner": K.MINER, "machine": K.MACHINE, "seller": K.SELLER, "belt": K.BELT, "lift": K.LIFT, "drop": K.DROP, "split": K.SPLIT, "sort": K.SORT, "deco": K.DECO}

# One bundle of items riding on a belt
class Item:
	var t: String
	var n: int
	var p := 0.0 # how far along the part it is
	var f := 0 # direction it came in from
	var o := -1 # way out, for splitters
	var moving := true
	var tick := -1 # the last step it moved in
	func _init(type: String, count: int) -> void:
		t = type
		n = count

# One placed part
class Ent:
	var t: String
	var k: int
	var pos: Vector3i
	var d := 0
	var r := "" # recipe, sorter item or paint color
	var conveyor := false
	var maker := false
	var items: Array[Item] = []
	var inp := {}
	var out := {}
	var prog := 0.0
	var frac := 0.0
	var cur = null
	var busy := false
	var why := ""
	var rr := 0
	var length := 1.0
	var top := true
	var target: Ent = null
	var recs = null # recipes it can make, worked out when the layout changes
	var near: Array = [null, null, null, null]
	var pop := 0.0
	var ang := 0.0

var map := {}
var list: Array[Ent] = []
var lines: Array[Ent] = [] # belts and other movers, the end of each line first
var makers: Array[Ent] = []
var tick := 0
var version := 0
var dirty := true
var money := 60.0
var inv := {}
var up := {}
var sell_level := 1
var plate := 0
var rebirths := 0
var run_total := 0.0
var bps: Array = []
var undo_stack: Array = []
var hotbar: Array = []
var cfg := {"assembler": "gear", "block": D.COLORS[0], "glass": D.COLORS[6], "light": D.COLORS[4]}
var settings := {"autobuy": false}
var stats := {"total": 0.0, "pasted": 0, "sold": {}}
var goal := 0
var time := 0.0
var ring: Array[float] = []
var ring_t := 0.0

func _init() -> void:
	fresh_run()

func fresh_run() -> void:
	for e in map.values(): e.items.clear()
	map.clear()
	undo_stack.clear()
	touch()
	money = D.start_cash(rebirths)
	inv = D.STARTER.duplicate()
	hotbar = ["miner_iron", "belt", "seller", "", "", "", "", "", ""]
	up = {}
	sell_level = 1
	run_total = 0.0
	ring.resize(10)
	ring.fill(0.0)
	ring_t = 0.0

func touch() -> void:
	dirty = true
	version += 1

# ---- Upgrades ----
func lvl(t: String, w: String) -> int:
	return up[t][w] if up.has(t) else 1

func speed(t: String) -> float:
	return 1.0 + D.SPEED[lvl(t, "s") - 1] / 100.0

func bonus(t: String) -> float:
	return 1.0 + D.BONUS[lvl(t, "b") - 1] / 100.0

# Squares per second. The belt upgrade counts for everything that moves items.
func belt_speed() -> float:
	return D.BELT_SPEED * speed("belt")

func sell_mult() -> float:
	return D.SELL[sell_level - 1] / 100.0 * D.rebirth_mult(rebirths)

func up_cost(t: String, w: String) -> float:
	var l := lvl(t, w)
	if l >= D.MAX_LEVEL: return INF
	if t == "belt": return float(D.BELT_COST[l - 1]) if w == "s" else INF
	return roundf(float(D.PARTS[t].cost) * D.UP_COST[l - 1] * (D.BONUS_COST_MULT if w == "b" else 1.0))

func upgrade(t: String, w: String) -> bool:
	var c := up_cost(t, w)
	if not unlocked(t) or c > money: return false
	money -= c
	if not up.has(t): up[t] = {"s": 1, "b": 1}
	up[t][w] += 1
	return true

func sell_cost() -> float:
	return INF if sell_level >= D.MAX_LEVEL else float(D.SELL_COST[sell_level - 1])

func upgrade_sell() -> bool:
	var c := sell_cost()
	if c > money: return false
	money -= c
	sell_level += 1
	return true

func plate_cost() -> float:
	return float(D.PLATES[plate + 1].cost) if plate + 1 < D.PLATES.size() else INF

func upgrade_plate() -> bool:
	var c := plate_cost()
	if c > money: return false
	money -= c
	plate += 1
	version += 1
	return true

func half() -> int:
	return int(D.PLATES[plate].size) / 2

func unlocked(t: String) -> bool:
	return D.PARTS[t].tier <= rebirths

# ---- Shop and inventory ----
func count(t: String) -> int:
	return inv.get(t, 0)

func buy(t: String, n: int) -> bool:
	var c := float(D.PARTS[t].cost) * n
	if not unlocked(t) or c > money: return false
	money -= c
	give(t, n)
	return true

func give(t: String, n: int) -> void:
	inv[t] = count(t) + n

# The hotbar only shows what you have. Used up parts leave it, and parts you get
# take the first free slot from the left. keep = a part that stays for now, even at 0.
func tidy_hotbar(keep := "") -> bool:
	var old := hotbar.duplicate()
	for i in hotbar.size():
		if count(hotbar[i]) < 1 and hotbar[i] != keep: hotbar[i] = ""
	for t in D.PARTS:
		var free := hotbar.find("")
		if free < 0: break
		if count(t) > 0 and not hotbar.has(t): hotbar[free] = t
	return hotbar != old

# Put a part in a slot. If it was in another slot already, the two trade places.
func set_slot(i: int, t: String) -> void:
	var was := hotbar.find(t)
	if was >= 0: hotbar[was] = hotbar[i]
	hotbar[i] = t

func sell_back(t: String) -> float:
	var v := float(D.PARTS[t].cost) * count(t) * 0.5
	inv[t] = 0
	money += v
	return v

# ---- Placing ----
func at(c: Vector3i) -> Ent:
	return map.get(c)

func in_bounds(c: Vector3i) -> bool:
	var h := half()
	return c.x >= -h and c.x < h and c.z >= -h and c.z < h and c.y >= 0 and c.y < D.MAX_Y

func free_at(c: Vector3i) -> bool:
	return in_bounds(c) and not map.has(c)

func make(t: String, pos: Vector3i, d: int, r := "") -> Ent:
	var e := Ent.new()
	e.t = t
	e.k = KIND[D.PARTS[t].k]
	e.pos = pos
	e.d = d
	e.r = r if r != "" else cfg.get(t, "")
	e.maker = e.k == K.MINER or e.k == K.MACHINE
	e.conveyor = e.k in [K.BELT, K.LIFT, K.DROP, K.SPLIT, K.SORT]
	return e

func add(e: Ent) -> Ent:
	map[e.pos] = e
	touch()
	return e

# Returns "" when it worked, or the reason it did not
func place(t: String, pos: Vector3i, d: int, r := "") -> String:
	if not unlocked(t): return "locked"
	if not free_at(pos): return "blocked"
	if count(t) < 1:
		if not settings.autobuy: return "empty"
		if not buy(t, 1): return "money"
	inv[t] -= 1
	push_undo({"added": [add(make(t, pos, d, r))]})
	return ""

func _take(e: Ent) -> void:
	map.erase(e.pos)
	give(e.t, 1)
	e.items.clear()

func remove(ents: Array) -> int:
	var real := ents.filter(func(e): return at(e.pos) == e)
	if real.is_empty(): return 0
	for e in real: _take(e)
	touch()
	push_undo({"removed": real})
	return real.size()

# Copy: a list of parts measured from the corner of the selection
static func blueprint(ents: Array) -> Array:
	var m: Vector3i = ents[0].pos
	for e in ents: m = Vector3i(mini(m.x, e.pos.x), mini(m.y, e.pos.y), mini(m.z, e.pos.z))
	return ents.map(func(e): return {"t": e.t, "x": e.pos.x - m.x, "y": e.pos.y - m.y, "z": e.pos.z - m.z, "d": e.d, "r": e.r})

static func rotated(bp: Array, k: int) -> Array:
	var out := bp.map(func(b): return b.duplicate())
	for i in posmod(k, 4):
		for b in out:
			var x: int = b.x
			b.x = -b.z
			b.z = x
			b.d = (b.d + 1) % 4
	if out.is_empty(): return out
	var mx: int = out[0].x
	var mz: int = out[0].z
	for b in out:
		mx = mini(mx, b.x)
		mz = mini(mz, b.z)
	for b in out:
		b.x -= mx
		b.z -= mz
	return out

static func bp_cell(b: Dictionary, o: Vector3i) -> Vector3i:
	return Vector3i(b.x + o.x, b.y + o.y, b.z + o.z)

func quote(types: Array) -> Dictionary:
	var need := {}
	var missing := {}
	var cost := 0.0
	var locked := false
	for t in types:
		need[t] = need.get(t, 0) + 1
		if not unlocked(t): locked = true
	for t in need:
		var m: int = maxi(0, need[t] - count(t))
		if m > 0:
			missing[t] = m
			cost += m * float(D.PARTS[t].cost)
	return {"missing": missing, "cost": cost, "locked": locked}

func quote_bp(bp: Array) -> Dictionary:
	return quote(bp.map(func(b): return b.t))

func can_paste(bp: Array, o: Vector3i) -> bool:
	return bp.all(func(b): return free_at(bp_cell(b, o)))

func paste(bp: Array, o: Vector3i) -> Dictionary:
	var q := quote_bp(bp)
	if q.locked: return {"err": "locked", "cost": 0.0}
	if not can_paste(bp, o): return {"err": "blocked", "cost": 0.0}
	if q.cost > money: return {"err": "money", "cost": q.cost}
	money -= q.cost
	for t in q.missing: give(t, q.missing[t])
	var added := []
	for b in bp:
		inv[b.t] -= 1
		added.append(add(make(b.t, bp_cell(b, o), b.d, b.r)))
	push_undo({"added": added})
	stats.pasted += 1
	return {"err": "", "cost": q.cost}

# Move: ents[i] goes to spot bp[i] (same order as blueprint(ents))
func can_move(ents: Array, bp: Array, o: Vector3i) -> bool:
	var own := {}
	for e in ents: own[e] = true
	for b in bp:
		var c := bp_cell(b, o)
		if not in_bounds(c): return false
		var e := at(c)
		if e and not own.has(e): return false
	return true

func move(ents: Array, bp: Array, o: Vector3i, k: int) -> bool:
	if not can_move(ents, bp, o): return false
	var old := ents.map(func(e): return [e, e.pos, e.d])
	var spots := []
	for i in ents.size(): spots.append([ents[i], bp_cell(bp[i], o), bp[i].d])
	_relocate(spots, k)
	push_undo({"moved": old, "k": -k})
	return true

func _relocate(spots: Array, k: int) -> void:
	k = posmod(k, 4)
	for s in spots: map.erase(s[0].pos)
	for s in spots:
		var e: Ent = s[0]
		e.pos = s[1]
		e.d = s[2]
		for it in e.items:
			if it.f < 4: it.f = (it.f + k) % 4
			if it.o >= 0: it.o = (it.o + k) % 4
		map[e.pos] = e
	touch()

func push_undo(a: Dictionary) -> void:
	undo_stack.append(a)
	if undo_stack.size() > 300: undo_stack.pop_front()

func undo() -> String:
	if undo_stack.is_empty(): return "none"
	var a: Dictionary = undo_stack.pop_back()
	if a.has("added"):
		for e in a.added:
			if at(e.pos) == e: _take(e)
		touch()
	elif a.has("removed"):
		if not quote(a.removed.map(func(e): return e.t)).missing.is_empty():
			undo_stack.append(a)
			return "missing"
		for e in a.removed:
			inv[e.t] -= 1
			add(e)
	else:
		_relocate(a.moved, a.k)
	return "ok"

# ---- Rebirth ----
func can_rebirth() -> bool:
	return money >= D.rebirth_cost(rebirths)

func rebirth() -> bool:
	if not can_rebirth(): return false
	rebirths += 1
	fresh_run()
	return true

# ---- Simulation ----
func topology() -> void:
	dirty = false
	list.assign(map.values())
	for e in list:
		for i in 4: e.near[i] = map.get(e.pos + DIR[i])
		if e.k == K.MACHINE:
			e.recs = null
			e.recs = recipes(e)
		if e.k == K.LIFT:
			var a := at(e.pos + Vector3i.UP)
			e.target = a if a and a.k == K.LIFT else null
			e.top = e.target == null
			e.length = 1.0 if e.top else 1.5
		elif e.k == K.DROP:
			e.target = null
			var c := e.pos + Vector3i.DOWN
			while c.y >= 0:
				e.target = at(c)
				if e.target: break
				c.y -= 1
			var dist := float(e.pos.y - maxi(c.y, 0))
			e.length = 0.5 + maxf(0.0, dist - 0.7 if e.target and not e.target.conveyor else dist)
		for it in e.items: it.p = minf(it.p, e.length)
	_sort_lines()

# Items at the front must move first to make room for the ones behind them
func _sort_lines() -> void:
	lines.clear()
	makers.clear()
	var seen := {}
	for e in list:
		if e.maker: makers.append(e)
		if not e.conveyor or seen.has(e): continue
		seen[e] = true
		var stack: Array = [[e, _outs(e)]]
		while stack.size():
			var s: Array = stack[-1]
			if s[1].is_empty():
				lines.append(s[0])
				stack.pop_back()
				continue
			var n = s[1].pop_back()
			if n and n.conveyor and not seen.has(n):
				seen[n] = true
				stack.append([n, _outs(n)])

func _outs(e: Ent) -> Array:
	if e.k == K.SPLIT or e.k == K.SORT: return [e.near[e.d], e.near[(e.d + 1) % 4], e.near[(e.d + 3) % 4]]
	return [next_of(e, -1)[0]]

func recipes(e: Ent) -> Array:
	if e.recs != null: return e.recs
	if not D.PARTS[e.t].get("auto", false):
		return [D.RECIPES[e.r]] if D.RECIPES.has(e.r) else []
	return D.RECIPES.values().filter(func(r): return r.m == e.t and r.tier <= rebirths)

func wants(e: Ent, t: String) -> int:
	var q := 0
	for r in recipes(e): q = maxi(q, r["in"].get(t, 0))
	return q

# Can something moving in direction d get into this belt, lift, dropper or splitter?
func can_face(t: Ent, d: int) -> bool:
	match t.k:
		K.BELT:
			if d == UP or d == (t.d + 2) % 4: return false
		K.LIFT:
			if t.top and d == (t.d + 2) % 4: return false
		K.DROP:
			if d == UP: return false
		K.SPLIT, K.SORT:
			if d != t.d and d != DOWN: return false
	return true

func can_enter(t: Ent, it: Item, d: int) -> bool:
	if t == null: return false
	match t.k:
		K.SELLER: return true
		K.MINER, K.DECO: return false
		K.MACHINE:
			if d < 4 and d == (t.d + 2) % 4: return false
			var q := wants(t, it.t)
			return q > 0 and t.inp.get(it.t, 0) < q * 60
	if not can_face(t, d): return false
	var e0 := 0.0 if d < 4 else 0.5
	for o in t.items:
		if absf(o.p - e0) < D.GAP: return false
	return true

func push(t: Ent, it: Item, d: int) -> bool:
	if not can_enter(t, it, d): return false
	if t.k == K.SELLER:
		_sell(t, it)
		return true
	if t.k == K.MACHINE:
		t.inp[it.t] = t.inp.get(it.t, 0) + it.n
		return true
	it.p = 0.0 if d < 4 else 0.5
	it.f = d
	it.o = -1
	it.moving = true
	var i := t.items.size()
	while i > 0 and t.items[i - 1].p < it.p: i -= 1
	t.items.insert(i, it)
	return true

func _sell(e: Ent, it: Item) -> void:
	var v := float(D.ITEMS[it.t].v) * it.n * sell_mult()
	money += v
	run_total += v
	stats.total += v
	ring[0] += v
	stats.sold[it.t] = stats.sold.get(it.t, 0) + it.n
	e.pop += v

func income() -> float:
	var s := 0.0
	for i in range(1, ring.size()): s += ring[i]
	return s / (ring.size() - 1)

func _choose(e: Ent, it: Item) -> int:
	var outs: Array
	if e.k == K.SORT: outs = [e.d] if e.r == "" or e.r == it.t else [(e.d + 1) % 4, (e.d + 3) % 4]
	else: outs = [e.d, (e.d + 1) % 4, (e.d + 3) % 4]
	for i in outs.size():
		var o: int = outs[(e.rr + i) % outs.size()]
		if can_enter(e.near[o], it, o):
			e.rr = (e.rr + i + 1) % outs.size()
			return o
	return -1

func _hand_over(e: Ent, it: Item) -> bool:
	if e.k == K.SPLIT or e.k == K.SORT:
		if push(e.near[it.o], it, it.o): return true
		var alt := _choose(e, it)
		if alt >= 0: it.o = alt
		return false
	var to := next_of(e, it.o)
	return push(to[0], it, to[1])

# Where a part passes items on to: [part, direction]
func next_of(e: Ent, o: int) -> Array:
	if e.k == K.DROP: return [e.target, DOWN]
	if e.k == K.LIFT and not e.top: return [e.target, UP]
	var d := o if e.k == K.SPLIT or e.k == K.SORT else e.d
	return [e.near[d] if d >= 0 else null, d]

func _step_conveyor(e: Ent, v: float) -> void:
	var its := e.items
	var i := 0
	while i < its.size():
		var it := its[i]
		if it.tick == tick or not _advance(e, i, it, v): i += 1

# Move one item v squares along its path, through as many parts as that takes.
# Returns true when it left the part it started in.
func _advance(e: Ent, i: int, it: Item, v: float) -> bool:
	it.tick = tick
	it.moving = true
	var left := v
	var gone := false
	while true:
		var its := e.items
		var stop := e.length
		if i > 0: stop = minf(stop, its[i - 1].p - D.GAP)
		if it.o < 0 and (e.k == K.SPLIT or e.k == K.SORT) and minf(it.p + left, stop) >= 0.5:
			it.o = _choose(e, it)
			if it.o < 0: stop = 0.5
		var go := clampf(stop - it.p, 0.0, left)
		it.p += go
		left -= go
		if i > 0 or it.p < e.length - 1e-6:
			it.moving = left < v * 0.1
			return gone
		var to: Ent = next_of(e, it.o)[0]
		if not _hand_over(e, it):
			it.p = e.length
			it.moving = false
			return gone
		its.erase(it)
		gone = true
		if not to.conveyor or left <= 0.0: return true
		e = to
		i = e.items.find(it)
	return gone

func _step_maker(e: Ent, dt: float) -> void:
	var part: Dictionary = D.PARTS[e.t]
	var spd := speed(e.t)
	var bon := bonus(e.t)
	var held := 0
	for t in e.out: held += e.out[t]
	var cap := 40.0 * bon * maxf(1.0, spd / 4.0)
	e.prog += dt * spd / float(part.time)
	e.busy = false
	for guard in 400:
		if e.cur == null:
			if held >= cap:
				e.prog = 0.0
				e.why = "full"
				break
			if e.k == K.MINER:
				e.cur = {part.ore: 1}
			else:
				var rs := recipes(e)
				for r in rs:
					var ok := true
					for t in r["in"]:
						if e.inp.get(t, 0) < r["in"][t]:
							ok = false
							break
					if ok:
						e.cur = r["out"]
						for t in r["in"]: e.inp[t] -= r["in"][t]
						break
				if e.cur == null:
					e.prog = 0.0
					e.why = "wait" if rs.size() > 0 else "recipe"
					break
		e.busy = true
		e.why = "run"
		if e.prog < 1.0: break
		e.prog -= 1.0
		for t in e.cur:
			# Part items add up: a +15% bonus means an extra item every few jobs
			e.frac += e.cur[t] * bon + 1e-9
			var n := int(e.frac)
			e.frac -= n
			if n > 0: e.out[t] = e.out.get(t, 0) + n
			held += n
		e.cur = null
	for t in e.out:
		if push(e.near[e.d], Item.new(t, e.out[t]), e.d):
			e.out.erase(t)
			break

func set_recipe(e: Ent, r: String) -> void:
	e.r = r
	e.recs = null
	if e.maker:
		e.inp = {}
		e.cur = null
		e.prog = 0.0
	cfg[e.t] = r
	touch()

func step(dt: float) -> void:
	if dirty: topology()
	time += dt
	ring_t += dt
	while ring_t >= 1.0:
		ring_t -= 1.0
		ring.pop_back()
		ring.push_front(0.0)
	tick += 1
	var v := belt_speed() * dt
	for e in lines: if not e.items.is_empty(): _step_conveyor(e, v)
	for e in makers: _step_maker(e, dt)

# ---- Saving ----
func save_text() -> String:
	return JSON.stringify({
		"v": 1, "money": money, "inv": inv, "up": up, "sell_level": sell_level, "plate": plate, "run_total": run_total,
		"rebirths": rebirths, "bps": bps, "hotbar": hotbar, "cfg": cfg, "settings": settings, "stats": stats, "goal": goal,
		"ents": map.values().map(func(e): return [e.t, e.pos.x, e.pos.y, e.pos.z, e.d, e.r]),
	}, "", true, true)

func load_text(text: String) -> bool:
	var s = JSON.parse_string(text)
	if not (s is Dictionary) or int(s.get("v", 0)) != 1: return false
	# JSON turns every number into a decimal, so turn counts and levels back into whole numbers
	money = s.money
	run_total = s.run_total
	sell_level = clampi(int(s.sell_level), 1, D.MAX_LEVEL)
	plate = clampi(int(s.plate), 0, D.PLATES.size() - 1)
	rebirths = int(s.rebirths)
	goal = int(s.goal)
	inv = {}
	for t in s.inv: if D.PARTS.has(t): inv[t] = int(s.inv[t])
	up = {}
	for t in s.up: if D.PARTS.has(t): up[t] = {"s": int(s.up[t].s), "b": int(s.up[t].b)}
	hotbar = s.hotbar.map(func(t): return t if D.PARTS.has(t) else "")
	cfg.merge(s.cfg, true)
	settings.merge(s.settings, true)
	stats.total = s.stats.total
	stats.pasted = int(s.stats.pasted)
	stats.sold = {}
	for t in s.stats.sold: stats.sold[t] = int(s.stats.sold[t])
	bps = []
	for b in s.bps:
		var parts := []
		for q in b.parts: if D.PARTS.has(q.t): parts.append({"t": q.t, "x": int(q.x), "y": int(q.y), "z": int(q.z), "d": int(q.d), "r": q.r})
		if parts.size() > 0: bps.append({"name": b.name, "parts": parts})
	map.clear()
	undo_stack.clear()
	for a in s.ents:
		if D.PARTS.has(a[0]): add(make(a[0], Vector3i(int(a[1]), int(a[2]), int(a[3])), int(a[4]), a[5]))
	touch()
	return true
