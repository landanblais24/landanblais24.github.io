import { describe, expect, it } from 'vitest';
import { BULK_MILESTONES } from '../../config/bulk';
import { PASSIVE_CONFIG, PASSIVES } from '../../config/passives';
import { PRESTIGE_CONFIG, ULTRA_CONFIG } from '../../config/prestige';
import { EXPANSION_BY_ID, RUNE_EXPANSIONS } from '../../config/runeExpansions';
import { CATEGORY_BY_ID, RUNE_BY_ID, RUNE_CATEGORIES, RUNE_CONFIG } from '../../config/runes';
import { REBIRTH_CONFIG, UPGRADE_BY_ID } from '../../config/upgrades';
import { approxNumber, fixed, fixedFloor, fixedMul, fixedPow, mulFloor, parseBig } from '../../utils/bigNum';
import { sampleBinomial, sampleMultinomial } from '../../utils/distributions';
import { formatCount, formatNumber, suffixFor } from '../../utils/format';
import { seededRng } from '../../utils/rng';
import { getAchievementMetrics } from '../achievements';
import { runeMaxLevel, statValueAt } from '../runeBonuses';
import { getBulkAura, nextBulkMilestone, recordBulk } from '../bulkMilestones';
import { computeMultipliers } from '../multipliers';
import {
  getAutoRollMs,
  getPassiveLuck,
  getPassiveMaxLevel,
  getPassiveRates,
  getPassiveUpgradeStatus,
  grantPassive,
  passiveUpgradeCost,
  upgradePassive,
  upgradePassiveMax,
} from '../passives';
import {
  buyUltraUpgrade,
  flowAutoPrestiges,
  getPrestigeGain,
  getPrestigePointGain,
  getPrestigeRequirement,
  getUltraGain,
  getUltraRequirement,
  isAutoPrestiging,
  prestige,
  setAutoPrestige,
  ultraPrestige,
} from '../prestige';
import { flowAutoRebirths, getAutoRebirthRate, getRebirthGain, getRebirthGemReward, getRebirthRequirement, rebirth } from '../rebirth';
import { advanceTime } from '../simulation';
import { applyClone, getBulkAmount, getCategoryRunes, getOpenCooldownMs, getRuneChances, getRuneClone, isCategoryUnlocked, openRunes } from '../runes';
import { decodeSave, encodeSave, normalizeState } from '../save';
import { createInitialState, type GameState } from '../state';
import { buyUpgrade, getNodeStatus, getUpgradeCost } from '../upgrades';

const T0 = 1_700_000_000_000;
const HUGE = 27_354_926_783_472_816_789n;

const base = (): GameState => createInitialState(T0);
const withUpgrades = (upgrades: Record<string, number>, s: GameState = base()): GameState => ({ ...s, upgrades: { ...s.upgrades, ...upgrades } });
const withCash = (cash: number, s: GameState = base()): GameState => ({ ...s, currencies: { ...s.currencies, cash } });
/** Owns every Rune (optionally except one category) at its max level. */
const withMaxedRunes = (s: GameState, except?: string): GameState => ({
  ...s,
  runes: {
    ...s.runes,
    owned: Object.fromEntries(
      RUNE_CATEGORIES.filter((c) => c.id !== except)
        .flatMap((c) => c.runes)
        .map((r) => [r.id, { level: runeMaxLevel(r), xp: 0, found: 1n }]),
    ),
  },
});

