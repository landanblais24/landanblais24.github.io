--!strict
-- Owns every stat. All stats are stored as log10 (see Format). Clients only ever ask for settings changes and reality resets.
local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local CS = game:GetService("CollectionService")
local DSS = game:GetService("DataStoreService")
local MPS = game:GetService("MarketplaceService")
local RunService = game:GetService("RunService")

local Shared = RS:WaitForChild("Shared")
local Config = require(Shared.Config)
local Economy = require(Shared.Economy)
local Format = require(Shared.Format)

local remotes = Instance.new("Folder"); remotes.Name = "Remotes"
local Action = Instance.new("RemoteEvent"); Action.Name = "Action"; Action.Parent = remotes
local Toast = Instance.new("RemoteEvent"); Toast.Name = "Toast"; Toast.Parent = remotes
remotes.Parent = RS

local SETTINGS = { ResetProtection = true, HideOthers = false, HidePadLabels = false, LowDetail = false }

type Profile = {
	state: Economy.State, best: number, playtime: number, donated: number,
	receipts: { string }, settings: { [string]: boolean }, canSave: boolean,
	pad: BasePart?, padSince: number, nextBuy: number, nextPortal: number, nextToast: number,
}
local profiles: { [Player]: Profile } = {}

---------------------------------------------------------------- saving
local store: any, topLevel: any, topDonated: any
do
	local ok, err = pcall(function()
		store = DSS:GetDataStore(Config.DataStoreName)
		topLevel = DSS:GetOrderedDataStore(Config.DataStoreName .. "_TopLevel")
		topDonated = DSS:GetOrderedDataStore(Config.DataStoreName .. "_TopDonated")
	end)
	if not ok then
		store = nil
		warn("[ButtonSim] Saving is off: publish the game and enable Studio API access. " .. tostring(err))
	end
end
local JOB = if game.JobId ~= "" then game.JobId else "studio"
local LOCK_TIME = 180

local function newProfile(): Profile
	return {
		state = Economy.newState(), best = 0, playtime = 0, donated = 0, receipts = {},
		settings = table.clone(SETTINGS), canSave = false,
		pad = nil, padSince = 0, nextBuy = 0, nextPortal = 0, nextToast = 0,
	}
end

local function num(x: any, default: number): number
	return if type(x) == "number" and x == x then x else default
end

