--!strict
-- Menus, overhead stats and per-player pad labels.
local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local CS = game:GetService("CollectionService")
local TS = game:GetService("TweenService")
local Lighting = game:GetService("Lighting")
local Shared = RS:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Economy = require(Shared:WaitForChild("Economy"))
local Format = require(Shared:WaitForChild("Format"))
local remotes = RS:WaitForChild("Remotes")
local Action = remotes:WaitForChild("Action") :: RemoteEvent
local Toast = remotes:WaitForChild("Toast") :: RemoteEvent
local me = Players.LocalPlayer
local FONT = Enum.Font.SourceSans
local rgb = Color3.fromRGB
local WHITE, BLACK = rgb(255, 255, 255), rgb(0, 0, 0)

local function make(class: string, props: { [string]: any }, parent: Instance?): any
	local o = Instance.new(class) :: any
	for k, v in props do o[k] = v end
	o.Parent = parent
	return o
end
local function round(o: Instance, px: number, stroke: Color3?)
	make("UICorner", { CornerRadius = UDim.new(0, px) }, o)
	if stroke then make("UIStroke", { Color = stroke, Thickness = 1.5, ApplyStrokeMode = Enum.ApplyStrokeMode.Border }, o) end
end
local function gradient(o: Instance, a: Color3, b: Color3, rot: number)
	make("UIGradient", { Color = ColorSequence.new(a, b), Rotation = rot }, o)
end
local function text(props: { [string]: any }, parent: Instance): any
	local base: { [string]: any } = { BackgroundTransparency = 1, Font = FONT, TextColor3 = WHITE, TextScaled = true, TextWrapped = true }
	for k, v in props do base[k] = v end
	local l = make("TextLabel", base, parent)
	make("UIStroke", { Color = BLACK, Thickness = 1.2 }, l)
	return l
end

local function readState(p: Player): Economy.State
	local s = Economy.newState()
	for key in s.v do s.v[key] = (p:GetAttribute(key) :: number?) or s.v[key] end -- log10 values
	for _, a in Config.Achievements do if p:GetAttribute("Ach_" .. a.Id) then s.ach[a.Id] = true end end
	s.reality = (p:GetAttribute("Reality") :: number?) or 0
	return s
end
local function amount(key: string, n: number): string
	if key == "Cash" then return "$" .. Format.num(n) end
	if key == "Multi" then return "x" .. Format.num(n) end
	return Format.num(n) .. " " .. Config.Tiers[Economy.Index[key]].Name
end
local function boostText(boosts: any): string
	local out = {}
	for i = #Config.Tiers, 1, -1 do
		local t = Config.Tiers[i]
		if boosts[t.Key] then table.insert(out, "x" .. Format.num(Format.parse(boosts[t.Key])) .. " " .. t.Name) end
	end
	return table.concat(out, ", ")
end

---------------------------------------------------------------- screen
local gui = make("ScreenGui", { Name = "GameGui", ResetOnSpawn = false, IgnoreGuiInset = true }, me:WaitForChild("PlayerGui"))
local timer = text({ Size = UDim2.new(0.3, 0, 0, 30), Position = UDim2.new(0.5, 0, 0, 12), AnchorPoint = Vector2.new(0.5, 0), Font = Enum.Font.SourceSansBold, Text = "0:00:00:00" }, gui)

local panels: { [string]: any } = {}
local refresh: { [string]: () -> () } = {}
local openName: string? = nil
local function toggle(name: string)
	openName = if openName == name then nil else name
	for n, f in panels do f.Visible = n == openName end
	if openName and refresh[openName] then refresh[openName]() end
end

local side = make("Frame", { BackgroundTransparency = 1, AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.new(0, 6, 0.52, 0), Size = UDim2.new(0.13, 0, 0.42, 0) }, gui)
make("UISizeConstraint", { MinSize = Vector2.new(92, 170), MaxSize = Vector2.new(190, 330) }, side)
make("UIListLayout", { Padding = UDim.new(0.02, 0), SortOrder = Enum.SortOrder.LayoutOrder, VerticalAlignment = Enum.VerticalAlignment.Center }, side)
local function sideButton(name: string, color: Color3, a: Color3, b: Color3, order: number)
	local btn = make("TextButton", { Size = UDim2.fromScale(1, 0.145), BackgroundColor3 = WHITE, Text = "", LayoutOrder = order }, side)
	round(btn, 8, color)
	gradient(btn, a, b, 90)
	text({ Size = UDim2.fromScale(0.92, 0.84), Position = UDim2.fromScale(0.04, 0.08), Text = name, TextColor3 = color }, btn)
	btn.Activated:Connect(function() toggle(name) end)