describe('big numbers', () => {
  it('multiplies big integers by floats exactly', () => {
    expect(mulFloor(HUGE, 1)).toBe(HUGE);
    expect(mulFloor(10n ** 30n, 0.5)).toBe(5n * 10n ** 29n);
    expect(mulFloor(HUGE, 3)).toBe(HUGE * 3n);
    // 1.1 is not exact in binary: the result is floor(n * the real double 1.1).
    expect(mulFloor(10n, 1.1)).toBe(11n);
  });

  it('keeps fixed-point products exact far past 2^53', () => {
    expect(fixedFloor(fixedMul(fixed(2), fixed(4)))).toBe(8n);
    expect(fixedFloor(fixedPow(fixed(10), 25))).toBe(10n ** 25n);
    expect(fixedFloor(fixedPow(fixed(2), 100))).toBe(2n ** 100n);
  });

  it('reads saved numbers as bigints', () => {
    expect(parseBig('27354926783472816789')).toBe(HUGE);
    expect(parseBig(42)).toBe(42n);
    expect(parseBig('nope', 7n)).toBe(7n);
    expect(parseBig(-3, 1n)).toBe(1n);
    expect(parseBig('9'.repeat(500), 1n)).toBe(1n); // refuses absurd strings
  });

  it('formats with one central formatter: suffixes past Decillion and a full-number mode', () => {
    expect(formatNumber(HUGE, 'full')).toBe('27,354,926,783,472,816,789');
    expect(formatCount(HUGE)).toBe(`27.3${suffixFor(6)}`);
    expect(formatNumber(1e33)).toBe(`1${suffixFor(11)}`);
    expect(formatNumber(4.56e34)).toBe(`45.6${suffixFor(11)}`);
    expect(suffixFor(11)).toBe('Dc');
    expect(formatNumber(1e36)).toMatch(/^1[A-Za-z]+$/);
    expect(formatNumber(1e100)).toMatch(/^10[A-Za-z]+$/);
    expect(formatCount(1234n)).toBe('1,234'); // counts are exact under a million
    expect(formatCount(1_234_000_000n)).toBe('1.23B');
  });

  it('saves and loads huge Rune counts without losing a digit', () => {
    const s = base();
    s.runes = { ...s.runes, totalOpened: HUGE, bestBulk: HUGE, owned: { ember: { level: 3, xp: 0, found: HUGE * 1000n } } };
    const loaded = decodeSave(encodeSave(s), T0);
    expect(loaded.runes.totalOpened).toBe(HUGE);
    expect(loaded.runes.bestBulk).toBe(HUGE);
    expect(loaded.runes.owned.ember.found).toBe(HUGE * 1000n);
  });

  it('migrates a v1 save: numbers become bigints, Passive levels keep their strength', () => {
    const raw = JSON.parse(JSON.stringify({ ...base(), runes: { ...base().runes, totalOpened: 0, bestBulk: 1 } }, (_k, v) => (typeof v === 'bigint' ? Number(v) : v)));
    raw.version = 1;
    raw.runes.totalOpened = 1234;
    delete raw.runes.bestBulk;
    raw.runes.owned = { ember: { level: 7, xp: 2, found: 30 } };
    raw.passives.owned = { pocket_change: { level: 10, found: 12 }, midas_spark: { level: 1, found: 1 } };
    const n = normalizeState(raw, T0);
    expect(n.version).toBe(2);
    expect(n.runes.totalOpened).toBe(1234n);
    expect(n.runes.bestBulk).toBe(1n);
    expect(n.runes.owned.ember).toEqual({ level: 7, xp: 2, found: 30n });
    // Old max (10) maps to the new rarity max; level 1 stays level 1.
    expect(n.passives.owned.pocket_change.level).toBe(getPassiveMaxLevel('pocket_change'));
    expect(n.passives.owned.midas_spark.level).toBe(1);
  });
});

