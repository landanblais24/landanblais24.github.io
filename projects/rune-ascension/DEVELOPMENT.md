# Development notes

## Architecture rules

1. **All gameplay logic is pure functions in `src/systems/`.** They take a `GameState` and return a new one.
   They never touch React, the DOM or timers, which is what makes them unit-testable.
2. **`GameStore` (`src/context/gameStore.ts`) is the only thing that replaces state.** Components call
   `store.update(s => someSystem(s, ...))`, never mutate state or compute rewards themselves.
3. **Every balancing number lives in `src/config/`.** No magic numbers in systems or components.
4. **Every bonus goes through `computeMultipliers()`** (`src/systems/multipliers.ts`). A new system
   registers a provider for its source; gameplay code reads only the final totals.
5. **Time is timestamp-based.** `catchUp(state, now)` advances the game from `state.lastTick` to `now`.
   The live loop, returning to a hidden tab and reopening the game all use it, so nothing depends on
   background timers. Gaps over 10 s count as offline time, capped at 3h 40m (`ECONOMY.offline`).
6. **Saves are versioned and validated.** Loading merges stored data onto a fresh default state, so
   new fields get defaults automatically. When the save shape changes incompatibly, bump
   `SAVE_CONFIG.version` and add a migration in `MIGRATIONS` (`src/systems/save.ts`).
7. **No fake buttons.** Systems that are not built yet show a locked preview page with no controls.

Counts (Runes opened, copies found, Rune Bulk) are exact `bigint`s and are never converted to a JavaScript
Number during calculations; multipliers for them are multiplied as fixed-point bigints (`utils/bigNum.ts`).
Cash and Gems are float64 (good up to ~1e308). `approxNumber()` exists only for display, progress bars and
float thresholds. Every number on screen goes through `utils/format.ts`.

## Phase checklist

### Phase 1: Foundation ✅
- [x] React + TypeScript + Vite project, folder structure, Vitest
- [x] Central config (`config/economy.ts`, `config/navigation.ts`)
- [x] Game state, currency system, centralized multiplier table (9 stats × 9 sources)
- [x] Passive Cash income
- [x] Gems every 30 s with countdown (HUD bar, ring timer, floating "+Gems" text, sound)
- [x] Main HUD: Cash, Gems, Passive Shards, Rebirths, Prestiges, Ultra Prestiges, Cash multiplier
- [x] Sidebar navigation (desktop) / bottom bar (mobile), URL hash routing
- [x] Sanctum overview: income, Gem Forge, timers, ascension layers, systems grid
- [x] Stats page: currencies, lifetime stats, full multiplier breakdown table
- [x] Settings: mute/volume/UI sounds, number format, reduced motion, floating text
- [x] Save system: autosave (15 s, on hide, on close), backup slot, validation, migrations
- [x] Export (download file / copy) and import (file / paste) with confirmation; reset
- [x] Offline progress with 3h 40m cap and "Welcome back" report
- [x] Synthesized sound effects (no audio files), toasts, crash-recovery screen
- [x] Unit tests for currency, multipliers, simulation, offline cap, save round-trip, formatting

### Phase 2: Runes ✅
- [x] Rune config (`config/runes.ts`): 7 categories, 42 runes, each with rarity, glyph, cost, 1-in-N odds and per-stat levels/caps
- [x] Odds engine: Rune Luck multiplies every non-base rune's chance (capped), the base rune takes the rest
- [x] Opening: cost per rune, Rune Bulk (open several per click), Rune Speed (shared cooldown), E hotkey
- [x] Auto Open (bought in the Upgrade Tree since Phase 3), runs in the live loop only, never during offline catch-up
- [x] Rune XP from duplicates (scaled by Rune XP), per-rarity XP curves, per-stat [MAX], whole-rune MAX LEVEL
- [x] `runes` multiplier provider: every owned rune multiplies its stats (Cash, Gems, Luck, Speed, Bulk, XP ...)
- [x] Category unlocks: lifetime Cash (Advanced, Cosmic Prism, Hacker), Rebirths (Celestial), Prestiges (Divine), Upgrade Tree flag (Secret)
- [x] Runes page: slanted category tabs, altar stage with burst + result reveals, cooldown bar, notable-drops feed
- [x] Rarity-coloured rune cards (odds, LVL, XP bar/MAX, stat lines) and a detail view (now / next level / max)
- [x] Rarity-scaled fanfare sounds, level-up sound, full-screen celebration for Legendary and above, discovery toasts
- [x] Save support with validation (unknown runes dropped, levels clamped), Phase 1 saves load unchanged
- [x] Tests: odds, luck caps, opening, cooldown, bulk, XP/level/max, auto open, save round-trip, balance simulation

