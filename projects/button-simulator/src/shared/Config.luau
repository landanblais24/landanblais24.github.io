--!strict
-- EVERYTHING you would normally want to tweak lives in this file.
-- Numbers can be plain (2.5) or text with a suffix ("1.7Qd"). After changing Tiers or Areas,
-- rebuild the map (see README). "est" marks a value that could not be read from the showcase video.
local Config = {}

Config.GameName = "Button Simulator"
Config.BaseIncome = 1 -- cash in each payout, for each 1 Multi
Config.PayoutsPerSecond = 100 -- how often cash is paid (the original is about 5)
Config.BuysPerSecond = 100 -- how fast a pad buys while you stand on it (the original is about 5)
Config.GainBoost = 1 -- multiplies every gain. 1 = the original numbers; 10 makes the late game far quicker
Config.ResetPadDelay = 0.1 -- seconds you must stand on a reset pad (when Reset Protection is on)
-- Every world after the first gets one "best old button" for each stat sold in earlier worlds, so nobody has to walk back.
-- It works as the best earlier button you can use (special ones too), at its usual price. You need 1 or more of the best stat sold in the
-- worlds before it (or of any higher stat).
Config.CatchUp = true
Config.DataStoreName = "ButtonSim_v2"
Config.WalkSpeeds = { { 0, 22 }, { 70, 32 }, { 870, 44 } } -- { best level reached, speed }

-- Event boosts multiply how much you gain. Set Enabled = false to end the event.
Config.Event = {
	Enabled = true,
	Name = "Winter Event",
	Boosts = { Cash = 2, Multi = 2, Rebirth = 2, SReb = 2, MReb = 2, Prestige = 2, SPrestige = 2, Ascension = 2 },
}

Config.Updates = "Welcome! Walk onto the blue pad to start. New areas open as your level goes up."

-- The reset ladder. Each stat is bought with the one before it.
-- Boosts = what each 1 of this stat multiplies. 10 Rebirth with Multi = 2.5 means x25 Multi.
local function rgb(r, g, b) return Color3.fromRGB(r, g, b) end
Config.Tiers = {
	{ Key = "Cash", Name = "Cash", Color = rgb(60, 230, 70), Boosts = {} },
	{ Key = "Multi", Name = "Multi", Color = rgb(215, 20, 30), Boosts = { Cash = 1 } },
	{ Key = "Rebirth", Name = "Rebirth", Color = rgb(235, 220, 90), Boosts = { Multi = 2.5 } },
	{ Key = "SReb", Name = "SReb", Color = rgb(245, 180, 50), Boosts = { Rebirth = 2 } },
	{ Key = "MReb", Name = "MReb", Color = rgb(205, 115, 20), Boosts = { SReb = 2.5 } },
	{ Key = "Prestige", Name = "Prestige", Color = rgb(135, 165, 240), Boosts = { MReb = 3, Cash = 10 } },
	{ Key = "SPrestige", Name = "SPrestige", Color = rgb(60, 110, 245), Boosts = { Prestige = 2.5, Rebirth = 3, Multi = 5 } },
	{ Key = "Ascension", Name = "Ascension", Color = rgb(255, 235, 130), Boosts = { SPrestige = 3, MReb = 5, SReb = 7.5 } },
	{ Key = "Hyper", Name = "Hyper", Color = rgb(70, 215, 215), Boosts = { Ascension = 2, Prestige = 3, Rebirth = 10, Multi = 25, Cash = 100 } },
	{ Key = "Super", Name = "Super", Color = rgb(200, 20, 160), Boosts = { Hyper = 2.5, SPrestige = 3, MReb = 5, SReb = 10 } },
	{ Key = "Omega", Name = "Omega", Color = rgb(235, 235, 245), Boosts = { Super = 2.5, Ascension = 5 } }, -- est
	{ Key = "Eternal", Name = "Eternal", Color = rgb(240, 60, 240), Boosts = { Omega = 4, Hyper = 5, Ascension = 10, Prestige = 25, MReb = 50, SReb = 100, Rebirth = 200, Multi = 300, Cash = 500 } },
	{ Key = "Ethereal", Name = "Ethereal", Color = rgb(50, 240, 165), Boosts = { Eternal = 2.5, Super = 4, SPrestige = "1k" } },
	{ Key = "Divine", Name = "Divine", Color = rgb(225, 225, 215), Boosts = { Ethereal = 2.5, Eternal = 4, Omega = 5, Super = 10 } }, -- est
	{ Key = "Reincarnation", Name = "Reincarnation", Color = rgb(80, 180, 240), Boosts = { Divine = 2.5, Ethereal = 4, Eternal = 5, Omega = 10 } }, -- est
	{ Key = "Ultimate", Name = "Ultimate", Color = rgb(190, 240, 40), Boosts = { Reincarnation = 2.5, Divine = 4, Ethereal = 5, Eternal = 10 } }, -- est
	{ Key = "Transcension", Name = "Transcension", Color = rgb(165, 205, 175), Boosts = { Ultimate = 2.5, Reincarnation = 4, Divine = 5, Ethereal = 10 } }, -- Ultimate real, rest est
	{ Key = "Sacrifice", Name = "Sacrifice", Color = rgb(70, 130, 125), Boosts = { Transcension = 5, Reincarnation = 10, Divine = 25, Ethereal = 50, Eternal = 100, Omega = 250 } }, -- targets real, sizes est
	{ Key = "Infinity", Name = "Infinity", Color = rgb(150, 130, 240), Boosts = { Sacrifice = 2, Ultimate = 25, Omega = "1De" } },
}