describe('statistical batch opening', () => {
  it('binomial draws have the right mean and never leave [0, n]', () => {
    const rng = seededRng(5);
    let sum = 0n;
    for (let i = 0; i < 2000; i++) {
      const k = sampleBinomial(20n, 0.3, rng);
      expect(k >= 0n && k <= 20n).toBe(true);
      sum += k;
    }
    expect(Number(sum) / 2000).toBeCloseTo(6, 0);
    expect(sampleBinomial(HUGE, 0, rng)).toBe(0n);
    expect(sampleBinomial(HUGE, 1, rng)).toBe(HUGE);
  });

  it('a multinomial split always sums to n exactly and lands near the expected counts', () => {
    const chances = [0.9, 0.09, 0.0099, 0.0001];
    const rng = seededRng(9);
    for (const n of [1n, 10n, 12_345n, 10n ** 12n, HUGE]) {
      const counts = sampleMultinomial(n, chances, rng);
      expect(counts.reduce((a, c) => a + c, 0n)).toBe(n);
      for (const c of counts) expect(c >= 0n).toBe(true);
    }
    const counts = sampleMultinomial(HUGE, chances, rng);
    const N = approxNumber(HUGE);
    chances.forEach((p, i) => {
      const mean = N * p;
      const sd = Math.sqrt(N * p * (1 - p));
      expect(Math.abs(approxNumber(counts[i]) - mean)).toBeLessThan(8 * sd + 1);
    });
  });

  it('extremely rare outcomes still happen at their real rate', () => {
    // Mean 1 copy: about 63% of draws give at least one, never all or none.
    const rng = seededRng(77);
    let hits = 0;
    let total = 0n;
    for (let i = 0; i < 2000; i++) {
      const k = sampleBinomial(10n ** 19n, 1e-19, rng);
      if (k > 0n) hits += 1;
      total += k;
    }
    expect(hits / 2000).toBeGreaterThan(0.55);
    expect(hits / 2000).toBeLessThan(0.71);
    expect(Number(total) / 2000).toBeCloseTo(1, 0);
  });

  it('opens 27 quintillion Runes in one click, fast, with exact totals', () => {
    let s = withCash(1e300, withUpgrades({ auto_open: 1, rune_bulk: UPGRADE_BY_ID.rune_bulk.maxLevel }));
    // A huge bulk from a maxed collection and tree (Basic Runes left out so they can still level here).
    s = withMaxedRunes(s, 'basic');
    const bulk = getBulkAmount(s);
    expect(bulk).toBeGreaterThan(HUGE);
    const start = performance.now();
    const r = openRunes(s, 'basic', T0, seededRng(3));
    const took = performance.now() - start;
    if (!r.ok) throw new Error(r.reason);
    const { summary } = r;
    expect(took).toBeLessThan(250);
    expect(summary.opened).toBe(bulk);
    expect(r.state.runes.totalOpened).toBe(bulk);
    // Drops are the Runes opened plus their free Rune Clone copies (the maxed Runes carry Clone lines).
    expect(summary.cloned).toBeGreaterThan(0n);
    expect(summary.drops.reduce((a, d) => a + d.count, 0n)).toBe(bulk + summary.cloned);
    expect(r.state.runes.owned.ember.found).toBe(summary.drops.find((d) => d.runeId === 'ember')!.count);
    // Every Rune of the category that can drop does, and all reach max level in one pass.
    expect(summary.drops.length).toBe(getRuneChances(s, 'basic').length);
    for (const d of summary.drops) expect(d.reachedMax).toBe(true);
    // Cash: amount x price (a float currency, never more than was held).
    expect(r.state.currencies.cash).toBe(1e300 - approxNumber(bulk) * CATEGORY_BY_ID.basic.cost);
    // Every Bulk Milestone up to the bulk reached, its Gems paid.
    expect(r.state.runes.bestBulk).toBe(bulk);
    const gems = BULK_MILESTONES.filter((ms) => ms.at <= bulk).reduce((a, ms) => a + ms.gems, 0);
    expect(summary.milestones).toHaveLength(BULK_MILESTONES.filter((ms) => ms.at <= bulk).length);
    expect(r.state.currencies.gems).toBeGreaterThanOrEqual(gems);
  });

  it('is limited by Cash, not by an artificial cap', () => {
    const s = withCash(CATEGORY_BY_ID.basic.cost * 1234.5, withMaxedRunes(base(), 'basic'));
    const r = openRunes(s, 'basic', T0, seededRng(1));
    if (!r.ok) throw new Error(r.reason);
    expect(r.summary.opened).toBe(1234n);
  });

  it('popups are only presentation: the opening never reads them', () => {
    const on = withCash(1e9);
    const off = { ...on, settings: { ...on.settings, runePopups: false, bulkResults: 'individual' as const } };
    const a = openRunes(withUpgrades({ rune_bulk: 30 }, on), 'basic', T0, seededRng(4));
    const b = openRunes(withUpgrades({ rune_bulk: 30 }, off), 'basic', T0, seededRng(4));
    if (!a.ok || !b.ok) throw new Error();
    expect(b.state.runes).toEqual(a.state.runes);
    expect(b.state.currencies).toEqual(a.state.currencies);
    expect(b.summary).toEqual(a.summary);
  });
});