Balance check (`npm test`, greedy bot opening non-stop, no upgrades): Advanced ~10 min, Cosmic Prism ~39 min,
Hacker ~82 min. Celestial and beyond need Rebirths/Prestiges from later phases.
### Phase 3: Rebirths, Gem timer upgrades, Upgrade Tree ✅
- [x] Upgrade Tree config (`config/upgrades.ts`): 28 nodes in 5 branches around a core, Gem costs that grow per level
- [x] Rune Opening branch: Rune Luck, Auto Open (moved here from "50 opens"), Rune Speed, Rune XP, Rune Bulk, Fortune's Favor, Hidden Altar (Secret Runes)
- [x] Gem branch: Gem Yield, Gem Timer, Gem Resonance, Gem Echo (scales with Rebirths), Crystal Heart
- [x] Special branch: Cash Flow, Golden Touch, Dreamwalker (+20 min offline cap per level), Rebirth Bargain, Head Start, Inner Focus
- [x] Equipment and Expedition branches: designed and shown, sealed until their systems exist (Equipment opened in Phase 4)
- [x] `upgrades` multiplier provider; offline cap now comes from `getMaxOfflineMs()`
- [x] Tree UI: pan (drag), zoom (wheel, pinch, buttons), Fit, branch focus, glowing connection lines, level rings, purchase burst + sound
- [x] Detail panel: icon, description, level, now/next effect, prerequisites, Rebirth requirement, cost, Upgrade and Max
- [x] Rebirth system: cost 1e9 x 10^n x 3^(n(n-1)/2); resets Cash and Rune levels/XP; keeps discoveries, Gems, upgrades, altars
      (Phase 7: Runes are never reset any more, and Rebirth costs come from a table, see below)
- [x] Rewards: Cash x(1 + Rebirths), Gems 150 x n^1.3, milestones (Celestial at 3, Hidden Altar at 10)
- [x] Rebirth page: orb, current vs next multiplier, requirement bar with ETA, rewards, resets/keeps, milestones, confirm dialog, celebration
- [x] Saves: upgrade levels validated; Phase 2 players who had Auto Open keep it
- [x] Tests: tree integrity, buying, effects, offline cap, rebirth, saves, rebirth-loop balance simulation

Balance (`npm test`, greedy bot buying the cheapest upgrade and rebirthing ASAP): Rebirth 1 at ~41 min, 2 at ~67 min,
a quick burst to Rebirth 7 at ~97 min when the Hacker/Celestial altars open, then Rebirth 8 at ~2h50m and a wall.
Later phases (Pets, Expeditions, Prestige) add the multipliers to push past it; Phase 7 does the full balance pass.
### Phase 4: Capsules, Pets, Rings, Necklaces, Artifacts, Shop ✅
- [x] Config: 5 Capsule tiers (`config/pets.ts`, 60 to 250K Gems, opened by Rebirths 0/1/3/6/10), 25 Pets over 7 rarities,
      10 Rings + 10 Necklaces (`config/artifacts.ts`) from the Shop, Rebirth milestones or Expeditions (Phase 5 exclusives)
- [x] Items are instances (`{uid, id, locked}`), so duplicates can be locked, equipped and deleted one by one
- [x] Hatching x1/x3/x10: rolls first, checks storage after auto-delete, then spends; odds shown per Pet; auto-delete by rarity
- [x] Pet inventory: equip/unequip (a full row swaps out the weakest), Equip Best, Unequip All, lock, delete, Clean up by rarity
- [x] Slots: 2 Pets, 3 Rings, 3 Necklaces to start; Equipment branch of the Upgrade Tree adds more; locked slots point there
- [x] Attunement (Equipment branch): +5% per level to the bonus part of every Pet and Artifact stat
- [x] Detail dialog: stats, origin, times found, and a side-by-side comparison with the item equipping would replace
- [x] Pet and Artifact Index with "???" for undiscovered entries and source tags (Gem Shop / Rebirth milestone / Expedition exclusive)
- [x] Gem Shop: 4 rotating Artifact offers every 2 h (seeded, same for everyone, one purchase each), Capsules, Artifact Cache
      with odds, Pet/Artifact Storage +10 (x10), and a "Not Sold Here" list
- [x] Rebirth milestones grant Phoenix Band (2) and Ember Torc (5)
- [x] Reveal overlay: Capsule wobble, crack, staggered cards with rarity glow, NEW badges, rarity sound, Hatch again
- [x] Saves: inventories, equipped lists (capped by slots), shop state and uid counter are validated on load
- [x] Tests: hatching, storage, equip/swap, Attunement, lock/delete/clean-up, artifacts, shop rotation, cache, storage, saves