-- Areas, in door order. Side = this room hangs off that area number instead of the main corridor.
-- Pads = { stat, "price>base gain ..." }. The price is paid in the stat before it.
-- Extra = special pads: Need = { stat, amount you must own }, Below1 = only while you own less than 1
-- of that stat. An Extra pad without a Cost is free and does not reset anything.
Config.Areas = {
	{ Name = "Starter Hall", Level = 0, Theme = "Start", Width = 10, Pads = {
		{ "Multi", "10>1 175>20 800>75 2.75k>160 16k>425 80k>975 200k>2k 750k>3.75k 4M>6k 11M>11.25k 35M>19k 175M>35k 700M>75k 3B>175k 15B>500k" },
		{ "Rebirth", "175k>1 2M>2 20M>4 180M>10 800M>25 6B>60" },
	}, Extra = {
		{ Tier = "SReb", Cost = "50", Gain = "1", Need = { "MReb", "1" } },
		{ Tier = "SReb", Cost = "40", Gain = "3", Need = { "MReb", "3" } },
		{ Tier = "SReb", Cost = "30", Gain = "10", Need = { "MReb", "5" } },
		{ Tier = "SReb", Cost = "20", Gain = "25", Need = { "MReb", "10" } },
		{ Tier = "SReb", Cost = "10", Gain = "50", Need = { "MReb", "25" } },
		{ Tier = "SReb", Cost = "1", Gain = "1k", Need = { "MReb", "2.5k" } },
		{ Tier = "Rebirth", Cost = "10k", Gain = "10", Need = { "Prestige", "1" } },
		{ Tier = "Rebirth", Cost = "1k", Gain = "1k", Need = { "Prestige", "3" } },
		{ Tier = "Multi", Gain = "1Sp", Need = { "Ascension", "1" } },
	} },
	{ Name = "River Meadow", Level = 7, Theme = "River", Width = 10, Pads = {
		{ "Multi", "100B>1.5M 400B>8M 1.5T>20M 7.5T>60M 25T>140M 100T>275M 350T>600M 1.5Qd>1.5B 4.5Qd>2.75B 17.5Qd>6.5B 90Qd>22.5B 375Qd>70B 1.75Qn>200B 8Qn>850B 40Qn>5T" },
		{ "Rebirth", "150B>200 1T>400 15T>1k 400T>2k 9Qd>4k 300Qd>8k 4Qn>15k 250Qn>25k" },
		{ "SReb", "500>1 7.5k>3 80k>5" },
	} },
	{ Name = "Forest", Level = 13, Theme = "Forest", Width = 10, Pads = {
		{ "Multi", "200Qn>40T 1.4Sx>77T 7.2Sx>140T 27Sx>270T 130Sx>550T 660Sx>1.2Qd 2.2Sp>2.8Qd 13Sp>6.5Qd 56Sp>15Qd 360Sp>36Qd 1.5Oc>90Qd 7Oc>175Qd 40Oc>360Qd 210Oc>1.1Qn 1No>3.5Qn" },
		{ "Rebirth", "1Sp>60k 8.5Sp>110k 55Sp>190k 250Sp>390k 1Oc>800k" },
		{ "SReb", "1.5M>14 9M>36 64M>74" },
	}, Extra = {
		{ Tier = "MReb", Cost = "100", Gain = "3", Need = { "Prestige", "1" } },
		{ Tier = "MReb", Cost = "10", Gain = "50", Need = { "Prestige", "50" } },
		{ Tier = "SReb", Cost = "1k", Gain = "100k", Need = { "Prestige", "50" } },
		{ Tier = "Multi", Gain = "1T", Need = { "Prestige", "10" } },
		{ Tier = "Rebirth", Gain = "10", Need = { "SPrestige", "1" } },
	} },
	{ Name = "Mega Cave", Level = 13, Side = 3, Theme = "Cave", Width = 7, Pads = {
		{ "Rebirth", "500Oc>3.5M 40No>8.5M 1De>20M" },
		{ "SReb", "3B>300 20B>600 120B>1.2k" },
		{ "MReb", "350>1 2.49k>2 12k>5" },
	} },
	{ Name = "Beach", Level = 22, Theme = "Beach", Width = 10, Pads = {
		-- the five pads from 2TDe to 800QdDe are est
		{ "Multi", "3De>100Qn 15De>220Qn 92De>470Qn 310De>1.1Sx 1.9UDe>2.4Sx 9UDe>6Sx 41UDe>14Sx 368UDe>48Sx 6DDe>130Sx 90DDe>340Sx 2TDe>900Sx 50TDe>2.6Sp 1QdDe>8Sp 30QdDe>30Sp 800QdDe>120Sp 10.99QnDe>4.5Oc 160QnDe>21Oc 3.29SxDe>85Oc 61SxDe>330Oc 1.09SpDe>1.3No 40SpDe>5.5No 770SpDe>22No 20OcDe>100No" },
		{ "Rebirth", "375De>200M 50UDe>750M 2.49DDe>2B 50DDe>7B 200DDe>18B 1.5TDe>50B 200TDe>130B 40QdDe>350B" },
		{ "SReb", "10T>3k 1Qd>6k 20Qd>12k 300Qd>25k 5Qn>50k" },
		{ "MReb", "1M>20 6M>52" },
	}, Extra = {
		{ Tier = "MReb", Cost = "150M", Gain = "1.5k", Need = { "Prestige", "5" } },
		{ Tier = "SReb", Cost = "1Sx", Gain = "15M", Need = { "Prestige", "5" } },
		{ Tier = "Prestige", Cost = "25", Gain = "3", Need = { "SPrestige", "1" } },
		{ Tier = "Prestige", Cost = "250", Gain = "80", Need = { "Ascension", "1" }, Below1 = "Prestige" },
	} },
	{ Name = "Sand Cave", Level = 22, Side = 5, Theme = "SandCave", Width = 9, Pads = {
		{ "Rebirth", "10QnDe>1T 400QnDe>3.5T 25SxDe>9T 1.2SpDe>22T 40SpDe>56T 500SpDe>140T 7OcDe>310T 30OcDe>650T 300OcDe>2Qd" },
		{ "SReb", "20Qn>100k 210Qn>200k 2.6Sx>400k 63Sx>800k 1.2Sp>1.6M 14Sp>3.5M 175Sp>7M" },
		{ "MReb", "30M>120 750M>250 9B>500 100B>1k" },
		{ "Prestige", "200>1 2k>2" },
	} },
	{ Name = "Lagoon", Level = 42, Theme = "Lagoon", Width = 10, Pads = {
		{ "Multi", "15NoDe>1De 300NoDe>4De 4.99Vg>15De 150Vg>60De 3UVg>240De 75UVg>2.4UDe 2DVg>24UDe 50DVg>110UDe 1.69TVg>700UDe 60TVg>5.4DDe 2QdVg>15DDe 85QdVg>160DDe 3QnVg>1.8TDe 140QnVg>23TDe 8SxVg>275TDe 400SxVg>3.8QdDe 20SpVg>38QdDe 1.5OcVg>350QdDe 70OcVg>3.5QnDe 4.5NoVg>30QnDe" },
		{ "Rebirth", "1Vg>10Qd 140Vg>55Qd 85UVg>140Qd 180DVg>430Qd 2QdVg>1.3Qn 15QnVg>4Qn 100QnVg>15Qn 100SpVg>52Qn 100NoVg>160Qn 75Tg>660Qn 35UTg>3.5Sx 15DTg>22Sx 3TTg>150Sx 1QdTg>1.5Sp" },
		{ "SReb", "10Oc>13M 800Oc>24M 6No>41M 230No>72M 4.5De>120M 25De>185M" },
		{ "MReb", "350B>1.6k 2.25T>2.7k 25T>4.4k 160T>6.9k 650T>10k" },
		{ "Prestige", "20k>6 100k>15" }, -- est
	}, Extra = {
		{ Tier = "SReb", Cost = "1De", Gain = "2T", Need = { "SPrestige", "4" } },
		{ Tier = "MReb", Cost = "1Qn", Gain = "4M", Need = { "SPrestige", "4" } },
		{ Tier = "Prestige", Cost = "1M", Gain = "300", Need = { "SPrestige", "25" } },
		{ Tier = "Multi", Gain = "1De", Need = { "SPrestige", "10" } },
		{ Tier = "Rebirth", Gain = "1T", Need = { "SPrestige", "50" } },
		{ Tier = "SReb", Gain = "100k", Need = { "Ascension", "1" } },
		{ Tier = "MReb", Gain = "1k", Need = { "Ascension", "3" } },
		{ Tier = "Prestige", Gain = "1", Need = { "Ascension", "15" }, Below1 = "SPrestige" },
	} },
	{ Name = "Ocean Floor", Level = 42, Side = 7, Theme = "Ocean", Width = 10, Pads = {
		{ "Multi", "10NoVg>100QnDe 230NoVg>390QnDe 5.69UTg>1.7SxDe 170UTg>8SxDe 5.4DTg>33SxDe 180DTg>140SxDe 2.49TTg>570SxDe 20TTg>1.4SpDe 150TTg>4.4SpDe 1QdTg>12SpDe" },
		{ "SReb", "75De>1.5B 800De>4B 10UDe>9B 150UDe>26B 4DDe>71B 125DDe>210B 2.3TDe>700B 450TDe>2.5T" },
		{ "MReb", "4Qd>39k 17.5Qd>80k 300Qd>150k 2.6Qn>300k 19Qn>600k 210Qn>1.2M 2.49Sx>2.5M 30Sx>5M" },
		{ "Prestige", "6M>44 75M>75 1B>160 15B>250" },
	} },
	{ Name = "Volcano", Level = 70, Theme = "Volcano", Width = 13, Pads = {
		{ "Multi", "10QnTg>1OcDe 970QnTg>8.6OcDe 100SxTg>74OcDe 11SpTg>690OcDe 1.29OcTg>6.3NoDe 160OcTg>59NoDe 21NoTg>540NoDe 2.9qg>5.1Vg 430qg>50Vg 67Uqg>500Vg 11Dqg>5UVg 1.8Tqg>52UVg 320Tqg>550UVg 60Qdqg>6.1DVg 11Qnqg>66DVg 2.2Sxqg>660DVg 460Sxqg>6.6TVg 100Spqg>66TVg 22Ocqg>660TVg 5.09Noqg>6.6QdVg 1.2Qg>66QdVg 290Qg>660QdVg 73UQg>6.6QnVg 19DQg>66QnVg 5.09TQg>660QnVg" },
		{ "Rebirth", "1QnTg>15Sp 540QnTg>66Sp 230SxTg>290Sp 175SpTg>1.4Oc 120OcTg>7Oc 85NoTg>34Oc 50qg>150Oc 8Uqg>2No 340Uqg>8No 250Dqg>30No 210Tqg>130No 21Qdqg>420No 23Qnqg>1.7De 55Sxqg>6.2De 1.3Ocqg>23De 1.8Noqg>80De 1.1Qg>4UDe 30UQg>15UDe 1TQg>60UDe" }, -- last two est
		{ "SReb", "1QdDe>6T 1.29QnDe>28T 1.7SxDe>82T 17SxDe>210T 2SpDe>480T 250SpDe>1.2Qd 50OcDe>3.3Qd 5NoDe>8.9Qd 500NoDe>24Qd 200Vg>69Qd 150UVg>180Qd 100DVg>520Qd 75TVg>1.3Qn 50QdVg>2.9Qn 20QnVg>35Qn" },
		{ "MReb", "750Sx>25M 7Sp>50M 65Sp>120M 520Sp>300M 11Oc>760M 150Oc>1.9B 2.3No>4.9B 40No>12B 820No>31B 25De>81B 200De>210B 2.49UDe>550B 560UDe>1.5T 7.5DDe>3.8T" },
		{ "Prestige", "225B>475 1.8T>800 32T>1.5k 450T>3k 5Qd>5.7k 55Qd>16k 1.2Qn>30k 25Qn>60k 625Qn>150k" },
	}, Extra = {
		{ Tier = "SReb", Cost = "20QnVg", Gain = "1Qn", Need = { "Ascension", "50" } },
	} },
	{ Name = "Volcano Cave", Level = 70, Side = 9, Theme = "LavaCave", Width = 9, Pads = {
		{ "SReb", "1SxVg>100Qn 1SpVg>210Qn 100SpVg>440Qn 10OcVg>960Qn 1NoVg>2.2Sx 100NoVg>5Sx 1Tg>11Sx 1UTg>25Sx 100UTg>55Sx 10DTg>125Sx 1TTg>300Sx 100TTg>1Sp" },
		{ "MReb", "1TDe>1Qd 15TDe>4.4Qd 750TDe>18Qd 50QdDe>80Qd 10QnDe>370Qd 1SxDe>1.5Qn 300SxDe>6.4Qn 25SpDe>25Qn 100OcDe>100Qn" },
		{ "Prestige", "10Sx>400k 250Sx>1M 250Sp>2.5M 5Oc>8M 150Oc>22M 5No>52M 10De>125M" },
		{ "SPrestige", "150>1 3k>3 20k>5 120k>10 1M>18 25M>30" },
		{ "Ascension", "50>1 5k>4 250k>15 6M>60" },
	} },
	{ Name = "Laboratory", Level = 157, Theme = "Lab", Width = 13, Pads = {
		-- gains from 1.1OcSg up are est
		{ "Multi", "10Ocsg>800SpVg 27Nosg>29OcVg 75Sg>740OcVg 230USg>18NoVg 960DSg>610NoVg 5.4QdSg>22Tg 37QnSg>800Tg 180SxSg>46UTg 1.1OcSg>2.5DTg 9NoSg>125DTg 85UOg>16TTg 990UOg>500TTg 12TOg>32QdTg 360QdOg>3.2QnTg 14SxOg>320QnTg 6OcOg>100SxTg 3.69Ng>50SpTg 2.2DNg>20OcTg 1.79QdNg>10NoTg 1.5QnNg>200NoTg 140TCe>100Tqg 1.29NoCe>1Sxqg 1DeCe>30Sxqg 1UDeCe>1Spqg 1DDeCe>20Spqg 1TDeCe>500Spqg" },
		-- gains from 240Nosg to 1UOg are est, except 1.2USg
		{ "Rebirth", "1Qnsg>30DDe 3.39Sxsg>210DDe 11Spsg>1.5TDe 240Nosg>100TDe 1.2USg>800TDe 6.29DSg>15QdDe 34TSg>300QdDe 200QdSg>8QnDe 1.5SxSg>200QnDe 11SpSg>4SxDe 90OcSg>100SxDe 900NoSg>3SpDe 1UOg>30SpDe 12DOg>920SpDe 150SpOg>12OcDe 1.79NoOg>150OcDe 26Ng>2.1NoDe 420UNg>36NoDe 7.49TNg>600NoDe 1QdNg>2.5Vg" },
		{ "SReb", "1QdTg>10Sp 1QnTg>100Sp 1SxTg>1Oc 1SpTg>10Oc 2.49Uqg>100Oc 5Tqg>1No 10Qnqg>10No 25Sxqg>100No 50Noqg>1De 100Qg>10De 250UQg>100De 1TQg>1UDe 3QdQg>10UDe 150QnQg>100UDe 10SxQg>250UDe" }, -- 1TQg est
		{ "MReb", "1Vg>1Sx 100Vg>5Sx 10UVg>25Sx 1.29DVg>130Sx 1.5QdVg>900Sx 220QdVg>6Sp 45QnVg>40Sp 12SxVg>310Sp 6.49SpVg>2.6Oc 8OcVg>25Oc 2NoVg>300Oc 1UTg>30No 1TTg>5De 1.2QnTg>850De 2SxTg>2UDe 3.3SpTg>5UDe 4OcTg>10UDe 5NoTg>20UDe" }, -- 1UTg, 1TTg est
		{ "Prestige", "10De>600M 430De>2B 14UDe>7B 540UDe>25B 19DDe>90B 84TDe>340B 4.6QdDe>1.3T 200QdDe>5.5T 11SxDe>24T 800SpDe>120T 54NoDe>660T 4UVg>4Qd" },
	} },
	{ Name = "Blue Room", Level = 157, Side = 11, Theme = "Blue", Width = 10, Pads = {
		{ "SPrestige", "2B>260 15B>600 75B>1.3k 1T>2.5k 100T>6k 2Qd>15k 45Qd>38k 1.1Qn>90k 35Qn>230k 1Sx>650k 1Sp>1.8M 1Oc>5.4M 1No>15M 1UDe>45M 1DDe>150M" },
		{ "Ascension", "400M>250 5B>1k 150B>4k 4T>16k" },
		{ "Hyper", "75>1 2.49k>5 30k>20 1M>50 7M>90" },
	}, Extra = {
		{ Tier = "Hyper", Gain = "1", Need = { "Super", "1" }, Below1 = "Hyper" },
		{ Tier = "Ascension", Gain = "10", Need = { "Omega", "1" } },
		{ Tier = "SPrestige", Gain = "5", Need = { "Super", "3" } },
		{ Tier = "Prestige", Gain = "1k", Need = { "Super", "5" } },
		{ Tier = "MReb", Gain = "1T", Need = { "Super", "10" } },
		{ Tier = "SReb", Gain = "1Qn", Need = { "Super", "20" } },
		{ Tier = "Rebirth", Gain = "1De", Need = { "Super", "50" } },
		{ Tier = "Multi", Gain = "1Vg", Need = { "Super", "100" } },
		{ Tier = "Hyper", Gain = "1", Need = { "Reincarnation", "1" }, Below1 = "Hyper" },
		{ Tier = "Hyper", Gain = "6", Need = { "Reincarnation", "3" }, Below1 = "Hyper" },
		{ Tier = "Hyper", Gain = "25", Need = { "Reincarnation", "5" }, Below1 = "Hyper" },
		{ Tier = "Hyper", Gain = "150", Need = { "Reincarnation", "20" }, Below1 = "Hyper" },
	} },
	{ Name = "Testing Room", Level = 294, Theme = "Testing", Width = 8, Pads = {
		{ "Ascension", "10T>65k 80T>240k 580T>1M 4Qd>4M 85Qd>16M 500Qd>64M 70Qn>256M" },
		{ "Hyper", "53M>160 375M>290 10B>550" },
		{ "Super", "120>1" },
	} },
	{ Name = "Desert", Level = 340, Theme = "Desert", Width = 12, Pads = {
		{ "Prestige", "74QdTg>1.3Sx 690QnTg>15Sx 6.2OcTg>170Sx 58NoTg>2Sp 540qg>22Sp 5.09Dqg>240Sp" },
		{ "SPrestige", "8OcDe>2.5T 1.7NoDe>12T 370Vg>63T 75UVg>320T 14DVg>1.7Qd" },
		{ "Ascension", "1Oc>25B 1De>1T 1QdDe>2.5Qd 1OcDe>5Qn 1UVg>1.6Sx" }, -- est
		{ "Hyper", "500T>7.6k 7.5Qd>17k 200Qd>38k 4.5Qn>86k 45Qn>194k 1Sp>3.5M 1No>160M 1UDe>10B" }, -- last three est
		{ "Super", "1.19k>2 17.5k>5 130k>15 1.89M>35 250M>170 60B>600 15T>1.8k 249.99T>3.5k" }, -- 250M, 60B est
		{ "Omega", "250>1 2.49k>3 40k>6 6M>65 240M>170 4B>420" },
		{ "Eternal", "100>1 7k>3 300k>5" },
	} },
	{ Name = "Crystal Cave", Level = 870, Theme = "Crystal", Width = 10, Pads = {
		{ "Multi", "1QgTr>1Ng 1Qa>1QnNg 1QgQa>1Ce 1Qi>1QnCe 1QgQi>1DeCe" },
		{ "Ascension", "100QnVg>10Sp 1SpVg>100Sp 10OcVg>1Oc 100NoVg>10Oc" },
		{ "Hyper", "1.5QdDe>4.1T 2.49QnDe>20T 4.5SxDe>96T 8SpDe>490T 18OcDe>2.5Qd 35OcDe>13Qd 10DVg>11Qn 80TVg>76Qn 650QdVg>530Qn 5SxVg>4Sx" },
		{ "Super", "10Qn>40k 1Sp>2M 1No>50M 5De>800M 500De>4B 10UDe>12B" }, -- est gains
		{ "Omega", "100B>1.1k 10T>8k" }, -- last two est prices
		{ "Eternal", "15M>40 600M>150 60B>800" }, -- 15M est
		{ "Ethereal", "777>1 50k>4 10M>20" }, -- last two est
	}, Extra = {
		{ Tier = "Omega", Gain = "50", Need = { "Ethereal", "1" }, Below1 = "Omega" },
		{ Tier = "SReb", Gain = "1Qg", Need = { "Ethereal", "3" } },
		{ Tier = "MReb", Gain = "1qg", Need = { "Ethereal", "3" } },
		{ Tier = "Prestige", Gain = "1Tg", Need = { "Ethereal", "10" } },
	} },
	{ Name = "Geode", Level = 1680, Theme = "Geode", Width = 10, Pads = {
		{ "Hyper", "1Tg>1.6Sp 1QnTg>5Oc 1qg>12No 10Qdqg>15De 1Qnqg>100De" }, -- first three est
		{ "Super", "100UDe>35B 50DDe>100B 25TDe>330B 12QdDe>1.5T 6QnDe>7T 3SxDe>30T 1.5SpDe>130T 750SpDe>660T" },
		{ "Omega", "25Qd>250k 35Qn>5M 90Sx>100M 40Oc>2B 1De>40B" },
		{ "Eternal", "20T>5k 10Qd>17k 400Qd>61k" },
		{ "Ethereal", "5B>130 10T>1k" }, -- est
		{ "Divine", "20k>1 200k>3" },
	} },
	{ Name = "Hotel", Level = 2260, Theme = "Hotel", Width = 10, Pads = {
		{ "Eternal", "150Qn>210k 90Sx>750k 25Sp>2.6M 5Oc>9M 1No>32M 1UDe>1.5B 1QnDe>25T 1OcDe>25Qd" }, -- last three est
		{ "Ethereal", "50Qd>15k 1Sx>300k 1Oc>15M 1De>200M 1QdDe>300B" }, -- est
		{ "Divine", "2M>8 65M>15 1.5B>33" },
		{ "Reincarnation", "500>1 300k>3" }, -- est
	}, Extra = {
		{ Tier = "Reincarnation", Gain = "3", Need = { "Ultimate", "1" }, Below1 = "Reincarnation" },
		{ Tier = "Divine", Gain = "10", Need = { "Ultimate", "1" }, Below1 = "Divine" },
	} },
	{ Name = "Hotel Floor 2", Level = 4700, Theme = "Hotel", Width = 10, Pads = {
		{ "Eternal", "1Vg>3Qn 1QdVg>30Sx 1NoVg>2.5Oc 1Tg>60Oc 1UTg>1.3No 1DTg>55No 1TTg>2De 1QdTg>45De 1QnTg>1UDe" }, -- first two est
		{ "Ethereal", "1SpDe>60T 1NoDe>2.5Qd 1QdVg>20Qn 1NoVg>200Sp 100Tg>5Oc 1DTg>120Oc 10TTg>3No" }, -- first three est
		{ "Divine", "3T>300 10Qn>10k" }, -- est
		{ "Reincarnation", "100M>7.5 3.79B>13 40B>24" },
		{ "Ultimate", "500>1 6k>2" },
	} },
	{ Name = "Hotel Floor 3", Level = 7000, Theme = "Hotel", Width = 10, Pads = { -- door level est
		{ "Divine", "2No>900k 4De>4.7M 1UDe>25M 900UDe>140M 1TDe>800M 10QdDe>5.4B" },
		{ "Reincarnation", "430B>45 6.6T>90 100T>200 1.5Qn>900 36Qn>1.5k" }, -- 6.6T, 100T gains est
		{ "Ultimate", "70k>3 10M>12 500M>50" }, -- last two est
		{ "Transcension", "100>1 4k>2" },
	} },
	{ Name = "Hotel Floor 4", Level = 10200, Theme = "Hotel", Width = 10, Pads = {
		{ "Reincarnation", "1Sp>12k 1Oc>60k" }, -- est
		{ "Ultimate", "15B>180 2T>550 50T>1.5k" },
		{ "Transcension", "500k>13 30M>58" }, -- 500k est
		{ "Sacrifice", "30k>1" },
	} },
	{ Name = "Roof", Level = 15200, Theme = "Roof", Width = 10, Pads = {
		{ "Ethereal", "1QdQg>1SxDe 1SxQg>100SxDe 1OcQg>10SpDe" },
		{ "Divine", "1NoDe>500T 15Vg>7.5Qd 8UVg>50Qd 2.49DVg>400Qd" },
		{ "Reincarnation", "100Oc>520k 800No>1.6M 1UDe>5.2M 100TDe>50M 150QdDe>200M" },
		{ "Transcension", "900M>190 50B>480 1T>1.3k"},
	} },
	{ Name = "Headquarters", Level = 21400, Theme = "HQ", Width = 8, Pads = {
		{ "Ultimate", "10Qn>25k 1Oc>10M 1UDe>5B" }, -- est
		{ "Transcension", "3Qd>6k 100Qd>25k 50Qn>100k" },
		{ "Sacrifice", "2M>5 150M>30" },
		{ "Infinity", "175>1" },
	} },
	{ Name = "Server Room", Level = 69420, Theme = "Server", Width = 8, Pads = {
		{ "Transcension", "10Sx>440k 2Sp>2M 1.5Oc>50M" },
		{ "Sacrifice", "80B>160 15T>850 3Qd>5k" },
	} },
	{ Name = "Tundra", Level = 100000, Theme = "Tundra", Width = 8, Pads = { -- door level est
		{ "Ultimate", "1TTg>1Sp 1SxTg>25Sp 1NoTg>625Sp 1Dqg>15Oc" },
		{ "Sacrifice", "3Qn>27k 150Qn>140k" },
		{ "Infinity", "20k>2" },
	} },
}

