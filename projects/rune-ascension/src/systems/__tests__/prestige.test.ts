import { describe, expect, it } from 'vitest';
import { ECONOMY } from '../../config/economy';
import { PERK_BY_ID, PRESTIGE_CONFIG, ULTRA_CONFIG } from '../../config/prestige';
import { CATEGORY_BY_ID, RUNE_BY_ID } from '../../config/runes';
import { UPGRADE_BY_ID } from '../../config/upgrades';
import { grant } from '../currency';
import { getArtifactSlots, getPetSlots } from '../equipment';
import { isDifficultyUnlocked } from '../expeditions';
import { computeMultipliers } from '../multipliers';
import { isCapsuleUnlocked } from '../pets';
import {
  buyPerk,
  canPrestige,
  canUltraPrestige,
  cashForNextPoint,
  getPerkStatus,
  getPrestigePointGain,
  getPrestigeGain,
  getPrestigeRequirement,
  getPrestigeTimeFactor,
  getUltraGain,
  getUltraRequirement,
  prestige,
  setAutoRebirth,
  ultraPrestige,
} from '../prestige';
import { getRebirthCashMultiplier, getRuneLevelBonus } from '../prestigeEffects';
import { getRebirthRequirement, rebirth } from '../rebirth';
import { getCategoryStatus, openRunes, runeMaxLevel, statValueAt } from '../runes';
import { xpRequired } from '../runeBonuses';
import { normalizeState } from '../save';
import { advanceTime } from '../simulation';
import { createInitialState, type GameState } from '../state';
import { getTroopSlots } from '../troops';
import { getNodeStatus } from '../upgrades';
import { getMaxOfflineMs } from '../upgradeEffects';

const T0 = 1_000_000;

const MIN = PRESTIGE_CONFIG.minRebirths;

/** Gives a state exactly the Rebirths its next Prestige needs (and a run worth Prestige Points). */
const ripe = (s: GameState): GameState => ({
  ...s,
  progression: { ...s.progression, rebirths: getPrestigeRequirement(s), prestigeCash: 1e40, prestigeTimeMs: 30 * 60_000 },
});

/** A state that has done `rebirths` Rebirths and earned `cash` this Prestige. */
function ready(rebirths: number, cash: number, extra: Partial<GameState['progression']> = {}): GameState {
  const s = createInitialState(T0);
  s.progression = { ...s.progression, rebirths, bestRebirths: rebirths, prestigeCash: cash, prestigeTimeMs: 30 * 60_000, ...extra };
  s.currencies.gems = 1234;
  s.currencies.cash = 1e40;
  s.upgrades = { core: 1 };
  s.runes.owned = { ember: { level: 20, xp: 3, found: 50n } };
  return s;
}

