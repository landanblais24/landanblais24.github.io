--!strict
-- Pure game rules: used by the server (real), the client (labels) and the balance bot.
-- Every stat, price and gain here is a log10 (see Format).
local Config = require(script.Parent:WaitForChild("Config"))
local Format = require(script.Parent:WaitForChild("Format"))
local Economy = {}

export type State = { v: { [string]: number }, ach: { [string]: boolean }, reality: number }
export type Pad = {
	Area: number, Tier: string, Cost: number, Gain: number, Free: boolean?,
	Need: string?, NeedMin: number?, OrUp: boolean?, Best: boolean?, Cap: string?, CapMin: number?,
}

local ZERO, EPS = Format.Zero, 1e-9
local Tiers = Config.Tiers
local index: { [string]: number } = {}
for i, t in Tiers do index[t.Key] = i end
Economy.Index = index

local function parseAll(t: any): { [string]: number }
	local out = {}
	for k, v in t do
		assert(index[k], "unknown stat " .. tostring(k))
		out[k] = Format.parse(v)
	end
	return out
end
-- boostedBy[key] = every higher stat that multiplies this one
local boostedBy: { [string]: { { key: string, log: number } } } = {}
for _, t in Tiers do boostedBy[t.Key] = {} end
for _, t in Tiers do
	for key, log in parseAll(t.Boosts) do table.insert(boostedBy[key], { key = t.Key, log = log }) end
end
local event = parseAll(Config.Event.Boosts)
local achBoosts, realityBoosts = {}, {}
for _, a in Config.Achievements do achBoosts[a.Id] = parseAll(a.Boosts) end
for i, r in Config.Reality do realityBoosts[i] = parseAll(r.Boosts) end

local function add(a: number, b: number): number
	local hi, lo = math.max(a, b), math.min(a, b)
	if lo <= ZERO + 0.01 or hi - lo > 17 then return hi end
	return hi + math.log10(1 + 10 ^ (lo - hi))
end
local function sub(a: number, b: number): number
	if b >= a - EPS then return ZERO end
	return math.max(ZERO, a + math.log10(1 - 10 ^ (b - a)))
end
Economy.add = add
Economy.minus = sub

function Economy.wipe(s: State)
	for _, t in Tiers do s.v[t.Key] = ZERO end
	s.v.Multi = 0 -- 10^0 = 1
end
function Economy.newState(): State
	local s = { v = {}, ach = {}, reality = 0 }
	Economy.wipe(s)
	return s
end

-- Groups of pads per area: { { Tier, Pads }, ... }, in the order they are laid out.
local function ownGroups(area: number): { { Pad } }
	local out = {}
	for _, g in Config.Areas[area].Pads :: any do
		local pads = {}
		for cost, gain in (g[2] :: string):gmatch("(%S+)>(%S+)") do
			table.insert(pads, { Area = area, Tier = g[1], Cost = Format.parse(cost), Gain = Format.parse(gain) })
		end
		table.insert(out, pads)
	end
	local extra = {}
	for _, e in (Config.Areas[area] :: any).Extra or {} do
		local p: any = { Area = area, Tier = e.Tier, Gain = Format.parse(e.Gain), Free = e.Cost == nil }
		p.Cost = if e.Cost then Format.parse(e.Cost) else ZERO
		p.Need, p.NeedMin = e.Need[1], Format.parse(e.Need[2])
		if e.Below1 then p.Cap, p.CapMin = e.Below1, 0 end
		table.insert(extra, p)
	end
	if #extra > 0 then table.insert(out, extra) end
	return out
end

-- earlier[area][stat] = every pad for that stat in the areas before it, best gain first (see Config.CatchUp).
local earlier: { { [string]: { Pad } } } = {}
local topBefore: { number } = {}
for area in Config.Areas do
	local byStat, top = {}, 0
	for a = 1, if Config.CatchUp then area - 1 else 0 do
		for _, g in ownGroups(a) do
			for _, p in g do
				byStat[p.Tier] = byStat[p.Tier] or {}
				table.insert(byStat[p.Tier], p)
				if not p.Need then top = math.max(top, index[p.Tier]) end
			end
		end
	end
	for _, list in byStat do table.sort(list, function(a, b) return a.Gain > b.Gain end) end
	earlier[area], topBefore[area] = byStat, top
end

