import { describe, expect, it } from 'vitest';
import { json } from './testJson';
import { ARTIFACT_BY_ID } from '../../config/artifacts';
import { DIFFICULTIES, DIFFICULTY_BY_ID, EXPEDITION_CONFIG } from '../../config/expeditions';
import { PASSIVE_BY_ID, PASSIVE_CONFIG, PASSIVES } from '../../config/passives';
import { RARITY_INFO } from '../../data/rarities';
import { TROOP_CONFIG, TROOPS } from '../../config/troops';
import { seededRng } from '../../utils/rng';
import { getCashPerSecond } from '../currency';
import {
  advanceExpeditions,
  canSendTroop,
  claimAllExpeditions,
  claimExpedition,
  getLootMultiplier,
  getOverpowerBonus,
  getRewardInterval,
  getRewardOdds,
  getRunCapMs,
  sendTroop,
} from '../expeditions';
import { computeMultipliers } from '../multipliers';
import {
  autoRollPassives,
  equipBestPassives,
  equipPassive,
  getPassiveMaxLevel,
  getPassiveRates,
  getPassiveSlots,
  grantPassive,
  passiveLineValue,
  passiveStats,
  passiveToReplace,
  rollPassives,
  sanitizePassives,
  setAutoRoll,
  unequipPassive,
} from '../passives';
import { rebirth } from '../rebirth';
import { normalizeState } from '../save';
import { advanceTime } from '../simulation';
import { createInitialState, type GameState } from '../state';
import { getTroopCost, getTroopPower, getTroopSlots, troopPowerAt, upgradeTroop } from '../troops';

const T0 = 1_000_000;
const MIN = 60_000;

function withTroops(levels: Record<string, number>, patch: Partial<GameState> = {}): GameState {
  const s = createInitialState(T0);
  return { ...s, ...patch, expeditions: { ...s.expeditions, troops: levels } };
}

function send(s: GameState, d: Parameters<typeof sendTroop>[1], troop: string, now = T0): GameState {
  const r = sendTroop(s, d, troop, now);
  if (!r.ok) throw new Error(`send failed: ${r.reason}`);
  return r.state;
}

describe('phase 5 config', () => {
  it('has six difficulties with growing requirements and valid rewards', () => {
    expect(DIFFICULTIES.map((d) => d.id)).toEqual(['easy', 'medium', 'hard', 'veryHard', 'extreme', 'secret']);
    for (let i = 1; i < DIFFICULTIES.length; i++) {
      expect(DIFFICULTIES[i].power).toBeGreaterThan(DIFFICULTIES[i - 1].power);
      expect(DIFFICULTIES[i].intervalMs).toBe(60_000); // every difficulty rewards once a minute
      expect(DIFFICULTIES[i].rebirths).toBeGreaterThanOrEqual(DIFFICULTIES[i - 1].rebirths);
    }
    for (const d of DIFFICULTIES) {
      for (const e of d.rewards) {
        if (e.kind === 'exclusive') expect(ARTIFACT_BY_ID[e.artifactId]?.source).toBe('expedition');
        if (e.kind === 'passive') expect(PASSIVE_BY_ID[e.passiveId]?.exclusive).toBe(true);
      }
    }
    // Every Expedition-exclusive Artifact can actually drop somewhere.
    const dropped = new Set(DIFFICULTIES.flatMap((d) => d.rewards.flatMap((e) => (e.kind === 'exclusive' ? [e.artifactId] : []))));
    for (const a of Object.values(ARTIFACT_BY_ID)) if (a.source === 'expedition') expect(dropped.has(a.id)).toBe(true);
  });

  it('has a troop that can reach every difficulty', () => {
    const best = Math.max(...TROOPS.map((t) => troopPowerAt(t.id, TROOP_CONFIG.maxLevel)));
    expect(best).toBeGreaterThanOrEqual(DIFFICULTY_BY_ID.secret.power);
    expect(TROOPS[0].power).toBeGreaterThanOrEqual(DIFFICULTY_BY_ID.easy.power);
  });

  it('has Passives of every rarity: rarer ones are rarer to roll and carry more stats', () => {
    expect(new Set(PASSIVES.map((p) => p.rarity)).size).toBe(7);
    const rates = getPassiveRates();
    expect(rates.reduce((a, r) => a + r.chance, 0)).toBeCloseTo(1);
    for (const r of rates) expect(r.passive.exclusive).toBeFalsy();
    // Ordered from most to least likely, and never fewer stat lines than a more common one.
    for (let i = 1; i < rates.length; i++) {
      expect(rates[i].chance).toBeLessThanOrEqual(rates[i - 1].chance);
      expect(rates[i].passive.stats.length).toBeGreaterThanOrEqual(rates[i - 1].passive.stats.length);
      expect(RARITY_INFO[rates[i].passive.rarity].tier).toBeGreaterThanOrEqual(RARITY_INFO[rates[i - 1].passive.rarity].tier);
    }
    expect(rates[0].passive.stats.length).toBe(1);
    expect(rates[rates.length - 1].passive.stats.length).toBe(6);
    for (const p of PASSIVES) {
      expect(new Set(p.stats.map((l) => l.stat)).size).toBe(p.stats.length);
      for (const l of p.stats) expect(l.max).toBeGreaterThan(l.min);
    }
  });
});