describe('long upgrade branches', () => {
  it('Tree Rune Bulk is additive early, multiplicative later, exact, and modest', () => {
    expect(getBulkAmount(base())).toBe(1n);
    expect(getBulkAmount(withUpgrades({ rune_bulk: 5 }))).toBe(3n); // x3.5: +0.5 per level
    expect(getBulkAmount(withUpgrades({ rune_bulk: 20 }))).toBe(11n);
    expect(getBulkAmount(withUpgrades({ rune_bulk: 121 }))).toBe(mulFloor(11n, 1.005 ** 101 * 1.5));
    // Even maxed, the tree is a modest boost next to the Runes.
    const treeMax = getBulkAmount(withUpgrades({ rune_bulk: UPGRADE_BY_ID.rune_bulk.maxLevel }));
    expect(treeMax).toBeLessThan(10n ** 6n);
  });

  it('Runes are the main source of Rune Bulk: "+N" lines add, "xN" lines multiply across Runes', () => {
    const own = (levels: Record<string, number>) => ({
      ...base(),
      runes: { ...base().runes, owned: Object.fromEntries(Object.entries(levels).map(([id, level]) => [id, { level, xp: 0, found: 1n }])) },
    });
    const bulkLine = (id: string) => RUNE_BY_ID[id].stats.find((l) => l.stat === 'runeBulk')!;
    const bulkAt = (id: string, level: number) => statValueAt(bulkLine(id), level);
    // Ember (the first Rune) starts at +1 Rune Bulk and reaches +5.
    expect(bulkLine('ember').add).toBe(true);
    expect(bulkAt('ember', 1)).toBeCloseTo(1);
    expect(bulkAt('ember', runeMaxLevel(RUNE_BY_ID.ember))).toBeCloseTo(5, 1);
    expect(getBulkAmount(own({ ember: 1 }))).toBe(2n);
    // Flat lines add up, then every multiplying line multiplies the result.
    const flat = bulkAt('ember', 10) + bulkAt('ward', 19);
    const mult = bulkAt('spectra', 21) * bulkAt('glimmer', 20);
    expect(computeMultipliers(own({ ember: 10, ward: 19, spectra: 21, glimmer: 20 })).runeBulk.bySource.runes).toBeCloseTo((1 + flat) * mult, 6);
    // Rarer Runes give much more Bulk.
    expect(bulkAt('glimmer', 20)).toBeGreaterThan(bulkAt('tide', 20));
    expect(bulkAt('void_crown', 1)).toBeGreaterThan(bulkAt('paradox', 50));
    // A maxed collection opens far more than a maxed tree: the Runes dominate.
    const runes = computeMultipliers(withMaxedRunes(base())).runeBulk.bySource.runes;
    const tree = computeMultipliers(withUpgrades({ rune_bulk: 1000 })).runeBulk.bySource.upgrades;
    expect(runes).toBeGreaterThan(1e18);
    expect(runes).toBeGreaterThan(tree ** 3);
    expect(getBulkAmount(withMaxedRunes(base()))).toBeGreaterThan(HUGE);
  });

  it('costs climb steeply so the branches take a long time to max', () => {
    for (const id of ['rune_bulk', 'rune_luck', 'rune_speed', 'passive_luck', 'passive_speed']) {
      const node = UPGRADE_BY_ID[id];
      expect(node.maxLevel).toBeGreaterThanOrEqual(200);
      let total = 0;
      for (let l = 0; l < node.maxLevel; l++) total += getUpgradeCost(node, l);
      expect(total).toBeGreaterThan(1e13); // Gems: a long-term sink, far beyond the first hours of play
      for (let l = 1; l < node.maxLevel; l += 37) expect(getUpgradeCost(node, l)).toBeGreaterThan(getUpgradeCost(node, l - 1));
    }
  });

  it('Rune Speed stops at the minimum opening time', () => {
    const fast = withUpgrades({ rune_speed: UPGRADE_BY_ID.rune_speed.maxLevel });
    // The tree is a modest boost; Runes give most Rune Speed.
    expect(getOpenCooldownMs(fast)).toBeLessThan(getOpenCooldownMs(base()) / 2);
    expect(RUNE_CONFIG.minOpenCooldownMs).toBe(1); // 0.001 s
    // However many speed sources stack (Runes, Pets, Perks...), the opening time never drops below the floor.
    const m = computeMultipliers(fast);
    expect(getOpenCooldownMs(fast, { ...m, runeSpeed: { ...m.runeSpeed, total: 1e12 } })).toBe(RUNE_CONFIG.minOpenCooldownMs);
    expect(getOpenCooldownMs(withUpgrades({ rune_speed: 5 }))).toBeLessThan(getOpenCooldownMs(base()));
  });

  it('Rune Luck keeps a valid distribution and never guarantees a drop', () => {
    const lucky = withUpgrades({ rune_luck: UPGRADE_BY_ID.rune_luck.maxLevel });
    expect(computeMultipliers(lucky).runeLuck.total).toBeGreaterThan(10);
    for (const cat of RUNE_CATEGORIES) {
      const chances = getRuneChances({ ...lucky, unlocks: ['secretRunes'] }, cat.id);
      expect(chances.reduce((a, c) => a + c.chance, 0)).toBeCloseTo(1, 9);
      for (const c of chances) {
        expect(c.chance).toBeGreaterThan(0);
        expect(c.chance).toBeLessThan(1);
      }
      expect(chances[0].chance).toBeGreaterThanOrEqual(RUNE_CONFIG.minBaseChance - 1e-12);
    }
  });

  it('Passive Luck and Passive Speed never touch Runes, and Rune Luck/Speed never touch Passives', () => {
    const passive = withUpgrades({ passive_luck: 400, passive_speed: 200 });
    const rune = withUpgrades({ rune_luck: 500, rune_speed: 250 });
    const m0 = computeMultipliers(base());
    const mp = computeMultipliers(passive);
    const mr = computeMultipliers(rune);
    expect(mp.runeLuck.total).toBe(m0.runeLuck.total);
    expect(mp.runeSpeed.total).toBe(m0.runeSpeed.total);
    expect(getRuneChances(passive, 'basic')).toEqual(getRuneChances(base(), 'basic'));
    expect(mr.passiveLuck.total).toBe(m0.passiveLuck.total);
    expect(mr.passiveSpeed.total).toBe(m0.passiveSpeed.total);
    expect(getPassiveLuck(rune)).toBe(getPassiveLuck(base()));
    // ...while they do their own job.
    expect(getPassiveLuck(passive)).toBeGreaterThan(getPassiveLuck(base()));
    expect(getAutoRollMs(passive)).toBeLessThan(getAutoRollMs(base()));
    expect(getAutoRollMs(passive)).toBeGreaterThanOrEqual(PASSIVE_CONFIG.minAutoRollMs);
  });

  it('Passive Luck shifts the rates toward rarer Passives and keeps them valid', () => {
    const normal = getPassiveRates(1);
    const lucky = getPassiveRates(50);
    expect(normal.reduce((a, r) => a + r.chance, 0)).toBeCloseTo(1, 9);
    expect(lucky.reduce((a, r) => a + r.chance, 0)).toBeCloseTo(1, 9);
    const rarest = normal.reduce((a, r) => (r.chance < a.chance ? r : a));
    const common = normal.reduce((a, r) => (r.chance > a.chance ? r : a));
    expect(lucky.find((r) => r.passive.id === rarest.passive.id)!.chance).toBeGreaterThan(rarest.chance);
    expect(lucky.find((r) => r.passive.id === common.passive.id)!.chance).toBeLessThan(common.chance);
    for (const r of lucky) expect(r.chance).toBeLessThan(1);
  });
});