local function load(player: Player): Profile?
	local p = newProfile()
	if not store then return p end
	local data, loaded = nil, false
	for attempt = 1, 6 do
		local locked = false
		local ok, err = pcall(function()
			store:UpdateAsync("u" .. player.UserId, function(old)
				locked = false
				old = old or {}
				local lock = old.lock
				-- another server still has this player: wait for its final save
				if lock and lock.job ~= JOB and os.time() - lock.t < LOCK_TIME and attempt < 6 then
					locked = true
					return nil
				end
				old.lock = { job = JOB, t = os.time() }
				data = old
				return old
			end)
		end)
		if ok and not locked then loaded = true; break end
		if not ok then warn("[ButtonSim] load failed: " .. tostring(err)) end
		if RunService:IsStudio() and not ok then break end
		task.wait(3)
		if not player.Parent then return nil end
	end
	if not loaded then return p end -- canSave stays false, so a failed load can never overwrite real data
	p.canSave = true
	if type(data.v) == "table" then
		for key in p.state.v do p.state.v[key] = math.max(num(data.v[key], p.state.v[key]), Format.Zero) end
	end
	for id, has in data.ach or {} do if has then p.state.ach[id] = true end end
	p.state.reality = math.clamp(num(data.reality, 0), 0, #Config.Reality)
	p.best, p.playtime, p.donated = num(data.best, 0), num(data.playtime, 0), num(data.donated, 0)
	p.receipts = data.receipts or {}
	for k in SETTINGS do
		if data.settings and type(data.settings[k]) == "boolean" then p.settings[k] = data.settings[k] end
	end
	return p
end

local function save(player: Player, p: Profile, leaving: boolean): boolean
	if not store or not p.canSave then return false end
	local wrote = false
	local ok, err = pcall(function()
		store:UpdateAsync("u" .. player.UserId, function(old)
			wrote = false
			if old and old.lock and old.lock.job ~= JOB then return nil end -- a newer server owns this save
			wrote = true
			return {
				v = p.state.v, ach = p.state.ach, reality = p.state.reality, best = p.best,
				playtime = p.playtime, donated = p.donated, receipts = p.receipts, settings = p.settings,
				lock = if leaving then nil else { job = JOB, t = os.time() },
			}
		end)
	end)
	if not ok then warn("[ButtonSim] save failed: " .. tostring(err)) end
	return ok and wrote
end

---------------------------------------------------------------- players
local function publish(player: Player, p: Profile)
	local function set(k: string, v: any)
		if player:GetAttribute(k) ~= v then player:SetAttribute(k, v) end
	end
	for key, v in p.state.v do set(key, v) end
	set("Level", math.floor(Economy.level(p.state) * 100) / 100)
	set("Best", math.floor(p.best * 100) / 100)
	set("Playtime", math.floor(p.playtime))
	set("Reality", p.state.reality)
	for id in p.state.ach do set("Ach_" .. id, true) end
	for k, v in p.settings do set("Set_" .. k, v) end
	set("Loaded", true)
end

local function applySpeed(player: Player, p: Profile)
	local hum = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
	local speed = 16
	for _, s in Config.WalkSpeeds do if p.best >= s[1] then speed = s[2] end end
	if hum and math.abs(hum.WalkSpeed - speed) > 0.05 then hum.WalkSpeed = speed end
end

local function onPlayer(player: Player)
	if profiles[player] then return end
	local p = load(player)
	if p and player.Parent and not profiles[player] then
		profiles[player] = p
		if not p.canSave then Toast:FireClient(player, "Progress is not being saved in this session.") end
	end
end

Players.PlayerAdded:Connect(onPlayer)
for _, pl in Players:GetPlayers() do task.spawn(onPlayer, pl) end
Players.PlayerRemoving:Connect(function(player)
	local p = profiles[player]
	profiles[player] = nil
	if p then save(player, p, true) end
end)
game:BindToClose(function()
	local left = 0
	for player, p in profiles do
		left += 1
		task.spawn(function() save(player, p, true); left -= 1 end)
	end
	local t = os.clock()
	while left > 0 and os.clock() - t < 25 do task.wait(0.1) end
end)

---------------------------------------------------------------- pads and portals
local function on(part: BasePart, pos: Vector3, margin: number, height: number): boolean
	local o = part.CFrame:PointToObjectSpace(pos)
	local h = part.Size / 2
	return math.abs(o.X) <= h.X + margin and math.abs(o.Z) <= h.Z + margin and o.Y > -h.Y - 1 and o.Y < h.Y + height
end

local function toast(player: Player, p: Profile, text: string)
	if os.clock() >= p.nextToast then
		p.nextToast = os.clock() + 0.8
		Toast:FireClient(player, text)
	end
end

local function areaOpen(p: Profile, area: number): boolean
	local a = Config.Areas[area]
	return a ~= nil and p.best >= a.Level
end

-- Pads and doors go into a grid, so each check only looks at what is near the player.
type Spot = { part: BasePart, pad: any }
local CELL = 24
local grid: { [string]: { Spot } } = {}
local function cell(x: number, z: number): string return math.floor(x / CELL) .. "," .. math.floor(z / CELL) end
local function register(part: Instance)
	if not part:IsA("BasePart") then return end
	local pad: any = nil
	if CS:HasTag(part, "Pad") then
		pad = {}
		for _, k in { "Tier", "Cost", "Gain", "Area", "Free", "Need", "NeedMin", "OrUp", "Best", "Cap", "CapMin" } do pad[k] = part:GetAttribute(k) end
	end
	local spot = { part = part, pad = pad }
	local half, c = part.Size.Magnitude / 2 + 3, part.Position
	for x = math.floor((c.X - half) / CELL), math.floor((c.X + half) / CELL) do
		for z = math.floor((c.Z - half) / CELL), math.floor((c.Z + half) / CELL) do
			local key = x .. "," .. z
			grid[key] = grid[key] or {}
			table.insert(grid[key], spot)
		end
	end
end
for _, tag in { "Pad", "Portal" } do for _, part in CS:GetTagged(tag) do register(part) end end

local function usePad(player: Player, p: Profile, pos: Vector3)
	local now = os.clock()
	local found: Spot? = nil
	for _, spot in grid[cell(pos.X, pos.Z)] or {} do
		if spot.pad and on(spot.part, pos, 0.3, 6) then found = spot; break end
	end
	local part = found and found.part
	if part ~= p.pad then p.pad = part; p.padSince = now end
	if not found then return end
	local pad = found.pad
	if not areaOpen(p, pad.Area) then return end
	local resets = Economy.Index[pad.Tier] > 2 and not Economy.offer(p.state, pad).Free
	if resets and p.settings.ResetProtection and now - p.padSince < Config.ResetPadDelay then return end
	local before = p.state.v[pad.Tier]
	p.nextBuy = math.max(p.nextBuy, now - 0.1) -- catch up on buys that were due since the last check
	local bought = false
	while p.nextBuy <= now do
		if not Economy.buy(p.state, pad) then break end
		bought = true
		p.nextBuy += 1 / Config.BuysPerSecond
	end
	if bought and resets then
		toast(player, p, "+" .. Format.num(Economy.minus(p.state.v[pad.Tier], before)) .. " " .. Config.Tiers[Economy.Index[pad.Tier]].Name)
	end
end

local function usePortal(player: Player, p: Profile, root: BasePart)
	local now = os.clock()
	if now < p.nextPortal then return end
	for _, spot in grid[cell(root.Position.X, root.Position.Z)] or {} do
		local portal = spot.part
		if not spot.pad and on(portal, root.Position, 1.2, 4) then
			p.nextPortal = now + 1
			local target = portal:GetAttribute("Target") :: number
			if areaOpen(p, target) then
				local dest = portal:GetAttribute("Destination") :: CFrame
				pcall(function() player:RequestStreamAroundAsync(dest.Position, 2) end)
				local char = player.Character
				if char and char.PrimaryPart then char:PivotTo(dest) end
			else
				Toast:FireClient(player, Config.Areas[target].Name .. " needs Level " .. Config.Areas[target].Level .. "+")
			end
			return
		end
	end
end

local function awards(player: Player, p: Profile)
	for _, a in Config.Achievements :: { any } do
		if not p.state.ach[a.Id] and (not a.Stat or Economy.has(p.state, a.Stat, 0)) -- 0 = log10 of 1
			and (a.Kind == "Stat" or (if a.Kind == "Level" then p.best else p.playtime) >= a.Goal) then
			p.state.ach[a.Id] = true
			Toast:FireClient(player, "Achievement: " .. a.Text)
		end
	end
end

local last, owed = os.clock(), 0
task.spawn(function()
	while true do
		task.wait(1 / 20)
		local now = os.clock()
		local dt = math.min(now - last, 5)
		last = now
		owed += dt * Config.PayoutsPerSecond
		local payouts = math.floor(owed) -- only whole payouts, so cash goes up in steps of the base amount
		owed -= payouts
		for player, p in profiles do
			if payouts > 0 then Economy.earn(p.state, payouts / Config.PayoutsPerSecond) end
			p.playtime += dt
			local char = player.Character
			local root = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
			local hum = char and char:FindFirstChildOfClass("Humanoid")
			if root and hum and hum.Health > 0 then
				usePad(player, p, root.Position)
				task.spawn(usePortal, player, p, root)
			end
			p.best = math.max(p.best, Economy.level(p.state))
			awards(player, p)
			applySpeed(player, p)
		end
	end
end)
task.spawn(function()
	while true do
		for player, p in profiles do publish(player, p) end
		task.wait(0.1)
	end
end)

---------------------------------------------------------------- requests from clients
Action.OnServerEvent:Connect(function(player, kind, a, b)
	local p = profiles[player]
	if not p then return end
	if kind == "Setting" and type(a) == "string" and SETTINGS[a] ~= nil and type(b) == "boolean" then
		p.settings[a] = b
	elseif kind == "Reality" then
		local stage = Config.Reality[p.state.reality + 1]
		if stage and Economy.level(p.state) >= stage.Level then
			p.state.reality += 1
			Economy.wipe(p.state)
			Toast:FireClient(player, stage.Name .. " complete!")
		end
	end
end)

---------------------------------------------------------------- donations
MPS.ProcessReceipt = function(info)
	local retry = Enum.ProductPurchaseDecision.NotProcessedYet
	local player = Players:GetPlayerByUserId(info.PlayerId)
	local p = player and profiles[player]
	if not player or not p or not p.canSave then return retry end
	if not table.find(p.receipts, info.PurchaseId) then
		table.insert(p.receipts, info.PurchaseId)
		if #p.receipts > 50 then table.remove(p.receipts, 1) end
		p.donated += info.CurrencySpent
		Toast:FireClient(player, "Thank you for donating!")
	end
	return if save(player, p, false) then Enum.ProductPurchaseDecision.PurchaseGranted else retry
end

---------------------------------------------------------------- autosave and leaderboards
task.spawn(function()
	while true do
		task.wait(60)
		for player, p in table.clone(profiles) do
			if profiles[player] == p then save(player, p, false) end
		end
	end
end)

local names: { [number]: string } = {}
local function nameOf(id: number): string
	if not names[id] then
		local ok, n = pcall(function() return Players:GetNameFromUserIdAsync(id) end)
		if not ok then return "Player" end
		names[id] = n
	end
	return names[id]
end
local function refreshBoard(kind: string, ods: any, show: (number) -> string)
	local ok, page = pcall(function() return ods:GetSortedAsync(false, 10):GetCurrentPage() end)
	if not ok then return end
	local lines = {}
	for i, e in page do table.insert(lines, i .. ". " .. nameOf(tonumber(e.key) or 0) .. "  -  " .. show(e.value)) end
	for _, board in CS:GetTagged("Leaderboard") do
		local label = board:FindFirstChild("Body", true)
		if board:GetAttribute("Kind") == kind and label and label:IsA("TextLabel") then
			label.Text = if #lines > 0 then table.concat(lines, "\n") else "Nobody yet"
		end
	end
end
if store then
	task.spawn(function()
		while true do
			task.wait(15)
			for player, p in table.clone(profiles) do
				if p.canSave then
					pcall(function() topLevel:SetAsync(tostring(player.UserId), math.floor(p.best * 100)) end)
					if p.donated > 0 then pcall(function() topDonated:SetAsync(tostring(player.UserId), math.floor(p.donated)) end) end
				end
			end
			refreshBoard("TopLevel", topLevel, function(v) return "Level " .. Format.num(Format.parse(string.format("%.2f", v / 100))) end)
			refreshBoard("TopDonated", topDonated, function(v) return "R$" .. Format.num(Format.parse(string.format("%d", v))) end)
			task.wait(105)
		end
	end)
end

---------------------------------------------------------------- Studio-only testing
-- In a playtest, switch to the Server view and run in the command bar:
--   game.ServerStorage.DevSet:Invoke(game.Players:GetPlayers()[1], "Rebirth", "1M")
if RunService:IsStudio() then
	local dev = Instance.new("BindableFunction")
	dev.Name = "DevSet"
	dev.OnInvoke = function(player: Player, key: string, value: string | number)
		local p = profiles[player]
		if not p or p.state.v[key] == nil then return false end
		p.state.v[key] = Format.parse(value)
		return true
	end
	dev.Parent = game:GetService("ServerStorage")
end