describe('Prestige', () => {
  it('needs the Rebirth requirement', () => {
    expect(canPrestige(ready(MIN - 1, 1e60))).toBe(false);
    expect(canPrestige(ready(MIN, 1))).toBe(true);
    expect(prestige(ready(MIN - 1, 1e60))).toBeNull();
    expect(getPrestigePointGain(ready(MIN - 1, 1e60))).toBe(0);
  });

  it('gives more Prestiges the further Rebirths go over the requirement, without rounding', () => {
    const at = (rebirths: number) => getPrestigeGain(ready(rebirths, 1e40));
    expect(at(MIN)).toBe(1);
    const x2 = 2 ** (1 / PRESTIGE_CONFIG.gainExponent);
    expect(at(MIN * x2 * 1.5)).toBeCloseTo(2 * 1.5 ** PRESTIGE_CONFIG.gainExponent);
    expect(at(MIN * x2 * 1.5) % 1).not.toBe(0);
    expect(at(MIN * x2)).toBeCloseTo(2);
    const r = prestige(ready(MIN * x2, 1e40))!;
    expect(r.gained).toBeCloseTo(2);
    expect(r.state.progression.prestiges).toBeCloseTo(2);
    // A set requirement: Prestiges do not raise it, Ultra Prestiges do.
    expect(getPrestigeRequirement(r.state)).toBe(MIN);
    expect(getPrestigeRequirement({ ...r.state, progression: { ...r.state.progression, ultraPrestiges: 1 } })).toBe(MIN * PRESTIGE_CONFIG.ultraGrowth);
  });

  it('pays more points for more Cash and for longer Prestiges', () => {
    const a = getPrestigePointGain(ready(MIN, 1e36));
    const b = getPrestigePointGain(ready(MIN, 1e56));
    expect(a).toBe(PRESTIGE_CONFIG.pointsScale);
    expect(b).toBeGreaterThan(a);
    const slow = ready(MIN, 1e56, { prestigeTimeMs: 60 * 60_000 });
    expect(getPrestigeTimeFactor(120 * 60_000)).toBeCloseTo(2);
    expect(getPrestigeTimeFactor(0)).toBe(0);
    expect(getPrestigePointGain(slow)).toBeGreaterThan(b);
    // The "next point" target is exactly where the gain goes up by one.
    const s = ready(MIN, 1e40);
    const target = cashForNextPoint(s);
    expect(getPrestigePointGain({ ...s, progression: { ...s.progression, prestigeCash: target * 1.0001 } })).toBe(getPrestigePointGain(s) + 1);
  });

  it('tracks Cash and time earned this Prestige', () => {
    let s = createInitialState(T0);
    s = grant(s, 'cash', 500);
    s = advanceTime(s, 10_000, 'offline').state;
    expect(s.progression.prestigeCash).toBeGreaterThanOrEqual(500);
    expect(s.progression.prestigeTimeMs).toBe(10_000);
  });

  it('resets Cash and Rebirths; keeps Runes, Gems and upgrades; raises Prestige multipliers', () => {
    const s = ready(MIN * 2, 1e50);
    const before = computeMultipliers(s);
    const r = prestige(s)!;
    expect(r.points).toBe(getPrestigePointGain(s));
    const n = r.state;
    expect(n.currencies.cash).toBe(ECONOMY.cash.starting);
    expect(n.currencies.gems).toBe(1234);
    expect(n.upgrades.core).toBe(1);
    expect(n.progression).toMatchObject({ rebirths: 0, bestRebirths: MIN * 2, prestigeCash: 0, prestigeTimeMs: 0 });
    expect(n.progression.prestiges).toBeCloseTo(2 ** PRESTIGE_CONFIG.gainExponent);
    expect(n.progression.bestPrestiges).toBe(n.progression.prestiges);
    expect(n.progression.prestigePoints).toBe(r.points);
    expect(n.progression.prestigeEarned).toBe(r.points);
    expect(n.runes.owned.ember.level).toBe(20); // Runes are never reset
    const after = computeMultipliers(n);
    expect(after.cash.bySource.prestiges).toBeGreaterThan(before.cash.bySource.prestiges);
    expect(after.gems.bySource.prestiges).toBeGreaterThan(1);
    expect(after.runeXp.bySource.prestiges).toBeGreaterThan(1);
    expect(n.stats.totalPrestiges).toBe(r.gained);
  });

  it('keeps content unlocked by Rebirths and Prestiges', () => {
    let s = prestige(ready(MIN, 1e40))!.state;
    expect(getCategoryStatus(s, CATEGORY_BY_ID.celestial).unlocked).toBe(true); // needs 100 Rebirths
    expect(getCategoryStatus(s, CATEGORY_BY_ID.divine).unlocked).toBe(true); // needs 1 Prestige
    expect(isCapsuleUnlocked(s, 'radiant')).toBe(true);
    expect(isDifficultyUnlocked(s, 'secret')).toBe(true);
    // The Hidden Altar (Secret Runes) needs 2 Prestiges.
    s = { ...s, upgrades: { ...s.upgrades, fortune: 1 }, currencies: { ...s.currencies, gems: 1e9 } };
    expect(getNodeStatus(s, UPGRADE_BY_ID.secret_runes).prestigesNeeded).toBe(1);
    s = prestige(ripe(s))!.state;
    expect(getNodeStatus(s, UPGRADE_BY_ID.secret_runes).state).toBe('available');
  });

  it('grants milestone Artifacts only the first time a count is reached', () => {
    // 10 Rebirths give the Phoenix Band once, even when reached again after a Prestige.
    let s = createInitialState(T0);
    const rebirthTo = (state: GameState, n: number) => {
      let x = state;
      while (x.progression.rebirths < n) x = rebirth({ ...x, currencies: { ...x.currencies, cash: getRebirthRequirement(x) } })!.state;
      return x;
    };
    s = rebirthTo(s, 9);
    expect(s.artifacts.owned.some((a) => a.id === 'phoenix_band')).toBe(false);
    s = rebirthTo(s, 10);
    expect(s.artifacts.owned.filter((a) => a.id === 'phoenix_band')).toHaveLength(1);
    s = prestige(ripe(s))!.state;
    s = rebirthTo(s, 10);
    expect(s.artifacts.owned.filter((a) => a.id === 'phoenix_band')).toHaveLength(1);
    // Prestige 3 gives the Crown of Renewal.
    for (let i = 0; i < 2; i++) s = prestige(ripe(s))!.state;
    expect(s.progression.prestiges).toBe(3);
    expect(s.artifacts.owned.filter((a) => a.id === 'crown_of_renewal')).toHaveLength(1);
  });
});