describe('Passive Shard upgrades', () => {
  it('rarer Passives have more levels and steeper costs', () => {
    const order = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'secret'] as const;
    for (let i = 1; i < order.length; i++) {
      expect(PASSIVE_CONFIG.maxLevels[order[i]]).toBeGreaterThan(PASSIVE_CONFIG.maxLevels[order[i - 1]]);
      expect(passiveUpgradeCost(order[i], 10)).toBeGreaterThan(passiveUpgradeCost(order[i - 1], 10));
    }
    expect(PASSIVES.every((p) => getPassiveMaxLevel(p.id) === PASSIVE_CONFIG.maxLevels[p.rarity])).toBe(true);
  });

  it('spends exactly the shown Shards, stops at max and feeds the multipliers', () => {
    let s = grantPassive(base(), 'pocket_change');
    const before = computeMultipliers(s).cash.bySource.passives;
    const st = getPassiveUpgradeStatus(s, 'pocket_change');
    expect(st).toMatchObject({ level: 1, maxed: false, affordable: false });
    expect(upgradePassive(s, 'pocket_change')).toEqual({ ok: false, reason: 'funds' });
    s = { ...s, currencies: { ...s.currencies, passiveShards: st.remaining } };
    const r = upgradePassive(s, 'pocket_change');
    if (!r.ok) throw new Error(r.reason);
    expect(r.level).toBe(2);
    expect(r.state.currencies.passiveShards).toBe(0);
    expect(computeMultipliers(r.state).cash.bySource.passives).toBeGreaterThan(before);
    // Buy Max with plenty of Shards ends exactly at the max level and keeps the change.
    const rich = { ...r.state, currencies: { ...r.state.currencies, passiveShards: 1e12 } };
    const max = upgradePassiveMax(rich, 'pocket_change');
    expect(max.state.passives.owned.pocket_change.level).toBe(getPassiveMaxLevel('pocket_change'));
    let spent = 0;
    for (let l = 2; l < getPassiveMaxLevel('pocket_change'); l++) spent += passiveUpgradeCost('common', l);
    expect(1e12 - max.state.currencies.passiveShards).toBeCloseTo(spent, 6);
    expect(upgradePassive(max.state, 'pocket_change')).toEqual({ ok: false, reason: 'maxed' });
    expect(upgradePassive(rich, 'midas_spark')).toEqual({ ok: false, reason: 'unknown' }); // not owned yet
  });
});