describe('troops', () => {
  it('recruits with Cash, trains, and caps at max level', () => {
    let s = createInitialState(T0);
    s = { ...s, currencies: { ...s.currencies, cash: 1e12 } };
    const r = upgradeTroop(s, 'militia');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.currencies.cash).toBe(1e12 - 1e4);
    expect(getTroopPower(r.state, 'militia')).toBe(10);
    const trained = upgradeTroop(r.state, 'militia');
    expect(trained.ok && trained.level).toBe(2);
    expect(trained.ok && getTroopPower(trained.state, 'militia')).toBeCloseTo(12);
    expect(getTroopCost('militia', 1)).toBe(1e4 * TROOP_CONFIG.trainCostGrowth);

    const maxed = withTroops({ militia: TROOP_CONFIG.maxLevel }, { currencies: { cash: 1e30, gems: 0, passiveShards: 0 } });
    expect(upgradeTroop(maxed, 'militia')).toEqual({ ok: false, reason: 'maxed' });
    expect(upgradeTroop(createInitialState(T0), 'scout')).toEqual({ ok: false, reason: 'funds' });
  });

  it('gets more Expedition slots from Barracks', () => {
    const s = createInitialState(T0);
    expect(getTroopSlots(s)).toBe(TROOP_CONFIG.baseSlots);
    expect(getTroopSlots({ ...s, upgrades: { troop_slots: 2 } })).toBe(TROOP_CONFIG.baseSlots + 2);
  });
});