end
local G1, G2 = rgb(65, 65, 65), rgb(160, 160, 160)
sideButton("Stats", rgb(230, 40, 40), G1, G2, 1)
sideButton("Reality", rgb(255, 90, 255), rgb(20, 0, 160), rgb(200, 0, 220), 2)
sideButton("Achievements", rgb(255, 215, 80), rgb(90, 65, 0), rgb(190, 145, 20), 3)
sideButton("Settings", rgb(250, 240, 60), G1, G2, 4)

local function panel(name: string, color: Color3, a: Color3, b: Color3): any
	local f = make("Frame", { Name = name, Visible = false, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.55, 0.55), Size = UDim2.fromScale(0.6, 0.56), BackgroundColor3 = WHITE }, gui)
	make("UISizeConstraint", { MaxSize = Vector2.new(820, 460) }, f)
	round(f, 10, BLACK)
	gradient(f, a, b, 25)
	text({ Size = UDim2.new(0.7, 0, 0, 44), Position = UDim2.new(0.5, 0, 0, -48), AnchorPoint = Vector2.new(0.5, 0), Text = name, TextColor3 = color }, f)
	local x = make("TextButton", { Size = UDim2.fromOffset(34, 34), Position = UDim2.new(1, -4, 0, -40), AnchorPoint = Vector2.new(1, 0), BackgroundColor3 = rgb(200, 40, 40), Text = "X", TextColor3 = WHITE, Font = Enum.Font.SourceSansBold, TextSize = 22 }, f)
	round(x, 8, BLACK)
	x.Activated:Connect(function() toggle(name) end)
	panels[name] = f
	return f
end
local function list(parent: any, size: UDim2): any
	local s = make("ScrollingFrame", { Size = size, Position = UDim2.fromOffset(10, 10), BackgroundTransparency = 1, BorderSizePixel = 0, ScrollBarThickness = 6, CanvasSize = UDim2.new(), AutomaticCanvasSize = Enum.AutomaticSize.Y }, parent)
	make("UIListLayout", { Padding = UDim.new(0, 6), SortOrder = Enum.SortOrder.LayoutOrder }, s)
	make("UIPadding", { PaddingLeft = UDim.new(0, 2), PaddingRight = UDim.new(0, 10), PaddingTop = UDim.new(0, 2), PaddingBottom = UDim.new(0, 2) }, s)
	return s
end

---------------------------------------------------------------- stats
do
	local f = panel("Stats", rgb(230, 40, 40), rgb(130, 130, 130), rgb(245, 245, 245))
	local s = list(f, UDim2.new(0.66, -14, 1, -20))
	local d = make("Frame", { Size = UDim2.new(0.34, -6, 1, -20), Position = UDim2.new(0.66, -4, 0, 10), BackgroundColor3 = WHITE }, f)
	round(d, 10, BLACK)
	gradient(d, rgb(50, 50, 50), rgb(170, 170, 170), 90)
	local title = text({ Size = UDim2.new(0.9, 0, 0.13, 0), Position = UDim2.fromScale(0.05, 0.03) }, d)
	local body = text({ Size = UDim2.new(0.9, 0, 0.78, 0), Position = UDim2.fromScale(0.05, 0.19), TextYAlignment = Enum.TextYAlignment.Top }, d)
	make("UITextSizeConstraint", { MaxTextSize = 18 }, body)
	local selected = "Multi"
	local rows: { [string]: any } = {}
	refresh.Stats = function()
		local st = readState(me)
		for key, label in rows do label.Text = Config.Tiers[Economy.Index[key]].Name .. ":  " .. (if key == "Cash" then "$" elseif key == "Multi" then "x" else "") .. Format.num(st.v[key]) end
		local i = Economy.Index[selected]
		local t = Config.Tiers[i]
		title.Text, title.TextColor3 = t.Name, t.Color
		local lines = { "You have " .. Format.num(st.v[selected]), "" }
		if i == 1 then
			table.insert(lines, "Income: $" .. Format.num(Economy.income(st)) .. " per second")
		else
			table.insert(lines, "Boosts:")
			for j = i - 1, 1, -1 do -- each 1 you own multiplies these, times how many you own
				local key = Config.Tiers[j].Key
				local b = (t.Boosts :: any)[key]
				if b then
					local owned = st.v[selected] > Format.Zero + 0.01
					table.insert(lines, "x" .. Format.num(Format.parse(b)) .. " " .. Config.Tiers[j].Name .. (if owned then "  (now x" .. Format.num(st.v[selected] + Format.parse(b)) .. ")" else ""))
				end
			end
			table.insert(lines, "")
			table.insert(lines, "Your gains: x" .. Format.num(Economy.gainMult(st, selected)))
			table.insert(lines, "Bought with " .. Config.Tiers[i - 1].Name .. (if i > 2 then ". Resets everything below it." else "."))
		end
		body.Text = table.concat(lines, "\n")
	end
	for i, t in Config.Tiers do
		local b = make("TextButton", { Size = UDim2.new(1, 0, 0, 44), BackgroundColor3 = t.Color, Text = "", LayoutOrder = i }, s)
		round(b, 8, BLACK)
		gradient(b, WHITE, rgb(130, 130, 130), 90)
		rows[t.Key] = text({ Size = UDim2.fromScale(0.94, 0.72), Position = UDim2.fromScale(0.03, 0.14) }, b)
		b.Activated:Connect(function() selected = t.Key; refresh.Stats() end)
	end