describe('reset layers: a requirement, and more the further you go over it', () => {
  it('Rebirth needs $1M; going over it gives more Rebirths (and Gems), fractions included', () => {
    expect(getRebirthRequirement(base())).toBe(1e6);
    expect(rebirth(withCash(1e6 - 1))).toBeNull();
    // gain = Rebirth Gain x (Cash / requirement) ^ gainExponent
    const deep = withCash(1e6 * 1e10);
    expect(getRebirthGain(deep)).toBeCloseTo(10 ** (10 * REBIRTH_CONFIG.gainExponent));
    const r = rebirth(deep)!;
    expect(r.gained).toBeCloseTo(getRebirthGain(deep));
    expect(r.state.progression.rebirths).toBeCloseTo(r.gained);
    expect(r.state.currencies.gems).toBeCloseTo(getRebirthGemReward(r.gained));
    expect(r.state.currencies.cash).toBeLessThan(1e6); // Cash resets
    // Rebirths raise Rune Bulk (and Cash) through the central multipliers.
    expect(computeMultipliers(r.state).runeBulk.bySource.rebirths).toBeCloseTo(1 + REBIRTH_CONFIG.bulkPerDecade * Math.log10(1 + r.gained));
  });

  it('Auto Rebirth never resets: Rebirths and Gems flow in while Cash keeps growing', () => {
    const s = { ...withCash(1e16), perks: { auto_rebirth: 1 } };
    const off = advanceTime(s, 10_000, 'online').state;
    expect(off.progression.rebirths).toBe(0); // owned but switched off
    const on: GameState = { ...s, progression: { ...s.progression, autoRebirth: true } };
    const rate = getAutoRebirthRate(on);
    expect(rate).toBeCloseTo(getRebirthGain(on) * REBIRTH_CONFIG.autoPerSecond);
    const after = advanceTime(on, 10_000, 'online').state;
    expect(after.progression.rebirths).toBeCloseTo(rate * 10);
    expect(after.currencies.cash).toBeGreaterThanOrEqual(1e16); // no reset
    expect(after.currencies.gems).toBeGreaterThan(0);
    // Below the requirement nothing flows, and the Perk is required.
    expect(flowAutoRebirths({ ...on, currencies: { ...on.currencies, cash: 10 } }, 10_000).progression.rebirths).toBe(0);
    expect(flowAutoRebirths({ ...on, perks: {} }, 10_000).progression.rebirths).toBe(0);
  });

  it('Prestige needs its Rebirths (Cash cannot skip them); more Rebirths give more Prestiges', () => {
    const s = base();
    s.progression = { ...s.progression, rebirths: PRESTIGE_CONFIG.minRebirths, prestigeCash: 1e45, prestigeTimeMs: 30 * 60_000 };
    expect(getPrestigeRequirement(s)).toBe(PRESTIGE_CONFIG.minRebirths);
    const short = { ...withCash(1e300, s), progression: { ...s.progression, rebirths: PRESTIGE_CONFIG.minRebirths - 1 } };
    expect(prestige(short)).toBeNull();
    const deep = { ...s, progression: { ...s.progression, rebirths: PRESTIGE_CONFIG.minRebirths * 3 ** (1 / PRESTIGE_CONFIG.gainExponent) } };
    expect(getPrestigeGain(deep)).toBeCloseTo(3);
    const points = getPrestigePointGain(deep);
    const r = prestige(deep)!;
    expect(r.state.progression.prestiges).toBeCloseTo(3);
    expect(r.state.progression.prestigePoints).toBe(points);
    expect(r.state.progression.rebirths).toBe(0);
    expect(computeMultipliers(r.state).runeBulk.bySource.prestiges).toBeCloseTo(4 ** PRESTIGE_CONFIG.bulkExponent);
    // The requirement stays put: the next Prestige needs the same Rebirths (they just got harder to earn).
    expect(getPrestigeRequirement(r.state)).toBe(PRESTIGE_CONFIG.minRebirths);
  });

  it('Ultra Prestige needs its Prestiges; more Prestiges give more Ultra Prestiges', () => {
    const s = base();
    s.progression = { ...s.progression, prestiges: ULTRA_CONFIG.minPrestiges - 0.01, bestPrestiges: 6 };
    expect(ultraPrestige(withCash(1e300, s))).toBeNull();
    const ready = { ...s, progression: { ...s.progression, prestiges: ULTRA_CONFIG.minPrestiges * 16 } };
    expect(getUltraGain(ready)).toBeCloseTo(16 ** ULTRA_CONFIG.gainExponent);
    const r = ultraPrestige(ready)!;
    expect(r.state.progression.ultraPrestiges).toBeCloseTo(getUltraGain(ready));
    expect(r.state.progression.prestiges).toBe(0);
    expect(r.gems).toBeCloseTo(ULTRA_CONFIG.gemsReward * r.gained);
    expect(getUltraRequirement(r.state)).toBeCloseTo(ULTRA_CONFIG.minPrestiges * (1 + r.state.progression.ultraPrestiges) ** ULTRA_CONFIG.requirementExponent);
    expect(r.state.progression.ultraPoints).toBeCloseTo(ULTRA_CONFIG.pointsReward * r.gained);
  });
});