Balance (bot also hatches the best Capsule when it has 2x the price, keeps rarer Pets and equips the best):
Rebirth 1 at ~38 min, 2 at ~73 min, 3-6 at ~87-93 min, 7 at ~103 min, 8 at ~2h15m, 9 at ~3h34m, 10 at ~4h42m.
Late Pet values were cut so the Pet bonus tops out around x1.6M Cash instead of x1.8e9.
### Phase 5: Passives, Passive Shards, Troops, Expeditions, offline Expedition rewards ✅
- [x] Config: 6 Expedition difficulties (`config/expeditions.ts`) with power and Rebirth requirements, reward intervals
      from 1 to 20 min, and weighted reward tables; 10 troops (`config/troops.ts`); 22 Passives and 3 Crates (`config/passives.ts`)
- [x] Troops: recruited and trained (10 levels, +20% power each) with Cash, kept through Rebirths; loot/speed/rare bonuses
- [x] Expeditions run on timestamps only: one reward roll per interval, loot piles up for the max offline time
      (3h 40m + Dreamwalker) after each claim, then waits; the same code runs online and after the game was closed
- [x] Rewards: Cash (minutes of income, converted when claimed), Gems, Passive Shards, Gem Shop Artifacts by rarity,
      the 6 Expedition-exclusive Artifacts and an exclusive Secret Passive on the hardest difficulties
- [x] Items that do not fit in storage are salvaged into Gems/Shards instead of being lost
- [x] Send / Retrieve / Claim / Claim All, a separate troop picker (in-use and too-weak troops greyed out), possible
      rewards with live percentages, obtained loot, next-reward and running timers, loot-space bar
- [x] Upgrade Tree: Spoils, Forced March, Barracks (+Expedition slots), Treasure Sense, Drill Sergeant, Inner Focus
      now work; new Soul Socket node (+1 Passive slot, max 2)
- [x] Passives: Crates opened with Shards (x1/x5) with rarity odds, 3 slots, one copy of each Passive equipped,
      Equip Best, Unequip All, lock, delete, Clean up, index, hexagon portraits, Crate reveal
      (Phase 7 replaced Crates with the Passive Altar roll system, see below)
- [x] Welcome Back report counts Expedition rewards found while away; Sanctum shows the next Expedition reward timer
- [x] Rolled rewards, Crates, Capsules and Caches are saved at once, so refreshing cannot re-roll them
- [x] Saves: troops, runs (owned distinct troops, slot limit, clock-safe timestamps, loot), Passives validated
- [x] Tests: troops, sending rules, timestamp rolling (one step = many steps), loot cap, claiming, salvage, bonuses,
      Claim All, Rebirth keeps troops, Crates, Passive equip rules, Inner Focus, Soul Socket, saves, offline

Balance (the bot now also recruits troops with spare Cash, keeps Expeditions running, claims every 30 min and opens
Crates): Rebirth 1 at ~37 min, 2 at ~77 min, 8 at ~2h, 10 at ~4h27m: Phase 5 helps without breaking the curve.
### Phase 6: Prestiges, Ultra Prestiges, Secret Runes, extra progression ✅
- [x] Prestige (needs 10 Rebirths): resets Cash and Rebirths (Rune levels too until Phase 7); pays Prestige Points (PP)
- [x] PP grow with Cash earned this Prestige (`(cash / 1e36) ^ 0.05`) and with time (`x sqrt(1 + minutes / 20)`, offline included)
- [x] Prestige multipliers from PP earned this Ultra cycle: Cash `(1 + PP)^8`, Gems and Rune XP `(1 + PP)^0.5`
- [x] 10 Prestige Perks bought with PP (Momentum, Rune Memory, Gem Vault, Lucky Star, Auto Rebirth, Quick Hands,
      Veterans, Deep Sleep, Echoes of the Past, Golden Age), some gated behind 1-3 Prestiges
- [x] Auto Rebirth toggle (Perk), only while the game is open; on both the Prestige and Rebirth pages
- [x] Ultra Prestige (needs 3 Prestiges and 400 PP earned, x6 each time): resets Prestiges and Gems (and Rune levels until Phase 7);
      gives Cash x30, Gems x3, +25% Rune Luck, +10 Rune max levels, +50% PP, 50K Gems; keeps Perks and PP
- [x] Ultra milestones: Ascendant Halo, +1 Pet / Expedition / Ring / Necklace / Passive slots
- [x] Prestige milestones: Divine altar (P1), Hidden Altar for Secret Runes (P2), Crown of Renewal and
      Ascendant Carving (P3), Runic Mastery (P4)
- [x] Secret and Divine Runes rebalanced so they no longer make Rebirths chain instantly
- [x] Runes can level past their normal max (Ultra Prestiges, Ascendant Carving upgrade)
- [x] Unlocks use best-ever counts, so Prestiging never re-locks altars, Capsules, Crates or Expeditions
- [x] HUD shows Prestige Points; Stats shows best and lifetime counts; Sanctum layer cards open their pages
- [x] Old saves load (best counts filled in, Perks clamped, Auto Rebirth cleared without its Perk)
- [x] Tests: `prestige.test.ts` (13) and a 30-hour Prestige simulation in `balance.test.ts`