describe('Prestige Perks', () => {
  it('cost points, respect Prestige gates and max levels', () => {
    let s = createInitialState(T0);
    s.progression.prestigePoints = 100;
    expect(buyPerk(s, 'nope')).toEqual({ ok: false, reason: 'unknown' });
    expect(buyPerk(s, 'auto_rebirth')).toEqual({ ok: false, reason: 'locked' }); // needs 1 Prestige
    const r = buyPerk(s, 'momentum');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.progression.prestigePoints).toBe(100 - PERK_BY_ID.momentum.baseCost);
    s = { ...r.state, progression: { ...r.state.progression, prestigePoints: 0 } };
    expect(buyPerk(s, 'momentum')).toEqual({ ok: false, reason: 'funds' });
    s = { ...s, perks: { auto_rebirth: 1 }, progression: { ...s.progression, prestigePoints: 99, bestPrestiges: 1 } };
    expect(getPerkStatus(s, PERK_BY_ID.auto_rebirth).state).toBe('maxed');
    expect(buyPerk(s, 'auto_rebirth')).toEqual({ ok: false, reason: 'maxed' });
  });

  it('apply their effects', () => {
    const base = createInitialState(T0);
    const s: GameState = { ...base, perks: { momentum: 2, rune_memory: 5, echoes: 3, deep_sleep: 2, gem_vault: 2 } };
    expect(getRebirthCashMultiplier(s, 3)).toBeCloseTo(1 + (2 - 1) * 2); // x(1 + (sqrt(1 + n) - 1) x 2): Momentum +100%
    expect(getMaxOfflineMs(s)).toBe(getMaxOfflineMs(base) + 60 * 60_000);
    expect(computeMultipliers(s).gems.bySource.perks).toBeCloseTo(2.25);
    expect(computeMultipliers(s).runeXp.bySource.perks).toBeCloseTo(1.5 ** 5); // Rune Memory
    // Echoes starts the Prestige with 30 Rebirths; Runes keep their levels.
    const p = prestige(ripe({ ...s, runes: { ...s.runes, owned: { ember: { level: 20, xp: 0, found: 9n } } } }))!.state;
    expect(p.runes.owned.ember.level).toBe(20);
    expect(p.progression.rebirths).toBe(30);
  });

  it('Auto Rebirth can only be switched on with its Perk', () => {
    const s = createInitialState(T0);
    expect(setAutoRebirth(s, true).progression.autoRebirth).toBe(false);
    expect(setAutoRebirth({ ...s, perks: { auto_rebirth: 1 } }, true).progression.autoRebirth).toBe(true);
  });
});