describe('Ultra Upgrades and Auto Prestige', () => {
  const ultra = () => {
    const s = base();
    s.progression = { ...s.progression, ultraPrestiges: 1, ultraPoints: 3, rebirths: PRESTIGE_CONFIG.minRebirths * 2 ** (1 / PRESTIGE_CONFIG.gainExponent) * 16, prestiges: 2 };
    return s;
  };

  it('are bought with Ultra Points, need Ultra Prestiges, and survive an Ultra Prestige', () => {
    const s = ultra();
    expect(buyUltraUpgrade({ ...s, progression: { ...s.progression, ultraPrestiges: 0 } }, 'auto_prestige')).toMatchObject({ ok: false, reason: 'locked' });
    expect(buyUltraUpgrade({ ...s, progression: { ...s.progression, ultraPoints: 0 } }, 'auto_prestige')).toMatchObject({ ok: false, reason: 'funds' });
    const r = buyUltraUpgrade(s, 'auto_prestige');
    if (!r.ok) throw new Error(r.reason);
    expect(r.state.progression.ultraPoints).toBe(2);
    expect(buyUltraUpgrade(r.state, 'auto_prestige')).toMatchObject({ ok: false, reason: 'maxed' });
    // Stat upgrades go through the multiplier table; Prestige Power multiplies Prestiges gained.
    const power = buyUltraUpgrade(r.state, 'prestige_power');
    if (!power.ok) throw new Error(power.reason);
    expect(getPrestigeGain(power.state)).toBeCloseTo(getPrestigeGain(r.state) * 1.5);
    const later = { ...power.state, progression: { ...power.state.progression, prestiges: getUltraRequirement(power.state) } };
    const u = ultraPrestige(later)!;
    expect(u.state.ultraUpgrades).toEqual({ auto_prestige: 1, prestige_power: 1 });
  });

  it('Auto Prestige makes Prestiges flow without resetting Cash or Rebirths', () => {
    let s = ultra();
    s.currencies.cash = 1e40;
    expect(setAutoPrestige(s, true).progression.autoPrestige).toBe(false); // needs the upgrade
    const r = buyUltraUpgrade(s, 'auto_prestige');
    if (!r.ok) throw new Error(r.reason);
    s = setAutoPrestige(r.state, true);
    expect(isAutoPrestiging(s)).toBe(true);
    const gain = getPrestigeGain(s);
    const after = flowAutoPrestiges(s, 10_000);
    expect(after.progression.prestiges).toBeCloseTo(2 + gain * PRESTIGE_CONFIG.autoPerSecond * 10);
    expect(after.progression.rebirths).toBe(s.progression.rebirths);
    expect(after.currencies.cash).toBe(1e40);
    // Below the Rebirth requirement nothing flows.
    expect(flowAutoPrestiges({ ...s, progression: { ...s.progression, rebirths: 10 } }, 10_000).progression.prestiges).toBe(2);
    // Toggled off: nothing flows.
    expect(flowAutoPrestiges(setAutoPrestige(s, false), 10_000).progression.prestiges).toBe(2);
  });
});

describe('Ultra altars', () => {
  it('Abyss opens at 1 Ultra Prestige and Aether at 3; neither can be opened before', () => {
    const at = (ultras: number) => ({ ...withCash(1e300), progression: { ...base().progression, ultraPrestiges: ultras } });
    expect(isCategoryUnlocked(at(0.99), 'abyss')).toBe(false);
    expect(isCategoryUnlocked(at(1), 'abyss')).toBe(true);
    expect(isCategoryUnlocked(at(2), 'aether')).toBe(false);
    expect(isCategoryUnlocked(at(3), 'aether')).toBe(true);
    expect(openRunes(at(0), 'abyss', 0, () => 0).ok).toBe(false);
    const r = openRunes(at(1), 'abyss', 0, () => 0);
    expect(r.ok && r.state.runes.owned.silt?.found).toBeGreaterThan(0n);
  });
});

describe('Rune Clone', () => {
  it('adds free copies, exactly, for any count', () => {
    expect(applyClone(10n, 0, () => 0)).toBe(10n);
    expect(applyClone(10n, 1, () => 0.99)).toBe(20n);
    expect(applyClone(10n, 0.5, () => 0.99)).toBe(15n);
    expect(applyClone(1n, 0.25, () => 0.1)).toBe(2n);
    expect(applyClone(1n, 0.25, () => 0.5)).toBe(1n);
    expect(applyClone(HUGE, 2.5, () => 0)).toBe(mulFloor(HUGE, 3.5));
  });

  it('is a fixed +1 on the rarest Rune of each altar, and multiplies every Rune opened', () => {
    const holders = RUNE_CATEGORIES.flatMap((c) => c.runes).filter((r) => r.stats.some((l) => l.stat === 'runeClone'));
    expect(holders.map((r) => r.id).sort()).toEqual(
      RUNE_CATEGORIES.map((c) => c.runes.filter((r) => !r.expansions).reduce((a, b) => (b.oneIn > a.oneIn ? b : a)).id).sort(),
    );
    for (const r of holders) {
      const line = r.stats.find((l) => l.stat === 'runeClone')!;
      expect(line.add).toBe(true);
      expect(statValueAt(line, 1)).toBe(1);
      expect(statValueAt(line, runeMaxLevel(r))).toBe(1);
    }
    expect(getRuneClone(computeMultipliers(base()))).toBe(0);
    // Glimmer (the Basic altar's Mythic) gives +1: every Rune opened comes twice.
    let s = withCash(1e12);
    s.runes.owned = { glimmer: { level: 1, xp: 0, found: 1n } };
    const clone = getRuneClone(computeMultipliers(s));
    expect(clone).toBe(1);
    s = { ...s, upgrades: { ...s.upgrades, rune_bulk: 20 } };
    const r = openRunes(s, 'basic', T0, seededRng(5));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const got = r.summary.drops.reduce((sum, d) => sum + d.count, 0n);
    expect(got).toBe(r.summary.opened + r.summary.cloned);
    expect(r.summary.cloned).toBe(r.summary.opened);
  });
});