Balance (sim bot, seed 11): Prestige 1 at ~4h15m, Ultra 1 at ~6h35m, Ultra 2 at ~9h15m, Ultra 3 at ~16h, Ultra 4 at ~35h.
Each Ultra takes longer than the one before; Prestiges come in quick bursts right after an Ultra, then slow down.
### Phase 7: Animation and sound polish, balance pass, achievements, testing ✅
- [x] Achievements with Gem rewards and a permanent Achievement Cash bonus (`config/achievements.ts`), Stats leaderboards
- [x] Runes are never reset by Rebirth, Prestige or Ultra Prestige
- [x] Passive Altar: roll Passives with Shards; rarer Passives carry more stat lines; duplicates level them
- [x] Sound and music settings, reduced motion, celebrations; balance pass with the simulation bot

### Update: Rune system, progression, Passives and extreme bulk ✅
- [x] **Big numbers.** Countable values are exact `bigint`s: Rune copies (`found`), `totalOpened`, `bestBulk` and the
      bulk itself. `utils/bigNum.ts` multiplies them exactly (`mulFloor`) and multiplies multipliers as 18-digit
      fixed-point bigints (`Fixed`), so a Rune Bulk of 27,354,926,783,472,816,789 is exact, never a rounded float.
      Cash and Gems stay float64 (they are spent by fractions and can reach 1e308). Saves write bigints as digit strings.
- [x] **One formatter** (`utils/format.ts`) for numbers and bigints: suffixes K ... Dc ... Vg ... then aa, ab, ...,
      plus Scientific, Engineering and a new **Full** mode (every digit, comma-grouped) in Settings
- [x] **Save v2 + migration**: v1 counts become bigints, and Passive levels are rescaled from the old max of 10 to the
      new rarity max (old 10/10 is new max; 1 stays 1). Older saves still load through every earlier migration.
- [x] **Statistical batch opening** (`utils/distributions.ts`): an opening of N Runes draws each Rune's copy count from
      the multinomial distribution as a chain of binomials, rarest Rune first. Binomial draws with a mean under 100 are
      exact (inverse CDF), so 1-in-10^21 Runes still drop at their true rate; bigger means use a normal approximation
      around an exact bigint mean, clamped to [0, n]. The counts always add up to N exactly. Cost: O(Runes in the
      category), the same for 10 or 10^27 Runes. No per-Rune objects; levels are applied in one pass per Rune.
- [x] **Upgrade Tree branches with hundreds of levels**: Rune Luck (500), Rune Speed (250), Rune Bulk (1000),
      Passive Luck (400), Passive Speed (200). Each is a `curve`: additive per level first, then multiplicative,
      with milestone boosts (`StatCurve` in `config/upgrades.ts`); costs grow `base * growth^level * (level+1)^power`.
      Rune Speed stops at the 0.15 s floor; luck keeps a valid distribution (base Rune always >= 5%, nothing above 50%).
      Passive Luck/Speed are separate stats and never touch Runes, and Rune Luck/Speed never touch Passives.
- [x] **Rune Bulk** has no cap. **Runes are the main source**: unlike other Rune stats, Rune Bulk multiplies across
      Runes, and rarer Runes give far more (at max level: rare x1.8, epic x2.5, legendary x5, mythic x10, secret x40,
      the 1-in-10^15+ endgame Secrets x500), so a full collection reaches ~1e46. The tree adds a modest boost
      (+0.5 per level for 20 levels, then x1.005 per level, x1.5 per 100: about x80K when maxed). Other sources:
      Rebirths (+10% each), Prestiges (x1.5 each), Ultras (x4 each), Pets, Artifacts, Passives, Perks and Bulk
      Milestones, all through `computeMultipliers()`.
- [x] **Bulk Milestones** (`config/bulk.ts`) at 10, 100, 1K, 1M, 1B, 1T, 1Qa, 1Qi, 1Sx, 1Sp: Gems once, permanent
      multipliers, an altar aura and expansion unlocks. Bulk achievements (1K ... 1Sx).
- [x] **Rune Expansion branch** (17 Gem nodes, chained): 43 more Runes inside the 7 existing altars (85 in total),
      up to Secret Runes at 1 in 10^21. Some need two expansions; the two Ultimate expansions also need a Bulk
      Milestone. Locked Runes stay visible with "Needs ..." and are not in the drop pool.
- [x] **Passive Shard upgrades**: per-rarity max levels (common 20 ... secret 75) and Shard costs; level, current and
      next value, cost, progress bar, Upgrade and Max. Duplicates add free progress; maxed duplicates refund Shards.
