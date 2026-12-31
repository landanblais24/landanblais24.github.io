-- Builds Workspace.Map from Config. Re-running replaces the whole Map folder.
local CS = game:GetService("CollectionService")
local Lighting = game:GetService("Lighting")
local folder = game.ReplicatedStorage.Shared:Clone()
local Config, Economy, Format = require(folder.Config), require(folder.Economy), require(folder.Format)
local rgb, M, V = Color3.fromRGB, Enum.Material, Vector3.new

-- Sizes in studs. A character is about 5 tall.
local PAD, GAP, ROW = 3.5, 5.2, 7 -- pad width, distance between pads, distance between rows
local LANE = 9 -- from the middle of the room to the first row
local WALL, DOOR_W, DOOR_H = 18, 7, 10
local SPARE = 12 -- free strip at the east end, for scenery
local STEP = 220 -- distance between rooms

local map = Instance.new("Folder"); map.Name = "Map"
local parent, origin
local function part(name, size, cf, color, mat, props)
	local p = Instance.new((props and props.Class) or "Part")
	p.Name, p.Size, p.Anchored, p.Color, p.Material = name, size, true, color, mat or M.SmoothPlastic
	p.TopSurface, p.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
	if typeof(cf) == "Vector3" then cf = CFrame.new(cf) end
	p.CFrame = CFrame.new(origin) * cf
	if props then for k, v in props do if k ~= "Class" then p[k] = v end end end
	p.Parent = parent
	return p
end
local function cyl(name, h, d, pos, color, mat, props) -- upright cylinder
	local pr = props or {}; pr.Shape = Enum.PartType.Cylinder
	return part(name, V(h, d, d), CFrame.new(pos) * CFrame.Angles(0, 0, math.pi / 2), color, mat, pr)
end
local function ball(name, d, pos, color, mat) return part(name, V(d, d, d), pos, color, mat, { Shape = Enum.PartType.Ball }) end
local function label(par, name, txt, size, pos, color, maxSize)
	local l = Instance.new("TextLabel")
	l.Name, l.Text, l.Size, l.Position, l.TextColor3 = name, txt, size, pos, color
	l.BackgroundTransparency, l.TextScaled, l.TextWrapped, l.Font = 1, true, true, Enum.Font.SourceSansSemibold
	local s = Instance.new("UIStroke"); s.Thickness = 1.5; s.Parent = l
	if maxSize then local c = Instance.new("UITextSizeConstraint"); c.MaxTextSize = maxSize; c.Parent = l end
	l.Parent = par
	return l
end
local function surface(p, face)
	local g = Instance.new("SurfaceGui"); g.Face = face; g.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud; g.PixelsPerStud = 50; g.LightInfluence = 0; g.Parent = p
	return g
end
local function board(name, title, body, pos, facing, w, h)
	local p = part(name, V(w, h, 0.6), CFrame.lookAt(pos, pos + facing), rgb(62, 34, 24), M.WoodPlanks)
	local g = surface(p, Enum.NormalId.Front)
	label(g, "Title", title, UDim2.fromScale(0.92, 0.2), UDim2.fromScale(0.04, 0.03), rgb(255, 255, 255))
	label(g, "Body", body, UDim2.fromScale(0.92, 0.7), UDim2.fromScale(0.04, 0.26), rgb(240, 240, 240), 44)
	return p
end

