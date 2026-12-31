--!strict
-- Numbers in this game get far bigger than Luau can hold (1e308), so every stat is
-- stored as its log10. Format.num turns a log10 into text, Format.parse does the reverse.
local Format = {}
Format.Zero = -9 -- the log10 used for "none"

local small = { [0] = "k", "M", "B" }
local ones = { [0] = "", "U", "D", "T", "Qd", "Qn", "Sx", "Sp", "Oc", "No" }
local tens = { [0] = "", "De", "Vg", "Tg", "qg", "Qg", "sg", "Sg", "Og", "Ng" }
local hundreds = { [0] = "", "Ce", "Du", "Tr", "Qa", "Qi", "Se", "Si", "Ot", "Ni" }
local function group(n: number): string
	return ones[n % 10] .. tens[n // 10 % 10] .. hundreds[n // 100 % 10]
end
-- name of 10^(3n+3)
local function suffix(n: number): string
	if small[n] then return small[n] end
	if n < 1000 then return group(n) end
	local hi, lo = n // 1000, n % 1000
	return (if hi == 1 then "" elseif hi < 1000 then group(hi) else suffix(hi)) .. "Mi" .. group(lo)
end
local byName: { [string]: number } = {}
for n = 0, 999 do byName[suffix(n)] = n end

function Format.num(log: number): string
	if log <= Format.Zero + 0.01 then return "0" end
	local e = if log < 3 - 1e-9 then 0 else math.floor(log / 3 + 1e-9)
	local m = math.floor(10 ^ (log - e * 3) * 100 + 1e-3) / 100
	if m >= 1000 then m /= 1000; e += 1 end
	return (string.format("%.2f", m):gsub("%.?0+$", "")) .. (if e > 0 then suffix(e - 1) else "")
end

-- "1.7Qd" -> 15.23
function Format.parse(s: string | number): number
	local str = tostring(s)
	local digits, name = str:match("^([%d%.]+)(%a*)$")
	local n = tonumber(digits)
	assert(n and (name == "" or byName[name :: string]), "bad number " .. str)
	if n <= 0 then return Format.Zero end
	return math.log10(n) + (if name == "" then 0 else byName[name :: string] * 3 + 3)
end

function Format.time(sec: number): string
	local s = math.floor(sec)
	return string.format("%d:%02d:%02d:%02d", s // 86400, s // 3600 % 24, s // 60 % 60, s % 60)
end
return Format