- [x] **Rebirth**: first one costs $100M, then `1e8 * 1e7^(n^0.7)`, x1,000 per Prestige and x1e12 per Ultra.
      **Prestige** needs 10 Rebirths and its own Cash (`1e38 * 1e4^n * 1.5^(n(n-1)/2)`); **Ultra** needs Prestiges,
      PP earned (400 x6 per Ultra) and `1e55 * 1e14^u` Cash. All three have Buy 1 and Buy Max (`planPurchase` in `systems/rebirth.ts`),
      showing count, Cash, next requirement, affordable count, exact total cost and multiplier gained. Buy Max checks
      every requirement for each purchase, so it can never skip one.
- [x] **Settings**: Show Rune Reward Popups (saved; off hides the reveal, rare-drop flash and discovery toasts, never
      the rewards) and Bulk opening results (Combined by default; Individual for openings of up to 10)
- [x] Tests: `extremeBulk.test.ts` (28) plus updated suites, 134 tests in total

Balance (sim bots, after this update): categories (median of 7 seeds) Advanced ~9 min, Cosmic ~33 min, Hacker ~59 min.
Rebirth sim (seed 7): Rebirth 1 at ~22 min, 6 at ~68 min, 10 at ~3h30m. Prestige sim (seed 11): Prestige 1 at
~5h, Ultra 1 at 6h, Ultra 2 at 7h30m, Ultra 3 at 14h. Run with `BOT_DEBUG=1` for a 15-minute economy trace.
(The Rebirth / Prestige / Ultra costs and Buy Max above were replaced by the next update.)

### Update: Rune stat lines, reset layers like Rebirth, Rune Clone, rebalance ✅
- [x] **Rune stat lines**: "xN" lines multiply, "+N" lines add (`add: true`, helper `a()` in `config/runes.ts`). Per stat:
      `(1 + sum of +N lines) x product of xN lines`, across all Runes. Rarer Runes carry more and stronger lines
      (common 2 ... endgame 7). Lines come from per-altar budgets.
- [x] **Early Rune Bulk**: Ember (the first Rune) has "+1 Rune Bulk" at level 1, "+5" at max; Pebble +1.6 ... +8,
      Breeze up to +12. Later altars' flat lines grow slowly (x(1 + depth / 4)); their "x" lines take over.
- [x] **"x Rune Bulk" lines are big**: at max level Epic x2, Legendary x3, Mythic x5, Secret x12 on the Basic altar,
      a bit more on each later altar (x(1 + depth / 8) above x1, e.g. Hacker Mythic x11); endgame Runes x1000. Level 1
      gives a tenth of the way (Tide x1.1 -> x2, Glimmer x1.4 -> x5).
- [x] **Rune XP**: each altar's first level costs far more than the last altar's (xpBase 4 / 50 / 1K / 10K / 2M / 1e8 /
      1e10) and each level costs x1.45 (Basic) ... x1.75 (Secret) more, so a new altar's Runes don't max the moment it
      opens even with a huge Bulk.
- [x] **Rune Clone** (new stat, whole "+1" lines only): the rarest Rune of each altar (Glimmer, Paragon, Singularity,
      Mainframe, Eclipse, Genesis, Unnamed) has a fixed "+1 Rune Clone" that does not level. Every Rune you get comes
      with that many free copies (+1 = double, up to +7). Exact for any count (`applyClone` in `systems/runes.ts`);
      the altar shows "+X cloned"; Stats shows it as "+N".
- [x] **Rune Speed** floor 0.001 s (starts at 1 s). Openings due inside one game tick are made as one batch
      (`openDueRunes`, at most 1,000 per tick). **Gem timer** floor 1 s.
- [x] **Rings** boost Gems + Rune Speed; **Necklaces** boost Cash + Rune Bulk (every Artifact, by rarity).
- [x] **Shop**: no rotation, no stock; every Artifact is listed with x1 / x10 / Max.
- [x] **Rebirth**: needs $1M Cash; gain = Rebirth Gain x (Cash / $1M)^0.1, not rounded (1, 1.1, 1.2 ...).
      Prestiges and Ultras raise the requirement (`(1+P)^6`, `(1+U)^30`). Cash bonus `1 + (sqrt(1+R) - 1) x Perk power`.
- [x] **Auto Rebirth** (Perk) no longer resets: every second it gives one full Rebirth's worth (what pressing Rebirth
      would give right now), plus the matching Gems, online and offline (`flowAutoRebirths`, from `advanceTime`).
- [x] **Prestige** works like Rebirth: a set requirement of 50K Rebirths that does not rise with Prestiges (only x100
      per Ultra Prestige); gain = Prestige Gain x (Rebirths / requirement)^0.15, at least 1 (x100 over: 2).
      Still pays Prestige Points (Cash this run and time). Rune Bulk `x(1 + P)`, Prestige Cash `(1 + PP)^2.5`.
- [x] **Auto Prestige** (Ultra Upgrade, 1 Ultra Point): Prestiges stop resetting and you get one full Prestige every
      second, Rebirths and Cash kept (`flowAutoPrestiges`). Prestige Points still need a manual Prestige.