describe('Ultra Prestige', () => {
  const ultraReady = () => {
    const s = ready(4, 1e60, { prestiges: ULTRA_CONFIG.minPrestiges, bestPrestiges: ULTRA_CONFIG.minPrestiges + 1, prestigeEarned: 40, prestigePoints: 7 });
    s.perks = { momentum: 1 };
    s.currencies.gems = 1e9;
    return s;
  };

  it('needs the Prestige requirement and gives more the further Prestiges go over it', () => {
    const s = ultraReady();
    expect(canUltraPrestige(s)).toBe(true);
    expect(canUltraPrestige({ ...s, progression: { ...s.progression, prestiges: ULTRA_CONFIG.minPrestiges - 0.5 } })).toBe(false);
    expect(ultraPrestige({ ...s, progression: { ...s.progression, prestiges: 2 } })).toBeNull();
    expect(getUltraGain(s)).toBe(1);
    expect(getUltraGain(s, ULTRA_CONFIG.minPrestiges * 16)).toBeCloseTo(2);
    // Each Ultra Prestige raises the next requirement.
    expect(getUltraRequirement({ ...s, progression: { ...s.progression, ultraPrestiges: 2 } })).toBe(ULTRA_CONFIG.minPrestiges * 3 ** ULTRA_CONFIG.requirementExponent);
  });

  it('resets Prestiges, their multipliers and Gems; keeps Perks and points; grants big bonuses', () => {
    const s = ultraReady();
    const r = ultraPrestige(s)!;
    const n = r.state;
    expect(n.progression).toMatchObject({ ultraPrestiges: 1, prestiges: 0, prestigeEarned: 0, rebirths: 0, bestPrestiges: ULTRA_CONFIG.minPrestiges + 1, prestigePoints: 7, ultraPoints: ULTRA_CONFIG.pointsReward });
    expect(n.currencies.gems).toBe(ULTRA_CONFIG.gemsReward);
    expect(n.perks.momentum).toBe(1);
    expect(n.runes.owned.ember.level).toBe(20); // not even by an Ultra Prestige
    const m = computeMultipliers(n);
    expect(m.cash.bySource.ultraPrestiges).toBe(2 ** ULTRA_CONFIG.cashExponent);
    expect(m.rebirthGain.bySource.ultraPrestiges).toBeCloseTo(2 ** ULTRA_CONFIG.rebirthGainExponent);
    expect(m.cash.bySource.prestiges).toBe(1);
    expect(m.runeLuck.bySource.ultraPrestiges).toBeCloseTo(1 + ULTRA_CONFIG.runeLuckPer);
    // Milestone reward and extra slots.
    expect(n.artifacts.owned.some((a) => a.id === 'ascendant_halo')).toBe(true);
    expect(getPetSlots(n)).toBe(getPetSlots(s) + 1);
    expect(getTroopSlots(n)).toBe(getTroopSlots(s) + 1);
    expect(getArtifactSlots(n, 'ring')).toBe(getArtifactSlots(s, 'ring'));
    // Divine Runes stay open (best Prestige count).
    expect(getCategoryStatus(n, CATEGORY_BY_ID.divine).unlocked).toBe(true);
  });

  it('lets Runes level past their normal max level', () => {
    const def = RUNE_BY_ID.ember;
    const max = runeMaxLevel(def);
    let s = createInitialState(T0);
    s.runes.owned = { ember: { level: max, xp: xpRequired('ember', max) - 1, found: 99n } };
    s.currencies.cash = 1e9;
    s.progression.ultraPrestiges = 1;
    expect(getRuneLevelBonus(s)).toBe(ULTRA_CONFIG.runeLevelsPer);
    expect(statValueAt(def.stats[0], max + 5, getRuneLevelBonus(s))).toBeGreaterThan(statValueAt(def.stats[0], max));
    // Opening more Embers levels it past the old cap.
    for (let i = 0; i < 200 && s.runes.owned.ember.level === max; i++) {
      const r = openRunes(s, 'basic', T0 + i * 10_000, () => 0);
      if (r.ok) s = r.state;
    }
    expect(s.runes.owned.ember.level).toBeGreaterThan(max);
    // Ascendant Carving adds more.
    expect(getRuneLevelBonus({ ...s, upgrades: { rune_cap: 2 } })).toBe(ULTRA_CONFIG.runeLevelsPer + 10);
  });
});

describe('Phase 6 saves', () => {
  it('loads older saves and validates the new fields', () => {
    const old = createInitialState(T0) as unknown as Record<string, unknown>;
    old.progression = { rebirths: 7, prestiges: 2, ultraPrestiges: 0 };
    delete old.perks;
    const s = normalizeState(old, T0);
    expect(s.progression).toMatchObject({ bestRebirths: 7, bestPrestiges: 2, prestigePoints: 0, autoRebirth: false });
    expect(s.perks).toEqual({});

    const bad = createInitialState(T0) as unknown as Record<string, unknown>;
    bad.perks = { momentum: 99, fake: 3, echoes: -2 };
    bad.progression = { ...createInitialState(T0).progression, autoRebirth: true, ultraPrestiges: 1 };
    bad.runes = { ...createInitialState(T0).runes, owned: { ember: { level: 999, xp: 0, found: 1 } } };
    const t = normalizeState(bad, T0);
    expect(t.perks).toEqual({ momentum: PERK_BY_ID.momentum.maxLevel });
    expect(t.progression.autoRebirth).toBe(false); // no Auto Rebirth Perk
    expect(t.runes.owned.ember.level).toBe(runeMaxLevel(RUNE_BY_ID.ember) + ULTRA_CONFIG.runeLevelsPer);
  });
});