end

---------------------------------------------------------------- reality
do
	local f = panel("Reality", rgb(255, 90, 255), rgb(20, 0, 130), rgb(220, 40, 230))
	local title = text({ Size = UDim2.new(0.9, 0, 0.14, 0), Position = UDim2.fromScale(0.05, 0.05) }, f)
	local body = text({ Size = UDim2.new(0.86, 0, 0.5, 0), Position = UDim2.fromScale(0.07, 0.22), }, f)
	make("UITextSizeConstraint", { MaxTextSize = 21 }, body)
	local b = make("TextButton", { Size = UDim2.fromScale(0.36, 0.17), Position = UDim2.fromScale(0.5, 0.77), AnchorPoint = Vector2.new(0.5, 0), BackgroundColor3 = rgb(130, 0, 190), Text = "" }, f)
	round(b, 8, WHITE)
	local bt = text({ Size = UDim2.fromScale(0.9, 0.7), Position = UDim2.fromScale(0.05, 0.15) }, b)
	local armed = 0
	local function ready() return Config.Reality[((me:GetAttribute("Reality") :: number?) or 0) + 1] end
	refresh.Reality = function()
		local stage = ready()
		if not stage then
			title.Text, body.Text, b.Visible = "Reality complete", "You have finished every reality reset.", false
			return
		end
		local level = (me:GetAttribute("Level") :: number?) or 0
		title.Text = stage.Name
		body.Text = "This one-time reset wipes every stat. You keep your areas, achievements and playtime.\n\nPermanent boosts: " .. boostText(stage.Boosts) .. "\n\n"
			.. (if level >= stage.Level then "You are ready." else "Requires Level " .. stage.Level .. ". You are Level " .. string.format("%.2f", level) .. ".")
		b.BackgroundColor3 = if level >= stage.Level then rgb(130, 0, 190) else rgb(80, 80, 80)
		bt.Text = if os.clock() < armed then "Click to confirm" else stage.Name
	end
	b.Activated:Connect(function()
		local stage = ready()
		if not stage or ((me:GetAttribute("Level") :: number?) or 0) < stage.Level then return end
		if os.clock() < armed then armed = 0; Action:FireServer("Reality") else armed = os.clock() + 4 end
		refresh.Reality()
	end)
end