- [x] **Ultra Prestige**: needs 200 Prestiges x (1 + Ultras)^7.5 (200, 36K, 750K ...). It has to rise: with Auto Prestige
      a full Prestige lands every second, so a set amount would be passed seconds after each Ultra. Gain =
      (Prestiges / requirement)^0.25. Bonuses as powers of (1 + U): Cash ^5, Gems ^1.6, Rune Bulk ^2, Rebirth Gain ^1,
      Rune Luck +10% each. Rune levels +10 per whole Ultra. Pays 1 Ultra Point per Ultra gained.
- [x] **Ultra Upgrades** (new panel on the Prestige page, bought with Ultra Points, never reset): Auto Prestige,
      Prestige Power (Prestiges x1.5/lvl), Ultra Bulk (Rune Bulk x2/lvl), Rebirth Surge (Rebirth Gain x2/lvl),
      Ultra Fortune (Cash x10/lvl). Their stat bonuses show as the "Ultra Upgrades" source in Stats.
- [x] **Rarer Runes are rarer**: chances divided by rarity (Rare x1.5, Epic x2.5, Legendary x4, Mythic x6, Secret x8;
      Glimmer is now 1 in 30K). Rune Luck counts for less: Luck lines on Runes are much smaller, Luck Nexus x1.01/lvl,
      Ultra +10% each. Rare Runes need less XP per level to match, so once found they still level.
- [x] **Higher levels cost more and more**: past level 10 each level costs an extra 1.1 ^ (d^2 / 6), d = levels past 10
      (level 20: x5, level 30: x570). It also stops Bulk from running away (Bulk levels Runes, Runes give Bulk).
- [x] **19 new Runes**: Basic Spark, Rill, Bramble; Advanced Facet, Lattice, Bastion; Cosmic Orbit, Corona, Starwell;
      Hacker Socket, Daemon, Proxy; Celestial Dawn, Nimbus, Halcyon; Divine Psalm, Vigil; Secret Rumor, Lacuna.
      Each sits between two existing rarities; the first 15 lean on Rune Bulk, Gems and XP rather than Cash.
- [x] **21 more Runes**: Basic Pollen, Cairn, Beacon; Advanced Gauge, Rampart, Vector; Cosmic Aster, Parallax, Redshift;
      Hacker Cache, Exploit, Backdoor; Celestial Zephyr, Vesper, Solace; Divine Hymn, Canticle, Exalt;
      Secret Hush, Riddle, Nullmark.
- [x] **Two new altars** (new unlock type `ultras`): **Abyss** opens at 1 Ultra Prestige (Silt, Murk, Undertow, Trench,
      Kraken, The Maw, Leviathan, Abyssal Eye) and **Aether** at 3 (Mote, Drift, Gleam, Ether, Skyforge, Starsong,
      Ascension, Aetherheart). Their rarest Runes carry "+1 Rune Clone" too (up to +9 in all). 141 Runes in total.
- [x] **"x Rune Bulk" lines start small** (2% of the way at level 1, then grow with levels) so many Runes found at
      once don't explode Bulk; middle altars need more XP to start (xpBase 4 / 50 / 5K / 200K / 2e7 / 1e8 / 1e10 /
      1e14 / 1e16).
- [x] **Rebirth ladder**: 1 / 10 / 100 / 1K / 5K / 10K, then Prestige at 50K. Hacker altar: $5T earned.
- [x] **Expeditions** roll a reward every minute on every difficulty. Harder rows pay more per roll, with item weights scaled down.
- [x] **Late-game Gem sinks** right of Crystal Heart, opening around 1B Gems with 500 levels each and costs that keep
      climbing: Gem Overflow (Gems x1.1/lvl), Golden Vault (Cash x1.25), Bulk Lattice (Bulk x1.03),
      Luck Nexus (Luck x1.02), Rebirth Engine (Rebirth Gain x1.05), XP Forge (Rune XP x1.05).
- [x] Tests: reset-layer, Auto Rebirth, Auto Prestige, Ultra Upgrade and Rune Clone tests, updated suites (140 in total).

Balance (sim bots): categories (median of 7 seeds, no upgrades) Advanced ~13 min, Cosmic ~2h25m, Hacker ~4h30m.
Rebirth sim: first Rebirth ~13 min, 100 at ~20 min, 1K at ~31 min, 10K at ~1h10m. Prestige sim: Prestige 1 at
~2h30m, Ultra 1 at ~3h35m, Ultra 2 at ~4h25m, Ultra 3 at ~19h. Trace: `BOT_DEBUG=1` (every 15 min), `BOT_TRACE_MS=60000`
for every minute, `BOT_SRC=1` to add Rune Bulk sources and Rune levels.

## How to test Phase 1