local function cheapest(list: { Pad }): Pad -- the cheapest normal pad
	local best: Pad? = nil
	for _, p in list do if not p.Need and (not best or p.Cost < best.Cost) then best = p end end
	return best or list[#list]
end
function Economy.groups(area: number): { { Pad } }
	local out, best = ownGroups(area), {}
	for i = 2, topBefore[area] do
		local list = earlier[area][Tiers[i].Key]
		if list then
			local cheap = cheapest(list)
			table.insert(best, { Area = area, Tier = Tiers[i].Key, Cost = cheap.Cost, Gain = cheap.Gain, Free = false, Best = true, Need = Tiers[topBefore[area]].Key, NeedMin = 0, OrUp = true })
		end
	end
	if #best > 0 then table.insert(out, best) end
	return out
end
function Economy.pads(): { Pad }
	local out = {}
	for a in Config.Areas do
		for _, g in Economy.groups(a) do for _, p in g do table.insert(out, p) end end
	end
	return out
end

-- log10 of what 1 base gain of this stat is really worth to this player.
function Economy.gainMult(s: State, key: string): number
	local m = math.log10(Config.GainBoost) + (if Config.Event.Enabled then event[key] or 0 else 0)
	for id, b in achBoosts do if s.ach[id] then m += b[key] or 0 end end
	for i = 1, math.min(s.reality, #realityBoosts) do m += realityBoosts[i][key] or 0 end
	for _, b in boostedBy[key] do
		local v = s.v[b.key]
		if v > ZERO + 0.01 then m += v + b.log end
	end
	return m
end

function Economy.income(s: State): number -- Cash per second
	return math.log10(Config.BaseIncome * Config.PayoutsPerSecond) + Economy.gainMult(s, "Cash")
end

function Economy.level(s: State): number
	local sum = 0
	for _, t in Tiers do
		local v = s.v[t.Key]
		sum += if v > 15 then v * 2.302585093 else math.log(1 + 10 ^ v)
	end
	return 1 + 0.11 * sum
end

function Economy.earn(s: State, dt: number)
	if dt > 0 then s.v.Cash = add(s.v.Cash, Economy.income(s) + math.log10(dt)) end
end

function Economy.has(s: State, key: string, min: number): boolean
	return s.v[key] >= min - EPS
end
-- Special pads only work while you own enough of one stat (and sometimes none of another).
function Economy.allowed(s: State, pad: any): boolean
	if pad.Need then
		local ok = Economy.has(s, pad.Need, pad.NeedMin)
		if pad.OrUp then -- any higher stat counts too
			for j = index[pad.Need] + 1, #Tiers do ok = ok or Economy.has(s, Tiers[j].Key, pad.NeedMin) end
		end
		if not ok then return false end
	end
	if pad.Cap and Economy.has(s, pad.Cap, pad.CapMin) then return false end
	return true
end
-- What the label shows and what you get. Prices never change; gains grow with your boosts.
local function usable(s: State, p: any): boolean
	return Economy.allowed(s, p) and (p.Free or Economy.has(s, Tiers[index[p.Tier] - 1].Key, p.Cost))
end
-- The pad this one stands for right now: itself, or for a "best old button" the best earlier pad you can use.
function Economy.offer(s: State, pad: any): any
	if not pad.Best then return pad end
	local list = earlier[pad.Area][pad.Tier]
	for _, p in list do if usable(s, p) then return p end end
	return cheapest(list) -- nothing usable yet
end
function Economy.gain(s: State, pad: any): number
	return Economy.offer(s, pad).Gain + Economy.gainMult(s, pad.Tier)
end

-- Tries to use one pad. Returns true if it worked.
function Economy.buy(s: State, pad: any): boolean
	if not Economy.allowed(s, pad) then return false end
	pad = Economy.offer(s, pad)
	if not Economy.allowed(s, pad) then return false end
	local i = index[pad.Tier]
	local amount = Economy.gain(s, pad)
	if not pad.Free then
		local below = Tiers[i - 1].Key
		if not Economy.has(s, below, pad.Cost) then return false end
		if i == 2 then
			s.v.Cash = sub(s.v.Cash, pad.Cost)
		else
			for j = 1, i - 1 do s.v[Tiers[j].Key] = ZERO end
			s.v.Multi = 0
		end
	end
	s.v[pad.Tier] = add(s.v[pad.Tier], amount)
	return true
end

return Economy
