extends RefCounted
## Watches how busy every machine is, to find what the factory is short of.
## Only looks at the Sim and never changes it, so players don't have to agree on this.

const SETTLE := 50          # ticks before we say anything about a machine
const MEMORY := 150.0       # ticks it looks back, roughly
const SHORT := 0.25         # waiting more than this part of the time counts as falling behind


class Seen:
	var id := ""
	var n := 0              # ticks watched
	var work := 0.0         # parts of the time, together 1
	var wait := 0.0
	var block := 0.0
	var item := -1          # what it is usually missing, -1 = can't tell
	var makes := -1


var at := {}                # cell -> Seen


func clear() -> void:
	at.clear()


func tick(sim: Sim) -> void:
	for c in sim.grid:
		var b: Sim.B = sim.grid[c]
		if b.plan or (b.kind != Data.MACH and b.kind != Data.GEN):
			continue
		var e: Seen = at.get(c)
		if e == null or e.id != b.id:
			e = Seen.new()
			e.id = b.id
			at[c] = e
		e.n += 1
		var k := maxf(1.0 / e.n, 1.0 / MEMORY)
		e.work += ((1.0 if b.status == Sim.ST_WORK else 0.0) - e.work) * k
		e.wait += ((1.0 if b.status == Sim.ST_WAIT else 0.0) - e.wait) * k
		e.block += ((1.0 if b.status == Sim.ST_BLOCK else 0.0) - e.block) * k
		if b.kind == Data.GEN:
			e.makes = Data.buildings[b.id].item
			continue
		if b.cur >= 0 or b.cfg >= 0:
			e.makes = Data.recipes[b.id][b.cur if b.cur >= 0 else b.cfg].out
		elif b.out_t >= 0:
			e.makes = b.out_t
		if b.status == Sim.ST_WAIT:
			var m := sim.missing(b)
			e.item = m[0] if not m.is_empty() else -1
	if sim.tick % 20 == 0:
		for c in at.keys():
			if not sim.grid.has(c) or sim.grid[c].id != at[c].id:
				at.erase(c)


func is_short(c: Vector3i) -> bool:
	var e: Seen = at.get(c)
	return e != null and e.n >= SETTLE and e.wait > SHORT


func shortages() -> Array:
	## What the factory is short of: [item, machines waiting, root, why]. "root" ones are where the trouble
	## starts; the others are only short because something before them is. Those come last.
	var sum := {}
	for c in at:
		var e: Seen = at[c]
		if is_short(c) and e.item >= 0:
			var s: Array = sum.get(e.item, [0, 0.0])
			sum[e.item] = [s[0] + 1, s[1] + e.wait]
	var out := []
	for t in sum:
		var r := reason(t)
		out.append([t, sum[t][0], r[0], r[1], sum[t][1]])
	out.sort_custom(func(a: Array, b: Array) -> bool:
		if a[2] != b[2]:
			return a[2]
		return a[4] > b[4] if a[4] != b[4] else a[0] < b[0])
	return out


func reason(t: int) -> Array:
	## Why there isn't enough of item t: [does the trouble start here, what to do].
	var n := 0
	var wait := 0.0
	var block := 0.0
	var who := ""
	for c in at:
		var e: Seen = at[c]
		if e.makes == t:
			n += 1
			wait += e.wait
			block += e.block
			who = Data.buildings[e.id].name
	if n == 0:
		return [true, "Nothing makes it yet. You need a %s" % maker(t)]
	if wait / n > SHORT:
		return [false, "The %s that makes it is short too" % who]
	if block / n > SHORT:
		return [true, "The %s makes enough, but it doesn't all get there" % who]
	return [true, "The %s can't keep up. %s" % [who, "Add another" if who.ends_with(" Generator") else "Upgrade it or add another"]]


static func maker(t: int) -> String:
	for id in Data.buildings:
		if Data.buildings[id].kind == Data.GEN and Data.buildings[id].item == t:
			return Data.buildings[id].name
	for id in Data.recipes:
		for r in Data.recipes[id]:
			if r.out == t:
				return Data.buildings[id].name
	return "machine for it"