---------------------------------------------------------------- achievements
do
	local f = panel("Achievements", rgb(255, 200, 40), rgb(85, 60, 0), rgb(235, 185, 30))
	local s = list(f, UDim2.new(1, -20, 1, -20))
	local rows: { [string]: any } = {}
	for i, a in Config.Achievements do
		local r = make("Frame", { Size = UDim2.new(1, 0, 0, 52), LayoutOrder = i, BackgroundColor3 = rgb(200, 150, 20) }, s)
		round(r, 6, BLACK)
		text({ Size = UDim2.new(0.96, 0, 0.5, 0), Position = UDim2.fromScale(0.02, 0.04), Text = a.Text }, r)
		text({ Size = UDim2.new(0.96, 0, 0.36, 0), Position = UDim2.fromScale(0.02, 0.57), Text = "Boost: " .. boostText(a.Boosts) }, r)
		rows[a.Id] = r
	end
	refresh.Achievements = function()
		for id, r in rows do r.BackgroundColor3 = if me:GetAttribute("Ach_" .. id) then rgb(60, 180, 80) else rgb(200, 150, 20) end
	end
end

---------------------------------------------------------------- settings
local shadows = Lighting.GlobalShadows
do
	local f = panel("Settings", rgb(250, 240, 60), rgb(60, 60, 60), rgb(170, 170, 170))
	local s = list(f, UDim2.new(1, -20, 1, -20))
	local defs = {
		{ "ResetProtection", "Reset protection (short wait on reset pads)" },
		{ "HideOthers", "Hide other players' stats" },
		{ "HidePadLabels", "Hide pad labels" },
		{ "LowDetail", "Low detail (no shadows)" },
	}
	local btns: { [string]: any } = {}
	refresh.Settings = function()
		for k, b in btns do
			local isOn = me:GetAttribute("Set_" .. k) == true
			b.Text, b.BackgroundColor3 = if isOn then "On" else "Off", if isOn then rgb(50, 170, 70) else rgb(170, 50, 50)
		end
	end
	for i, d in defs do
		local r = make("Frame", { Size = UDim2.new(1, 0, 0, 50), LayoutOrder = i, BackgroundColor3 = rgb(45, 45, 45) }, s)
		round(r, 8, BLACK)
		text({ Size = UDim2.fromScale(0.72, 0.56), Position = UDim2.fromScale(0.03, 0.22), Text = d[2], TextXAlignment = Enum.TextXAlignment.Left }, r)
		local b = make("TextButton", { Size = UDim2.fromScale(0.18, 0.72), Position = UDim2.fromScale(0.8, 0.14), Font = FONT, TextSize = 22, TextColor3 = WHITE }, r)
		round(b, 6, BLACK)
		btns[d[1]] = b
		b.Activated:Connect(function() Action:FireServer("Setting", d[1], me:GetAttribute("Set_" .. d[1]) ~= true) end)
	end
end

---------------------------------------------------------------- toasts
local toasts = make("Frame", { BackgroundTransparency = 1, AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.fromScale(0.5, 0.94), Size = UDim2.fromScale(0.5, 0.25) }, gui)
make("UIListLayout", { VerticalAlignment = Enum.VerticalAlignment.Bottom, HorizontalAlignment = Enum.HorizontalAlignment.Center, Padding = UDim.new(0, 2) }, toasts)
Toast.OnClientEvent:Connect(function(msg)
	local l = text({ Size = UDim2.new(1, 0, 0, 28), Text = tostring(msg), Font = Enum.Font.SourceSansBold }, toasts)
	task.delay(2.2, function()
		TS:Create(l, TweenInfo.new(0.4), { TextTransparency = 1 }):Play()
		TS:Create(l:FindFirstChildOfClass("UIStroke"), TweenInfo.new(0.4), { Transparency = 1 }):Play()
		task.wait(0.45)
		l:Destroy()
	end)
end)

---------------------------------------------------------------- overhead stats
local function esc(s: string): string
	return (s:gsub("&", "&amp;"):gsub("<", "&lt;"):gsub(">", "&gt;"))