1. `npm run dev`, open http://localhost:5173. A welcome toast appears; Cash ticks up at $2/s.
2. Watch the Gems pill: its bar fills over 30 s, then +5 Gems pops up with a sound.
3. Open **Stats**: lifetime numbers and the multiplier table (all x1 until later phases add sources).
4. Open **Settings**: change the number format and watch the HUD; toggle mute and test the sound.
5. **Export → Download**, change something, then **Import from file** with that file: progress is restored.
6. Close the tab, wait over a minute, reopen: a "Welcome back" report shows what you earned offline.
7. Click any locked menu (Runes, Pets ...): a preview shows what arrives in which phase.
8. `npm test` runs the logic tests (12 tests).

## How to test Phase 2

1. Open **Runes**. Press **Open** (or the E key): $10 is spent, a rune bursts out of the altar and its card lights up.
2. Keep opening. Duplicates fill the cyan XP bar; levels raise the card's multipliers and the HUD's Cash multiplier.
3. Click any card for its detail view: level, XP, current vs next-level bonus and the level where each bonus maxes.
4. Once **Auto Open** is bought in the Upgrade Tree (Phase 3), toggle it and switch pages; it keeps opening (with sounds for good drops).
5. Earn $5K in total to unlock **Advanced**; its Ward rune adds Rune Bulk, which turns the button into "Open x2".
6. **Stats** now shows a Runes section and a lit-up "Runes" column in the multiplier table.
7. Dev builds expose `window.__runeStore` in the browser console for debugging (not included in `npm run build`).

## How to test Phase 3

1. Wait for a few Gem payouts (or play a while), then open **Upgrade Tree**. Drag to move, scroll or pinch to zoom,
   press Fit to see everything, and click a branch chip to jump to it.
2. Click **Runic Core** and press **Upgrade**: the node bursts, its ring turns rainbow (MAX) and its neighbours light up
   with Gem price tags. Nodes you can afford pulse.
3. Buy **Gem Yield**: the HUD shows more Gems per payout. **Gem Timer** makes the Gem bar fill faster.
4. Buy **Rune Luck** then **Auto Open**: the Auto Open toggle on the Runes page unlocks.
5. Every branch can be bought now; nodes of systems that do not exist yet would show a seal.
6. Reach $100M Cash and open **Rebirth**: press **Buy 1**, confirm, and watch the celebration. Cash resets (Runes keep
   their levels since Phase 7), the Cash multiplier becomes x2, you get 150 Gems, and the next Rebirth costs ~$1Qa.
7. With Dreamwalker bought, the Sanctum page and the Welcome Back report show the longer offline cap.

## How to test Phase 4

1. Collect some Gems (payouts every 30 s), open **Pets** and press **Hatch x1** on the Sprout Capsule: the capsule wobbles,
   bursts and reveals a Pet card with a NEW badge. **Hatch again** repeats it from the overlay.
2. Press **Equip Best**: the two best Pets fill the slots and the "Pets:" chip and HUD Cash multiplier go up.
   Locked slots say "Upgrade Tree"; buy **Pet Slot** in the Equipment branch to open one.
3. Click a Pet card: the dialog compares it with the Pet it would replace. Try **Lock** (Delete greys out), **Equip**, **Delete**.
4. Tick a rarity under **Auto-delete on hatch** and hatch x10: those Pets show "Auto-deleted" and never reach the inventory.
5. Use **Clean up up to Common**: it asks "Delete N?" and keeps locked and equipped Pets.
6. Open **Shop**: buy a rotating Ring or Necklace (it turns "Sold" until the timer rolls over), open an **Artifact Cache**,
   and buy **Pet Storage +10**. Capsules above your Rebirth count are greyed out with their requirement.
7. Open **Artifacts**: switch between Rings and Necklaces, Equip Best, and check the index's source tags.
8. Rebirth twice: the Phoenix Band arrives as a milestone reward and the Tide Capsule opens after the first.

## How to test Phase 5

1. Earn $10K and open **Expeditions**. Scroll to the **Barracks** and press **Recruit** on the Militia.
2. Press the **+** on the Easy row: the troop picker opens with the Militia selected. Press **Send**.
   The row now shows "Next reward in", "Running for" and the loot-space bar; a reward arrives every minute.
3. Close the tab for a while (or the whole browser) and come back: Welcome Back counts the Expedition rewards found
   while away, and the row shows them under "Obtained". After 3h 40m without a claim the row says "Loot full".
4. Press **Claim** (troop keeps going) or **Retrieve** (troop comes home). Item drops get a reveal; currency-only
   loot shows a toast. **Claim All** collects every row at once.
5. Open **Passives** and press **Roll** (25 Shards) at the Passive Altar; see "How to test Phase 7" for the details.
6. In the **Upgrade Tree**, the Expedition branch (Spoils, Forced March, Barracks ...), Inner Focus and the new
   Soul Socket can now be bought. Medium needs 25 Power: train the Militia or recruit a Shieldbearer.

## How to test Phase 6