describe('Rune Expansion branch', () => {
  it('adds Runes only to existing categories and keeps locked ones visible', () => {
    expect(RUNE_CATEGORIES).toHaveLength(9);
    expect(RUNE_CATEGORIES.flatMap((c) => c.runes)).toHaveLength(141);
    const entries = getCategoryRunes(base(), 'basic');
    const moss = entries.find((e) => e.rune.id === 'moss')!;
    expect(moss.chance).toBe(0);
    expect(moss.missing).toEqual(['exp_basic_2']);
    expect(getRuneChances(base(), 'basic').some((c) => c.rune.id === 'moss')).toBe(false);
  });

  it('buying an expansion puts its Runes in the pool', () => {
    let s = withUpgrades({ auto_open: 1 });
    s = { ...s, currencies: { ...s.currencies, gems: 1e6 } };
    const r = buyUpgrade(s, 'exp_basic_2');
    if (!r.ok) throw new Error(r.reason);
    const chances = getRuneChances(r.state, 'basic');
    expect(chances.find((c) => c.rune.id === 'moss')!.chance).toBeGreaterThan(0);
    expect(chances.reduce((a, c) => a + c.chance, 0)).toBeCloseTo(1, 9);
    expect(getAchievementMetrics(r.state).expansions).toBe(1);
  });

  it('chains prerequisites, category unlocks and Bulk milestones', () => {
    const s = { ...base(), currencies: { ...base().currencies, gems: 1e15 } };
    expect(getNodeStatus(s, UPGRADE_BY_ID.exp_basic_2).state).toBe('locked'); // needs Auto Open
    // Cosmic II: everything before it is owned, but the Cosmic altar is still sealed.
    const st = getNodeStatus(withUpgrades({ auto_open: 1, exp_basic_2: 1, exp_advanced_2: 1 }, s), UPGRADE_BY_ID.exp_cosmic_2);
    expect(st.categoryLocked).toBe(true);
    expect(st.state).toBe('locked');
    // Ultimate I needs a Rune Bulk of 1Qa ever reached.
    const pre = Object.fromEntries(RUNE_EXPANSIONS.map((e) => [e.id, 1]));
    delete pre.exp_ultimate_1;
    delete pre.exp_ultimate_2;
    const all = { ...withUpgrades({ ...pre, auto_open: 1 }, s), unlocks: ['secretRunes'] };
    all.progression = { ...all.progression, bestPrestiges: 9, prestiges: 9, bestRebirths: 50, rebirths: 50 };
    all.stats = { ...all.stats, totalCashEarned: 1e300 };
    expect(getNodeStatus(all, UPGRADE_BY_ID.exp_ultimate_1).bulkNeeded).toBe(true);
    const bulky = { ...all, runes: { ...all.runes, bestBulk: EXPANSION_BY_ID.exp_ultimate_1.minBulk! } };
    expect(getNodeStatus(bulky, UPGRADE_BY_ID.exp_ultimate_1).state).toBe('available');
    // The Void Crown needs two expansions.
    const half = withUpgrades({ exp_ultimate_2: 1 }, base());
    expect(getCategoryRunes(half, 'secret').find((e) => e.rune.id === 'void_crown')!.missing).toEqual(['exp_secret_3']);
    expect(RUNE_BY_ID.void_crown.oneIn).toBeGreaterThanOrEqual(1e21);
  });
});

describe('Bulk Milestones', () => {
  it('pay their Gems once and add multipliers', () => {
    const r = recordBulk(base(), 1_000n);
    expect(r.reached.map((ms) => ms.at)).toEqual([10n, 100n, 1_000n]);
    expect(r.state.currencies.gems).toBe(250 + 1_000 + 5_000);
    expect(recordBulk(r.state, 1_000n).reached).toHaveLength(0);
    expect(recordBulk(r.state, 999n).state.runes.bestBulk).toBe(1_000n);
    expect(computeMultipliers(r.state).runeBulk.bySource.milestones).toBeCloseTo(1.1 * 1.15 * 1.2);
    expect(nextBulkMilestone(r.state)!.at).toBe(10n ** 6n);
    expect(getBulkAura(r.state)).toBe(1);
    expect(getAchievementMetrics(r.state).bestBulk).toBe(1000);
  });
});