-- floor colour, floor material, wall colour, wall material, door glow
local THEME = {
	Start = { rgb(225, 222, 215), M.Pebble, rgb(235, 238, 242), M.SmoothPlastic, rgb(110, 230, 120) },
	River = { rgb(62, 120, 55), M.Grass, rgb(232, 236, 240), M.SmoothPlastic, rgb(110, 230, 120) },
	Forest = { rgb(45, 95, 45), M.Grass, rgb(215, 225, 215), M.SmoothPlastic, rgb(60, 180, 70) },
	Cave = { rgb(70, 66, 72), M.Slate, rgb(88, 82, 92), M.Slate, rgb(150, 110, 200) },
	Beach = { rgb(232, 208, 150), M.Sand, rgb(205, 232, 250), M.SmoothPlastic, rgb(250, 215, 110) },
	SandCave = { rgb(215, 180, 115), M.Sand, rgb(190, 150, 95), M.Sandstone, rgb(230, 180, 90) },
	Lagoon = { rgb(50, 110, 55), M.Grass, rgb(200, 235, 240), M.SmoothPlastic, rgb(80, 210, 220) },
	Ocean = { rgb(70, 185, 185), M.Sand, rgb(20, 60, 165), M.SmoothPlastic, rgb(50, 110, 240) },
	Volcano = { rgb(38, 34, 36), M.Basalt, rgb(62, 44, 42), M.Slate, rgb(255, 110, 30) },
	LavaCave = { rgb(48, 30, 28), M.Basalt, rgb(90, 32, 22), M.Slate, rgb(255, 70, 20) },
	Lab = { rgb(150, 155, 162), M.DiamondPlate, rgb(240, 243, 246), M.SmoothPlastic, rgb(190, 235, 255) },
	Blue = { rgb(10, 30, 215), M.SmoothPlastic, rgb(15, 45, 235), M.SmoothPlastic, rgb(40, 80, 255) },
	Testing = { rgb(20, 175, 115), M.SmoothPlastic, rgb(25, 215, 145), M.SmoothPlastic, rgb(40, 240, 160) },
	Desert = { rgb(222, 178, 70), M.Sand, rgb(245, 225, 175), M.Sandstone, rgb(255, 200, 60) },
	Crystal = { rgb(78, 40, 105), M.Slate, rgb(110, 40, 140), M.Slate, rgb(235, 90, 255) },
	Geode = { rgb(45, 60, 95), M.Slate, rgb(60, 85, 150), M.Slate, rgb(90, 200, 255) },
	Hotel = { rgb(214, 158, 78), M.Fabric, rgb(98, 28, 16), M.Wood, rgb(230, 190, 110) },
	Roof = { rgb(120, 122, 126), M.Pebble, rgb(70, 72, 78), M.Concrete, rgb(170, 175, 185) },
	HQ = { rgb(105, 105, 110), M.Concrete, rgb(18, 22, 120), M.SmoothPlastic, rgb(50, 60, 200) },
	Server = { rgb(24, 26, 30), M.DiamondPlate, rgb(36, 40, 46), M.Metal, rgb(60, 255, 120) },
	Tundra = { rgb(235, 242, 250), M.Snow, rgb(190, 215, 240), M.Ice, rgb(170, 220, 255) },
}
local MULTI = { rgb(15, 30, 225), rgb(215, 25, 45), rgb(245, 225, 40), rgb(165, 80, 215), rgb(238, 236, 230), rgb(70, 215, 230), rgb(105, 30, 215), rgb(240, 85, 215), rgb(255, 140, 40), rgb(60, 200, 90) }

-- Scenery. Each function fills the strip at the east end: x = middle of the strip, z = half the room depth.
-- The door lane (z -5 to 5) and the side door (z 9 to 17) must stay clear.
local rng = Random.new(7)
local function tree(x, z, s)
	cyl("Trunk", 6 * s, 1.3 * s, V(x, 3 * s, z), rgb(105, 70, 40), M.Wood)
	ball("Leaves", 6 * s, V(x, 8 * s, z), rgb(70, 190, 60), M.Grass)
	ball("Leaves", 4.4 * s, V(x + 1.4 * s, 10 * s, z + 0.5), rgb(85, 205, 70), M.Grass)