describe('sending troops', () => {
  it('checks unlocks, power, troops in use and slots', () => {
    const s = withTroops({ militia: 1, scout: 1, shieldbearer: 1, ranger: 1 });
    expect(canSendTroop(s, 'easy', 'militia')).toBeNull();
    expect(canSendTroop(s, 'medium', 'militia')).toBe('power');
    expect(canSendTroop(s, 'hard', 'ranger')).toBe('locked');
    expect(canSendTroop(s, 'easy', 'knight')).toBe('troop');

    let sent = send(s, 'easy', 'militia');
    expect(canSendTroop(sent, 'easy', 'scout')).toBe('occupied');
    expect(canSendTroop(sent, 'medium', 'militia')).toBe('inUse');
    sent = send(sent, 'medium', 'shieldbearer');
    // Two slots to start: a third Expedition waits for Barracks.
    const hard = { ...sent, progression: { ...sent.progression, rebirths: 1 } };
    expect(canSendTroop(hard, 'hard', 'ranger')).toBe('slots');
    expect(canSendTroop({ ...hard, upgrades: { troop_slots: 1 } }, 'hard', 'ranger')).toBeNull();
  });

  it('rolls one reward per interval, using timestamps only', () => {
    let s = send(withTroops({ militia: 1 }), 'easy', 'militia');
    const interval = getRewardInterval(s, 'easy', 'militia');
    expect(interval).toBe(DIFFICULTY_BY_ID.easy.intervalMs);

    // Nothing is due yet.
    expect(advanceExpeditions(s, T0 + interval - 1, seededRng(1)).state).toBe(s);
    // Ten intervals later, ten rewards, whether in one step or many.
    const once = advanceExpeditions(s, T0 + 10 * interval, seededRng(1));
    expect(once.rolls).toBe(10);
    let stepped = s;
    for (let t = T0; t <= T0 + 10 * interval; t += 7_000) stepped = advanceExpeditions(stepped, t, seededRng(t)).state;
    stepped = advanceExpeditions(stepped, T0 + 10 * interval, seededRng(2)).state;
    expect(stepped.expeditions.runs.easy.rolls).toBe(10);
    s = once.state;
    const loot = s.expeditions.runs.easy.loot;
    expect(loot.cashMinutes + loot.gems + loot.shards).toBeGreaterThan(0);
  });

  it('stops piling up loot at the max offline time until claimed', () => {
    const s = send(withTroops({ militia: 1 }), 'easy', 'militia');
    const cap = getRunCapMs(s);
    const full = advanceExpeditions(s, T0 + 10 * cap, seededRng(3)).state;
    const expected = Math.floor(cap / DIFFICULTY_BY_ID.easy.intervalMs);
    expect(full.expeditions.runs.easy.rolls).toBe(expected);
    // Claiming restarts the timer from the claim time.
    const now = T0 + 10 * cap;
    const claimed = claimExpedition(full, 'easy', now, false)!;
    expect(claimed.summary.rolls).toBe(expected);
    const run = claimed.state.expeditions.runs.easy;
    expect(run.rolls).toBe(0);
    expect(run.claimedAt).toBe(now);
    expect(run.nextRewardAt).toBe(now + DIFFICULTY_BY_ID.easy.intervalMs);
  });

  it('pays out Cash as minutes of current income, and Retrieve frees the troop', () => {
    let s = send(withTroops({ militia: 1 }), 'easy', 'militia');
    s = {
      ...s,
      expeditions: {
        ...s.expeditions,
        runs: { easy: { ...s.expeditions.runs.easy, rolls: 3, loot: { cashMinutes: 2, gems: 10, shards: 4, artifacts: ['jade_ring'], passives: [] } } },
      },
    };
    const before = s.currencies.cash;
    const r = claimExpedition(s, 'easy', T0 + 1000, true)!;
    expect(r.state.currencies.cash - before).toBeCloseTo(2 * 60 * getCashPerSecond(s));
    expect(r.state.currencies.gems).toBe(10);
    expect(r.state.currencies.passiveShards).toBe(4);
    expect(r.state.artifacts.owned.map((a) => a.id)).toEqual(['jade_ring']);
    expect(r.state.expeditions.runs.easy).toBeUndefined();
    expect(canSendTroop(r.state, 'easy', 'militia')).toBeNull();
  });

  it('salvages items that do not fit in storage', () => {
    let s = send(withTroops({ militia: 1 }), 'easy', 'militia');
    const full = Array.from({ length: 40 }, (_, i) => ({ uid: 100 + i, id: 'copper_loop', locked: false }));
    s = {
      ...s,
      nextUid: 200,
      artifacts: { ...s.artifacts, owned: full },
      expeditions: {
        ...s.expeditions,
        runs: { easy: { ...s.expeditions.runs.easy, rolls: 1, loot: { cashMinutes: 0, gems: 0, shards: 0, artifacts: ['voidheart_ring'], passives: [] } } },
      },
    };
    const r = claimExpedition(s, 'easy', T0, false)!;
    expect(r.summary.artifacts).toEqual([]);
    expect(r.summary.salvagedGems).toBe(EXPEDITION_CONFIG.salvageGems.mythic);
    expect(r.state.currencies.gems).toBe(EXPEDITION_CONFIG.salvageGems.mythic);
  });

  it('applies loot, speed and rare bonuses', () => {
    const s = withTroops({ militia: 1, scout: 1, ranger: 1 }, { progression: { ...createInitialState(0).progression, rebirths: 1 } });
    expect(getRewardInterval(s, 'easy', 'scout')).toBeCloseTo(DIFFICULTY_BY_ID.easy.intervalMs / 1.1);
    const rare = (troop: string | null) =>
      getRewardOdds(s, 'hard', troop)
        .filter((o) => o.entry.kind === 'exclusive' || o.entry.kind === 'artifact')
        .reduce((a, o) => a + o.chance, 0);
    expect(rare('ranger')).toBeGreaterThan(rare(null));
    expect(rare(null)).toBeLessThan(rare(null) * (1 + 0.1 * 10));
    expect(getRewardOdds(s, 'hard', null).reduce((a, o) => a + o.chance, 0)).toBeCloseTo(1);
    // Overpower: +10% per doubling, capped at +50%.
    expect(getOverpowerBonus(20, 10)).toBeCloseTo(0.1);
    expect(getOverpowerBonus(10_000, 10)).toBe(0.5);
    expect(getOverpowerBonus(5, 10)).toBe(0);
    expect(getLootMultiplier(s, 'easy', 'militia')).toBeCloseTo(1 + 0.1);
  });

  it('Claim All pays every Expedition and keeps troops out', () => {
    let s = withTroops({ militia: 1, shieldbearer: 1 });
    s = send(send(s, 'easy', 'militia'), 'medium', 'shieldbearer');
    const later = T0 + 30 * MIN;
    s = advanceExpeditions(s, later, seededRng(9)).state;
    const r = claimAllExpeditions(s, later);
    expect(r.summary.rolls).toBe(30 + 30); // one reward per minute each
    expect(Object.keys(r.state.expeditions.runs)).toEqual(['easy', 'medium']);
    expect(r.state.expeditions.runs.easy.rolls).toBe(0);
  });

  it('keeps troops and Expeditions through a Rebirth', () => {
    let s = send(withTroops({ militia: 1 }), 'easy', 'militia');
    s = { ...s, currencies: { ...s.currencies, cash: 1e9 } };
    const r = rebirth(s)!;
    expect(r.state.expeditions.troops.militia).toBe(1);
    expect(r.state.expeditions.runs.easy.troopId).toBe('militia');
  });
});