-- Boosts multiply the gain of that stat forever. Kind = Level, Stat (own at least 1) or Playtime.
Config.Achievements = {
	{ Id = "L27", Kind = "Level", Goal = 27500, Text = "Reach Level 27.5k", Boosts = { Reincarnation = 3, Divine = 10, Ethereal = 50, Eternal = 100 } },
	{ Id = "L62", Kind = "Level", Goal = 62000, Text = "Reach Level 62k", Boosts = { Ultimate = 3, Divine = "1k", Ethereal = "1M", Eternal = "1T", Omega = "1Sx" } },
	{ Id = "L88", Kind = "Level", Goal = 88000, Text = "Reach Level 88k", Boosts = { Sacrifice = 2, Transcension = 4, Ultimate = 8, Reincarnation = 16 } },
	{ Id = "S_Trans", Kind = "Stat", Goal = 1, Stat = "Transcension", Text = "Obtain 1 Transcension", Boosts = { Reincarnation = 2 } },
	{ Id = "S_Sac", Kind = "Stat", Goal = 1, Stat = "Sacrifice", Text = "Obtain 1 Sacrifice", Boosts = { Ultimate = 2.5 } },
	{ Id = "S_Inf", Kind = "Stat", Goal = 1, Stat = "Infinity", Text = "Obtain 1 Infinity", Boosts = { Transcension = 3, Reincarnation = 5 } },
	{ Id = "T1", Kind = "Playtime", Goal = 86400, Stat = "Transcension", Text = "Play for 1 Day (Requires Transcension)", Boosts = { Reincarnation = 2 } },
	{ Id = "T2", Kind = "Playtime", Goal = 172800, Stat = "Sacrifice", Text = "Play for 2 Days (Requires Sacrifice)", Boosts = { Ultimate = 2 } },
	{ Id = "T4", Kind = "Playtime", Goal = 345600, Stat = "Infinity", Text = "Play for 4 Days (Requires Infinity)", Boosts = { Transcension = 2 } },
}

-- One-time resets, done in order from the Reality menu. They wipe every stat but
-- keep areas, achievements and playtime.
Config.Reality = {
	{ Name = "WAKE UP TO REALITY", Level = 19400, Boosts = {
		Ultimate = 2, Reincarnation = 3, Divine = 5, Ethereal = 10, Eternal = 25, Omega = 50, Super = 100, Hyper = 250, Ascension = 400,
		SPrestige = "1k", Prestige = "1M", MReb = "1T", SReb = "1Qn", Rebirth = "1De", Multi = "1Vg", Cash = "1Tg",
	} },
}

return Config