end
local function spikes(x, z, n, colors, lo, hi, transparency)
	for i = 1, n do
		local h = rng:NextNumber(lo, hi)
		part("Crystal", V(1.4, h, 1.4), CFrame.new(x + rng:NextNumber(-4, 4), h / 2 - 0.6, z + rng:NextNumber(-3.5, 3.5)) * CFrame.Angles(rng:NextNumber(-0.35, 0.35), rng:NextNumber(0, 3), rng:NextNumber(-0.35, 0.35)), colors[i % #colors + 1], M.Neon, { Transparency = transparency or 0.15 })
	end
end
local function rocks(x, z, color, mat)
	for _ = 1, 5 do
		local d = rng:NextNumber(2, 5)
		part("Rock", V(d, d * 0.8, d), CFrame.new(x + rng:NextNumber(-4, 4), d * 0.25, z + rng:NextNumber(-3, 3)) * CFrame.Angles(rng:NextNumber(0, 3), rng:NextNumber(0, 3), 0), color, mat)
	end
end
local function pool(x, z1, z2, color, mat, transparency)
	part("Pool", V(SPARE - 2, 0.3, z2 - z1), V(x, 0.1, (z1 + z2) / 2), color, mat, { Transparency = transparency, CanCollide = false })
end
local DECOR = {
	Start = function(x, z)
		local c = -z + 7
		for _, b in { { 5, 2 }, { 3.6, 5.6 }, { 2.6, 8.2 } } do ball("Snowman", b[1], V(x, b[2], c), rgb(250, 250, 252)) end
		cyl("HatBrim", 0.3, 3, V(x, 9.3, c), rgb(20, 20, 22)); cyl("Hat", 1.8, 2, V(x, 10.3, c), rgb(20, 20, 22))
		part("Nose", V(1.2, 0.3, 0.3), V(x - 1.7, 8.2, c), rgb(245, 130, 40))
		for _, s in { -0.5, 0.5 } do ball("Eye", 0.35, V(x - 1.15, 8.7, c + s), rgb(15, 15, 15)) end
	end,
	River = function(x, z)
		part("Water", V(9, 0.3, z * 2), V(x, 0.05, 0), rgb(30, 90, 215), M.Glass, { Transparency = 0.15, CanCollide = false })
		for _, s in { -1, 1 } do part("Bank", V(1, 0.4, z * 2), V(x + s * 5, 0.1, 0), rgb(225, 200, 135), M.Sand, { CanCollide = false }) end
		part("Bridge", V(12, 0.4, 8), V(x, 0.3, 0), rgb(95, 62, 38), M.WoodPlanks)
		for _, s in { -1, 1 } do
			part("Rail", V(12, 0.4, 0.4), V(x, 2.6, s * 4.2), rgb(80, 50, 30), M.Wood)
			for _, px in { -5, 0, 5 } do part("Post", V(0.4, 2.4, 0.4), V(x + px, 1.4, s * 4.2), rgb(80, 50, 30), M.Wood) end
		end
	end,
	Forest = function(x, z) tree(x - 1, -8, 1); tree(x + 2, -z + 4, 1.15); tree(x, z - 3, 0.9) end,
	Cave = function(x, z) rocks(x, -10, rgb(95, 90, 100), M.Slate); spikes(x, z - 5, 5, { rgb(150, 110, 220) }, 2, 6) end,
	Beach = function(x, z)
		pool(x, -z, -7, rgb(40, 140, 235), M.Glass, 0.2)
		cyl("PalmTrunk", 9, 1, V(x - 5, 4.5, -8), rgb(150, 105, 60), M.Wood)
		for i = 0, 5 do part("Frond", V(1.4, 0.3, 5), CFrame.new(x - 5, 9, -8) * CFrame.Angles(0, i * math.pi / 3, 0) * CFrame.Angles(math.rad(-18), 0, 0) * CFrame.new(0, 0, -2.5), rgb(70, 190, 70), M.Grass) end
	end,
	SandCave = function(x, z) rocks(x, -11, rgb(200, 160, 100), M.Sandstone); rocks(x, z - 6, rgb(185, 145, 90), M.Sandstone) end,
	Lagoon = function(x, z) pool(x, -z, -7, rgb(30, 190, 200), M.Glass, 0.2); tree(x - 4, -9, 0.8) end,
	Ocean = function(x, z)
		for i = 1, 9 do
			local h = rng:NextNumber(2.5, 7)
			cyl("Coral", h, rng:NextNumber(0.8, 1.6), V(x + rng:NextNumber(-4, 4), h / 2, (if i % 2 == 0 then 1 else -1) * rng:NextNumber(8, z - 3)), ({ rgb(255, 110, 130), rgb(255, 170, 60), rgb(200, 100, 240) })[i % 3 + 1], M.Pebble)
		end
	end,
	Volcano = function(x, z)
		local c = -z / 2 - 4
		for i = 0, 5 do cyl("Cone", 1.7, 11.5 - i * 1.6, V(x, 0.85 + i * 1.7, c), rgb(60 - i * 3, 40, 38), M.Basalt) end
		cyl("Lava", 0.4, 2.8, V(x, 10.3, c), rgb(255, 95, 20), M.Neon)
		pool(x, 21, z - 2, rgb(255, 80, 15), M.Neon, 0)
	end,
	LavaCave = function(x, z) pool(x, -z + 1, -8, rgb(255, 80, 15), M.Neon, 0); rocks(x, z - 6, rgb(50, 35, 34), M.Basalt) end,
	Lab = function(x, z)
		for i, c in { -9, -19, -29, 23, 33 } do
			if math.abs(c) < z - 4 then
				cyl("TankBase", 1, 5, V(x, 0.5, c), rgb(70, 75, 85), M.Metal)
				cyl("TankFluid", 6.5, 3.6, V(x, 4.2, c), ({ rgb(90, 255, 140), rgb(90, 200, 255), rgb(255, 120, 230), rgb(255, 220, 90), rgb(255, 60, 60) })[i], M.Neon)
				cyl("TankGlass", 7, 4.4, V(x, 4.5, c), rgb(220, 240, 255), M.Glass, { Transparency = 0.7 })
				cyl("TankTop", 1, 5, V(x, 8.5, c), rgb(70, 75, 85), M.Metal)
			end
		end
	end,
	Blue = function(x, z) for _, s in { -1, 1 } do part("Block", V(5, 5, 5), CFrame.new(x, 2.5, s * 12) * CFrame.Angles(0, 0.4, 0), rgb(60, 120, 255), M.Neon) end end,
	Testing = function(x, z) for i = 0, 2 do part("Step", V(6 - i * 1.6, 1.6, 6 - i * 1.6), V(x, 0.8 + i * 1.6, -11), rgb(240, 240 - i * 60, 90), M.SmoothPlastic) end end,
	Desert = function(x, z)
		for i = 0, 5 do part("Pyramid", V(11 - i * 1.8, 1.2, 11 - i * 1.8), V(x, 0.6 + i * 1.2, -13), rgb(225, 190, 110), M.Sandstone) end
		cyl("Cactus", 7, 1.5, V(x, 3.5, 11), rgb(60, 140, 60), M.Grass)
		for _, s in { -1, 1 } do part("CactusArm", V(2, 0.9, 0.9), V(x + s * 1.4, 3.6, 11), rgb(60, 140, 60), M.Grass); part("CactusArm", V(0.9, 2, 0.9), V(x + s * 2.2, 4.7, 11), rgb(60, 140, 60), M.Grass) end
	end,
	Crystal = function(x, z) for _, s in { -1, 1 } do spikes(x, s * 12, 7, { rgb(235, 90, 255), rgb(120, 90, 255), rgb(90, 230, 255) }, 4, 11) end end,
	Geode = function(x, z) for _, s in { -1, 1 } do spikes(x, s * 12, 7, { rgb(90, 200, 255), rgb(170, 120, 255) }, 3, 9, 0.25) end end,
	Hotel = function(x, z)
		for _, s in { -1, 1 } do
			part("BrickPanel", V(0.4, WALL, z - 8), V(x + SPARE / 2 - 0.3, WALL / 2, s * (z / 2 + 4)), rgb(205, 25, 25), M.Brick)
			part("Sofa", V(3, 1.4, 7), V(x + 1, 0.7, s * 12), rgb(60, 20, 90), M.Fabric)
			part("SofaBack", V(1, 3.4, 7), V(x + 3, 1.7, s * 12), rgb(60, 20, 90), M.Fabric)
		end
	end,
	Roof = function(x, z)
		part("Vent", V(6, 4, 6), V(x, 2, -12), rgb(150, 155, 160), M.Metal)
		cyl("Fan", 0.4, 4.6, V(x, 4.2, -12), rgb(50, 52, 56), M.Metal)
		cyl("Antenna", 15, 0.4, V(x, 7.5, 12), rgb(200, 200, 205), M.Metal); ball("Beacon", 1, V(x, 15.3, 12), rgb(255, 40, 40), M.Neon)
	end,
	HQ = function(x, z)
		part("Tower", V(6, 16, 6), V(x, 8, -12), rgb(12, 12, 16), M.SmoothPlastic)
		for y = 3, 13, 5 do for _, dz in { -1.5, 1.5 } do part("Window", V(0.2, 2.4, 1.8), V(x - 3.05, y, -12 + dz), if y == 8 then rgb(255, 230, 40) else rgb(140, 10, 10), M.Neon) end end
	end,
	Server = function(x, z)
		for _, c in { -9, -14, 9, 14 } do
			if math.abs(c) < z - 2 then
				part("Rack", V(4, 9, 3), V(x, 4.5, c), rgb(15, 16, 18), M.Metal)
				for y = 1.5, 7.5, 1.5 do part("Light", V(0.2, 0.3, 2.2), V(x - 2.05, y, c), if (y * 2 + c) % 2 < 1 then rgb(60, 255, 120) else rgb(60, 160, 255), M.Neon) end
			end
		end
	end,
	Tundra = function(x, z) spikes(x, -12, 6, { rgb(190, 235, 255) }, 3, 9, 0.3); rocks(x, 12, rgb(245, 250, 255), M.Snow) end,
}

-- Split an area's pads into rows. Each stat stays together; short groups share a row.
local function rowsOf(a, width)
	local rows, used = {}, math.huge
	for _, g in Economy.groups(a) do
		local size = math.ceil(#g / math.ceil(#g / width))
		for from = 1, #g, size do
			local n = math.min(size, #g - from + 1)
			local start = used + 1 -- one empty slot between groups
			if start + n > width then table.insert(rows, { n = 0, pads = {} }); start = 0 end
			local row = rows[#rows]
			for i = 0, n - 1 do table.insert(row.pads, { slot = start + i, pad = g[from + i] }) end
			used = start + n
			row.n = used
		end
	end
	return rows
end

local info, main, sides = {}, {}, {}
for a, area in Config.Areas do
	local rows = rowsOf(a, area.Width)
	local half = math.ceil(#rows / 2)
	local widest = 0
	for _, r in rows do widest = math.max(widest, r.n) end
	info[a] = { rows = rows, half = half, hx = widest * GAP / 2 + 3 + SPARE / 2, hz = math.max(LANE + ROW * (half - 1) + 4, 21) }
	if area.Side then sides[area.Side] = a else table.insert(main, a) end
end
for i, a in main do
	info[a].origin, info[a].prev, info[a].next = V((i - 1) * STEP, 0, 0), main[i - 1], main[i + 1]
	if sides[a] then info[sides[a]].origin, info[sides[a]].prev = V((i - 1) * STEP, 0, STEP), a end
end

local SIDE_Z = 13
local function door(a, target, east, z)
	local me, to = info[a], info[target]
	local s = if east then 1 else -1
	local x = s * (me.hx - 0.4)
	for _, d in { -1, 1 } do part("Frame", V(1.4, DOOR_H, 1), V(x, DOOR_H / 2, z + d * (DOOR_W / 2 + 0.5)), rgb(248, 248, 250)) end
	part("Frame", V(1.4, 1, DOOR_W + 2), V(x, DOOR_H + 0.5, z), rgb(248, 248, 250))
	local area = Config.Areas[target]
	local p = part("Portal", V(0.6, DOOR_H, DOOR_W), V(x, DOOR_H / 2, z), THEME[area.Theme][5], M.Neon, { Transparency = 0.35, CanCollide = false })
	-- arrive just inside the matching door of the other room, facing into it
	local arriveEast = not east
	local az = if arriveEast and Config.Areas[a].Side == target then SIDE_Z else 0
	local at = to.origin + V((if arriveEast then 1 else -1) * (to.hx - 6), 3.2, az)
	p:SetAttribute("Target", target)
	p:SetAttribute("Destination", CFrame.lookAt(at, at + V(if arriveEast then -1 else 1, 0, 0)))
	CS:AddTag(p, "Portal")
	local g = surface(p, if east then Enum.NormalId.Left else Enum.NormalId.Right)
	label(g, "Name", area.Name, UDim2.fromScale(0.92, 0.22), UDim2.fromScale(0.04, 0.16), rgb(255, 255, 255))
	label(g, "Req", if east then "Requirement:" else "Go back", UDim2.fromScale(0.9, 0.1), UDim2.fromScale(0.05, 0.45), rgb(255, 255, 255))
	if east then label(g, "Level", "Level " .. area.Level .. "+", UDim2.fromScale(0.9, 0.14), UDim2.fromScale(0.05, 0.57), rgb(255, 50, 110)) end
end

local padCount, multiN = 0, 0
for a, area in Config.Areas do
	local me = info[a]
	local HX, HZ = me.hx, me.hz
	local model = Instance.new("Folder"); model.Name = string.format("%02d %s", a, area.Name); model.Parent = map
	parent, origin = model, me.origin
	local t = THEME[area.Theme]
	part("Floor", V(HX * 2, 2, HZ * 2), V(0, -1, 0), t[1], t[2])
	for _, s in { -1, 1 } do
		part("Wall", V(HX * 2 + 2, WALL + 2, 1), V(0, WALL / 2 - 1, s * (HZ + 0.5)), t[3], t[4])
		part("Wall", V(1, WALL + 2, HZ * 2), V(s * (HX + 0.5), WALL / 2 - 1, 0), t[3], t[4])
	end
	DECOR[area.Theme](HX - SPARE / 2, HZ)

	me.spot = {}
	for r, row in me.rows do
		-- first half of the rows from the north wall inwards, the rest from the middle out to the south wall.
		-- Special pads come last, so they end up against the wall, behind the normal ones.
		local z = if r <= me.half then -(HZ - 4) + (r - 1) * ROW else (HZ - 4) - (#me.rows - r) * ROW
		for _, item in row.pads do
			local p = item.pad
			local color = Config.Tiers[Economy.Index[p.Tier]].Color
			if p.Tier == "Multi" and not p.Need then color = MULTI[(multiN // 5) % #MULTI + 1]; multiN += 1 end
			local pos = V(-HX + 4.5 + item.slot * GAP, 0.2, z)
			local pad = part(p.Tier .. " " .. (if p.Free then "free" else Format.num(p.Cost)), V(PAD, 0.4, PAD), pos, color, if p.Best then M.Neon else nil)
			table.insert(me.spot, pos)
			for k, v in p :: any do pad:SetAttribute(k, v) end
			CS:AddTag(pad, "Pad")
			padCount += 1
			local bb = Instance.new("BillboardGui")
			local rowsShown = if p.Need then 3 else 2
			bb.Name, bb.Size, bb.StudsOffsetWorldSpace, bb.MaxDistance, bb.LightInfluence = "Label", UDim2.fromScale(4.9, 0.85 * rowsShown), V(0, 0.9 + 0.425 * rowsShown, 0), 80, 0
			bb.Parent = pad
			local h = 1 / rowsShown
			if p.Need then label(bb, "Need", "", UDim2.fromScale(1, h * 0.8), UDim2.fromScale(0, 0.04), rgb(255, 255, 255)) end
			label(bb, "Cost", if p.Free then "Get free" else Format.num(p.Cost), UDim2.fromScale(1, h), UDim2.fromScale(0, 1 - h * 2), if p.Free then rgb(255, 255, 255) else Config.Tiers[Economy.Index[p.Tier] - 1].Color)
			label(bb, "Gain", Format.num(p.Gain), UDim2.fromScale(1, h), UDim2.fromScale(0, 1 - h), Config.Tiers[Economy.Index[p.Tier]].Color)
		end
	end

	if me.prev then door(a, me.prev, false, 0) end
	if me.next then door(a, me.next, true, 0) end
	if sides[a] then door(a, sides[a], true, SIDE_Z) end

	-- a sign by the entrance: what each stat sold here multiplies
	local lines, seen = {}, {}
	for _, row in me.rows do
		for _, item in row.pads do
			local tier = item.pad.Tier
			if not seen[tier] and not item.pad.Need and tier ~= "Multi" then
				seen[tier] = true
				local i, b = Economy.Index[tier], {}
				for j = i - 1, 1, -1 do
					local x = (Config.Tiers[i].Boosts :: any)[Config.Tiers[j].Key]
					if x then table.insert(b, "x" .. x .. " " .. Config.Tiers[j].Name) end
				end
				table.insert(lines, "1 " .. Config.Tiers[i].Name .. " = " .. table.concat(b, ", "))
			end
		end
	end
	board("BoostSign", "Boosts", table.concat(lines, "\n"), V(-HX + 0.3, 10, -12), V(1, 0, 0), 12, 8)
end

local first = info[1]
parent, origin = map:FindFirstChild(string.format("%02d %s", 1, Config.Areas[1].Name)), V(0, 0, 0)
local mid = -SPARE / 2
board("UpdateBoard", "Updates", Config.Updates, V(mid - 12, 12, -first.hz + 0.3), V(0, 0, 1), 20, 8)
local ev = {}
for _, t in Config.Tiers do local b = (Config.Event.Boosts :: any)[t.Key]; if b then table.insert(ev, "x" .. b .. " " .. t.Name) end end
board("EventBoard", if Config.Event.Enabled then Config.Event.Name else "No event", if Config.Event.Enabled then table.concat(ev, ", ") else "Check back soon!", V(mid + 12, 12, -first.hz + 0.3), V(0, 0, 1), 20, 8)
for i, k in { { "TopLevel", "Highest Level" }, { "TopDonated", "Top Donators" } } do
	local b = board(k[1], k[2], "Nobody yet", V(mid - 12 + (i - 1) * 24, 12, first.hz - 0.3), V(0, 0, -1), 18, 9)
	b:SetAttribute("Kind", k[1]); CS:AddTag(b, "Leaderboard")
end
local start = V(-first.hx + 14, 0.1, 0)
part("Spawn", V(6, 0.2, 6), CFrame.lookAt(start, V(first.spot[1].X, 0.1, first.spot[1].Z)), rgb(200, 205, 210), M.SmoothPlastic, { Class = "SpawnLocation", Neutral = true, Duration = 0 })
local dir = (V(first.spot[1].X, 0, first.spot[1].Z) - V(start.X, 0, start.Z))
for i = 1, 2 do -- arrows from the spawn to the first pad
	local at = V(start.X, 0.08, start.Z) + dir * (0.24 + i * 0.17)
	local cf = CFrame.lookAt(at, at + dir)
	for _, s in { -1, 1 } do part("Arrow", V(0.6, 0.1, 2), cf * CFrame.new(s * 0.6, 0, 0) * CFrame.Angles(0, s * math.rad(40), 0), rgb(255, 255, 255), M.Neon, { CanCollide = false }) end
end

for _, n in { "Map", "Baseplate", "SpawnLocation" } do local x = workspace:FindFirstChild(n); if x then x:Destroy() end end
map.Parent = workspace
Lighting.ClockTime, Lighting.Brightness, Lighting.GlobalShadows = 13, 2, true
Lighting.Ambient, Lighting.OutdoorAmbient = rgb(110, 110, 118), rgb(150, 150, 158)
folder:Destroy()
local sizes = {}
for a, i in info do table.insert(sizes, string.format("%s %dx%d", Config.Areas[a].Name, i.hx * 2, i.hz * 2)) end
return padCount .. " pads, " .. #map:GetDescendants() .. " instances | " .. table.concat(sizes, ", ")