describe('passives', () => {
  const rich = (s: GameState, shards = 10_000): GameState => ({ ...s, currencies: { ...s.currencies, passiveShards: shards } });
  const withRebirths = (s: GameState, rebirths: number): GameState => ({ ...s, progression: { ...s.progression, rebirths } });

  it('rolls with Shards: new Passives unlock at level 1, duplicates level up, maxed ones refund', () => {
    let s = createInitialState(T0);
    expect(rollPassives(s, 1, seededRng(1))).toEqual({ ok: false, reason: 'funds' });
    s = rich(s, 1000);
    expect(rollPassives(s, PASSIVE_CONFIG.bulkRollCount, seededRng(1))).toEqual({ ok: false, reason: 'locked' });
    const r = rollPassives(s, 1, seededRng(1));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.currencies.passiveShards).toBe(1000 - PASSIVE_CONFIG.rollCost);
    expect(r.state.passives.totalRolls).toBe(1);
    const [first] = r.results;
    expect(first).toMatchObject({ isNew: true, level: 1, leveledUp: false, refund: 0 });
    expect(r.state.passives.owned[first.passiveId]).toEqual({ level: 1, found: 1, progress: 0 });
    // A brand-new Passive goes straight into a free slot.
    expect(r.state.passives.equipped).toEqual([first.passiveId]);

    // Duplicates (given directly here) add free Shard progress until the max level, then refund Shards.
    const max = getPassiveMaxLevel(first.passiveId);
    let d = r.state;
    for (let i = 0; i < 5000 && d.passives.owned[first.passiveId].level < max; i++) d = grantPassive(d, first.passiveId);
    expect(d.passives.owned[first.passiveId]).toMatchObject({ level: max, progress: 0 });
    const before = d.currencies.passiveShards;
    d = grantPassive(d, first.passiveId);
    expect(d.passives.owned[first.passiveId].level).toBe(max);
    expect(d.currencies.passiveShards).toBe(before + PASSIVE_CONFIG.maxedRefund);
  });

  it('rolls 5 at once from Rebirth 6 and follows the rates', () => {
    let s = rich(withRebirths(createInitialState(T0), PASSIVE_CONFIG.bulkRollRebirths), 1e9);
    const r = rollPassives(s, PASSIVE_CONFIG.bulkRollCount, seededRng(3));
    expect(r.ok && r.results.length).toBe(PASSIVE_CONFIG.bulkRollCount);
    // 20,000 rolls land close to the listed rates and never give the exclusive Passive.
    const counts: Record<string, number> = {};
    const rng = seededRng(42);
    for (let i = 0; i < 4000; i++) {
      const roll = rollPassives(s, PASSIVE_CONFIG.bulkRollCount, rng);
      if (!roll.ok) throw new Error(roll.reason);
      for (const res of roll.results) counts[res.passiveId] = (counts[res.passiveId] ?? 0) + 1;
      s = roll.state;
    }
    for (const { passive, chance } of getPassiveRates()) expect((counts[passive.id] ?? 0) / 20_000).toBeCloseTo(chance, 1);
    expect(counts.first_echo).toBeUndefined();
    expect(s.passives.totalRolls).toBe(20_000);
  });

  it('Auto Roll needs Rebirth 2 and rolls on its timer', () => {
    let s = rich(createInitialState(T0), 1000);
    expect(setAutoRoll(s, true).passives.autoRoll).toBe(false);
    s = setAutoRoll(withRebirths(s, PASSIVE_CONFIG.autoRollRebirths), true);
    expect(s.passives.autoRoll).toBe(true);
    const a = autoRollPassives(s, T0, seededRng(1))!;
    expect(a.results).toHaveLength(1);
    expect(a.state.passives.nextRollAt).toBe(T0 + PASSIVE_CONFIG.autoRollMs);
    expect(autoRollPassives(a.state, T0 + 10, seededRng(1))).toBeNull();
    expect(autoRollPassives(a.state, T0 + PASSIVE_CONFIG.autoRollMs, seededRng(1))).not.toBeNull();
    expect(autoRollPassives(rich(a.state, 0), T0 + PASSIVE_CONFIG.autoRollMs, seededRng(1))).toBeNull();
  });

  it('stats grow from level 1 to max level', () => {
    const line = PASSIVE_BY_ID.pocket_change.stats[0];
    const max = getPassiveMaxLevel('pocket_change');
    expect(max).toBe(PASSIVE_CONFIG.maxLevels.common);
    expect(passiveLineValue(line, 1, max)).toBeCloseTo(line.min);
    expect(passiveLineValue(line, max, max)).toBeCloseTo(line.max);
    expect(passiveLineValue(line, 5, max)).toBeGreaterThan(line.min);
    expect(passiveLineValue(line, 5, max)).toBeLessThan(line.max);
    expect(Object.keys(passiveStats('chronoshift', 1))).toHaveLength(6);
  });

  it('equips one of each Passive and feeds the multiplier table', () => {
    let s = createInitialState(T0);
    for (const id of ['pocket_change', 'pocket_change', 'trailblazer', 'lucky_thread', 'midas_spark']) s = grantPassive(s, id);
    expect(s.passives.owned.pocket_change).toEqual({ level: 2, found: 2, progress: 0 }); // one duplicate pays a full common level
    // The first three new ones filled the slots by themselves.
    expect(s.passives.equipped).toEqual(['pocket_change', 'trailblazer', 'lucky_thread']);
    s = equipBestPassives(s);
    expect(s.passives.equipped).toHaveLength(getPassiveSlots(s));
    expect(s.passives.equipped[0]).toBe('midas_spark');
    expect(s.passives.equipped).not.toContain('lucky_thread');
    const cash = s.passives.equipped.reduce((a, id) => a * (passiveStats(id, s.passives.owned[id].level).cash ?? 1), 1);
    expect(computeMultipliers(s).cash.bySource.passives).toBeCloseTo(cash);

    // Equipping when full replaces the weakest one.
    const weakest = passiveToReplace(s, 'lucky_thread');
    expect(weakest).not.toBeNull();
    const swapped = equipPassive(s, 'lucky_thread');
    expect(swapped.passives.equipped).toContain('lucky_thread');
    expect(swapped.passives.equipped).not.toContain(weakest);
    expect(unequipPassive(swapped, 'lucky_thread').passives.equipped).toHaveLength(getPassiveSlots(s) - 1);
    // Unknown Passives cannot be equipped.
    expect(equipPassive(s, 'chronoshift')).toBe(s);

    // Inner Focus boosts the bonus part.
    const focused = { ...s, upgrades: { passive_power: 5 } };
    const boosted = s.passives.equipped.reduce((a, id) => a * (1 + ((passiveStats(id, s.passives.owned[id].level).cash ?? 1) - 1) * 1.5), 1);
    expect(computeMultipliers(focused).cash.bySource.passives).toBeCloseTo(boosted);
    // Soul Socket adds a slot.
    expect(getPassiveSlots({ ...s, upgrades: { passive_slot: 2 } })).toBe(PASSIVE_CONFIG.baseSlots + 2);
  });

  it('keeps Passives through Rebirth', () => {
    let s = grantPassive(createInitialState(T0), 'midas_spark');
    s = { ...s, currencies: { ...s.currencies, cash: 1e15 } };
    const r = rebirth(s)!;
    expect(r.state.passives.owned.midas_spark).toEqual({ level: 1, found: 1, progress: 0 });
  });
});