end
local function tint(c: Color3, s: string): string return '<font color="#' .. c:ToHex() .. '">' .. s .. "</font>" end
local function levelText(l: number): string return Format.num(Format.parse(string.format("%.2f", l))) end
local function overhead(p: Player)
	local char = p.Character
	local head = char and char:FindFirstChild("Head")
	if not head then return end
	local bb: any = head:FindFirstChild("StatsGui")
	if not bb then
		bb = make("BillboardGui", { Name = "StatsGui", Size = UDim2.fromScale(12, 6), StudsOffsetWorldSpace = Vector3.new(0, 4.4, 0), MaxDistance = 70, LightInfluence = 0 }, head)
		text({ Name = "Body", Size = UDim2.fromScale(1, 1), RichText = true, TextScaled = false, TextSize = 18, TextWrapped = false, Font = Enum.Font.SourceSansSemibold, TextYAlignment = Enum.TextYAlignment.Bottom }, bb)
		local hum = (char :: Model):FindFirstChildOfClass("Humanoid")
		if hum then hum.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None end
	end
	bb.Enabled = p == me or me:GetAttribute("Set_HideOthers") ~= true
	local st = readState(p)
	local rows, row = {}, {}
	for i, t in Config.Tiers do
		if i <= 2 or st.v[t.Key] > Format.Zero + 0.01 then
			table.insert(row, tint(t.Color, t.Name .. ": " .. (if i == 1 then "$" elseif i == 2 then "x" else "") .. Format.num(st.v[t.Key])))
		end
		if i == 2 then table.insert(row, 1, tint(rgb(190, 20, 45), "Level: " .. levelText((p:GetAttribute("Level") :: number?) or 0))) end
		if #row >= 3 or i == #Config.Tiers then
			if #row > 0 then table.insert(rows, 1, table.concat(row, "   ")) end
			row = {}
		end
	end
	table.insert(rows, tint(WHITE, esc(p.DisplayName)))
	bb.Body.Text = table.concat(rows, "\n")
end

---------------------------------------------------------------- main loop
local function setText(l: Instance?, s: string)
	if l and l:IsA("TextLabel") and l.Text ~= s then l.Text = s end
end
local SHOW = 75 -- pad labels are only drawn this close to you
local function padLabel(pad: any, st: Economy.State, mult: { [string]: number })
	local bb = pad:FindFirstChild("Label")
	if not bb then return end
	local tier = pad:GetAttribute("Tier")
	local offer = Economy.offer(st, { Tier = tier, Area = pad:GetAttribute("Area"), Best = pad:GetAttribute("Best"), Cost = pad:GetAttribute("Cost"), Gain = pad:GetAttribute("Gain"), Free = pad:GetAttribute("Free") })
	local i = Economy.Index[tier]
	if offer.Free then
		setText(bb:FindFirstChild("Cost"), "Get free")
	else
		setText(bb:FindFirstChild("Cost"), amount(Config.Tiers[i - 1].Key, offer.Cost))
	end
	setText(bb:FindFirstChild("Gain"), amount(tier, offer.Gain + mult[tier]))
	local need, cap = pad:GetAttribute("Need"), pad:GetAttribute("Cap")
	if need then
		local ok = Economy.allowed(st, { Need = need, NeedMin = pad:GetAttribute("NeedMin"), OrUp = pad:GetAttribute("OrUp"), Cap = cap, CapMin = pad:GetAttribute("CapMin") })
		local l = bb:FindFirstChild("Need")
		setText(l, "(" .. Format.num(pad:GetAttribute("NeedMin")) .. "+ " .. Config.Tiers[Economy.Index[need]].Name .. (if pad:GetAttribute("OrUp") then " or higher" else " only") .. (if cap then ", under 1 " .. Config.Tiers[Economy.Index[cap]].Name else "") .. ")")
		if l then l.TextColor3 = if ok then rgb(110, 255, 120) else WHITE end
	end
end
while true do
	if me:GetAttribute("Loaded") then
		timer.Text = Format.time((me:GetAttribute("Playtime") :: number?) or 0)
		local st = readState(me)
		local mult = {}
		for _, t in Config.Tiers do mult[t.Key] = Economy.gainMult(st, t.Key) end
		local hidden = me:GetAttribute("Set_HidePadLabels") == true
		local root = me.Character and me.Character:FindFirstChild("HumanoidRootPart")
		local at = if root then (root :: BasePart).Position else Vector3.zero
		for _, pad in CS:GetTagged("Pad") do
			local bb: any = pad:FindFirstChild("Label")
			if bb then
				local near = not hidden and ((pad :: BasePart).Position - at).Magnitude < SHOW
				if bb.Enabled ~= near then bb.Enabled = near end
				if near then padLabel(pad, st, mult) end
			end
		end
		for _, p in Players:GetPlayers() do overhead(p) end
		Lighting.GlobalShadows = shadows and me:GetAttribute("Set_LowDetail") ~= true
		if openName and refresh[openName] then refresh[openName]() end
	end
	task.wait(0.15)
end