1. Reach 10 Rebirths (or use an old save) and $1e38 Cash. The Rebirth page shows "You can Prestige now".
2. Open **Prestige**: the panel shows the PP you would get, the next-point target, the time bonus and the Cash
   requirement. Press **Buy 1** and confirm: a gold celebration plays, Cash and Rebirths reset (Runes stay) and the
   Divine altar opens. Altars, Capsules and Expeditions you already unlocked stay unlocked.
3. Spend PP on Perks. Buy **Auto Rebirth** (after Prestige 1) and flip its switch: Rebirths happen on their own.
4. Reach Prestige 2 and buy the **Hidden Altar** in the Upgrade Tree to open Secret Runes.
5. After 3 Prestiges, 800 PP earned and $1e55 Cash, press **Ultra Prestige**: a pink celebration plays, Gems reset to 50K,
   the Ascendant Halo arrives, and Rune cards show a max level 10 higher (Ember 35 instead of 25).
6. **Stats > Ascension** shows best and lifetime counts; the HUD's Prestige pill shows your PP.

## How to test the Rune system, progression, Passives and extreme bulk update

1. `npm test` runs everything; `src/systems/__tests__/extremeBulk.test.ts` covers this update on its own.
2. **Bulk**: buy Rune Bulk levels in the Upgrade Tree. The Bulk chip on the altar and the Open button (xN) grow;
   hover the Bulk chip for the full number. Pick **Settings > Number format > Full** to see every digit anywhere.
3. **Batch opening**: open with a big bulk. One combined "Last opening" list shows each Rune's count, rarest first,
   with NEW / LVL+ / MAX / DUP tags. The Open button never opens more than your Cash pays for.
4. **Milestones**: crossing 10, 100, 1K ... Bulk shows a "Bulk Milestone" toast with Gems; the altar gains an aura and
   **Stats > Multipliers** gets a Bulk Milestones column.
5. **Popups**: turn **Show Rune Reward Popups** off in Settings and open Runes: no reveal or flash, only a short
   "Opened N Runes" line, and **Stats > Runes opened** still grows by exactly N.
6. **Expansions**: in the Upgrade Tree click the **Rune Expansion** chip. Before buying, the new Runes show on the
   Runes page as Locked with "Needs ...". After buying, they get real odds and can drop.
7. **Passives**: select an owned Passive: level x/max, current and next value, the Shard progress bar, **Upgrade** and
   **Max**. Passive Luck / Speed in the tree change the rates list and Auto Roll speed, not the Rune odds.
8. **Reset layers**: Rebirth and Prestige (and Ultra) pages show count, Cash, next requirement, affordable count,
   total cost and multiplier gained. **Buy Max** buys them all at once and charges exactly the total shown.
9. **Old saves**: import a v1 save: Rune counts survive exactly and Passive levels keep the same share of their max.

## How to test the Rune lines, reset layers and Rune Clone update

1. `npm test`; `BOT_DEBUG=1 npx vitest run src/systems/__tests__/balance.test.ts --silent=false` prints the pacing.
2. **Runes**: Ember shows "+1 Rune Bulk" at level 1, and the Open button turns into "Open x2" right away. Glimmer
   (Basic, now 1 in 30K) shows "+1 Rune Clone"; once found, every opening shows "+X cloned" (twice the Runes).
   New Runes (Spark, Rill, Bramble, Pollen, Cairn ...) sit between the old ones on every altar. The Abyss and Aether
   tabs say "Ultra Prestige 1 time" / "3 times" until reached, then open like any altar.
3. **Rebirth** at $1M: the orb shows "(+1.13)" etc., and the text says how much more you'd get by waiting.
4. **Auto Rebirth** (Perk after Prestige 1): switch it on. The Rebirth button becomes "Auto Rebirth: +N Rebirths/s,
   no reset", where N is exactly the "(+N)" a manual Rebirth showed; the count climbs while Cash keeps growing.
5. **Prestige** at 50K Rebirths: "+N Prestiges"; the requirement stays at 50K until you Ultra Prestige (then x100).
   **Ultra** at 200 Prestiges (x(1 + Ultras)^7 after that) gives Ultra Points. In **Ultra Upgrades** buy Auto Prestige
   (1 UP), switch it on in the Prestige panel: "+N Prestiges/s, no reset", N = the manual Prestige gain.
6. **Artifacts**: Rings list Gems and Rune Speed; Necklaces list Cash and Rune Bulk.
7. **Upgrade Tree**: the six late-game Gem nodes sit to the right of Crystal Heart.

## Design notes for Phase 5 (from the Expedition reference screenshots, now built)

Keep the layout ideas, not the look: one coloured row per difficulty with an assigned troop portrait, "next reward
in" and "running for" timers, an obtained-rewards counter with Retrieve, possible-rewards icons with percentages
and a Send button for empty slots, a "Max offline time" note, Claim All at the bottom, and a separate troop picker
grid where troops already on a mission are greyed out as "In use".