describe('phase 5 saves and offline', () => {
  it('validates troops, runs and passives', () => {
    const s = createInitialState(T0);
    const raw = JSON.parse(
      json({
        ...s,
        nextUid: 1,
        passives: { owned: { midas_spark: { level: 3, found: 4 }, nope: { level: 2, found: 2 }, gem_glint: { level: 99, found: 12 } }, equipped: ['midas_spark', 'nope', 'midas_spark', 'chronoshift', 'lucky_thread'], autoRoll: 'yes', totalRolls: 17 },
        expeditions: {
          troops: { militia: 3, scout: 99, fake: 2 },
          runs: {
            easy: { troopId: 'militia', startedAt: T0, claimedAt: T0, nextRewardAt: T0 + 60_000, rolls: 2, loot: { cashMinutes: 1, gems: -5, artifacts: ['jade_ring', 'x'] } },
            medium: { troopId: 'militia', startedAt: T0, claimedAt: T0, nextRewardAt: T0 },
            hard: { troopId: 'ghost' },
            bogus: { troopId: 'scout' },
          },
        },
      }),
    );
    const n = normalizeState(raw, T0 + 1000);
    expect(n.expeditions.troops).toEqual({ militia: 3, scout: TROOP_CONFIG.maxLevel });
    expect(Object.keys(n.expeditions.runs)).toEqual(['easy']);
    expect(n.expeditions.runs.easy.loot).toEqual({ cashMinutes: 1, gems: 0, shards: 0, artifacts: ['jade_ring'], passives: [] });
    // Unknown ids go, retired ids become their replacement, levels are capped.
    expect(n.passives.owned).toEqual({ midas_spark: { level: 3, found: 4, progress: 0 }, lucky_thread: { level: PASSIVE_CONFIG.maxLevels.common, found: 12, progress: 0 } });
    expect(n.passives.equipped).toEqual(['midas_spark', 'lucky_thread']);
    expect(n.passives.autoRoll).toBe(false);
    expect(n.passives.totalRolls).toBe(17);
  });

  it('gives a Phase 4 save empty Phase 5 state', () => {
    const s = createInitialState(T0);
    const { passives: _p, expeditions: _e, ...old } = s;
    const n = normalizeState(JSON.parse(json(old)), T0);
    expect(n.passives).toEqual({ owned: {}, equipped: [], autoRoll: false, nextRollAt: 0, totalRolls: 0 });
    expect(n.expeditions).toEqual({ runs: {}, troops: {}, totalRolls: 0, totalClaims: 0 });
  });

  it('turns pre-Phase 7 Passive items into levels', () => {
    const old = {
      owned: [
        { uid: 1, id: 'pocket_change', locked: false },
        { uid: 2, id: 'quick_hands', locked: true },
        { uid: 3, id: 'pocket_change', locked: false },
        { uid: 4, id: 'warlords_banner', locked: false },
        { uid: 5, id: 'gone', locked: false },
      ],
      equipped: [3, 4, 5],
      found: { pocket_change: 2 },
      cratesOpened: 9,
    };
    const p = sanitizePassives(old, 3);
    // quick_hands was folded into Pocket Change: three copies = old level 3 of 10, rescaled to the
    // same share of the new rarity-based max level.
    const level3 = 1 + Math.round((2 * (getPassiveMaxLevel('pocket_change') - 1)) / 9);
    expect(p.owned).toEqual({ pocket_change: { level: level3, found: 3, progress: 0 }, dragons_hoard: { level: 1, found: 1, progress: 0 } });
    expect(p.equipped).toEqual(['pocket_change', 'dragons_hoard']);
    expect(p.totalRolls).toBe(9);
    const n = normalizeState(JSON.parse(json({ ...createInitialState(T0), passives: old })), T0);
    expect(n.passives.owned.pocket_change.level).toBe(level3);
  });

  it('Expeditions keep running while the game is closed', () => {
    let s = send(withTroops({ militia: 1 }), 'easy', 'militia');
    // Two hours closed: the simulation and the Expedition both catch up from timestamps.
    const later = T0 + 2 * 3600_000;
    s = advanceTime(s, later - T0, 'offline').state;
    const r = advanceExpeditions(s, later, seededRng(4));
    expect(r.rolls).toBe(120);
  });
});
