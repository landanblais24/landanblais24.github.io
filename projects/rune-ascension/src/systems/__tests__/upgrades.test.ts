import { describe, expect, it } from 'vitest';
import { json } from './testJson';
import { ECONOMY } from '../../config/economy';
import { NAV_BY_ID } from '../../config/navigation';
import { CATEGORY_BY_ID } from '../../config/runes';
import { REBIRTH_CONFIG, UPGRADE_BY_ID, UPGRADE_NODES } from '../../config/upgrades';
import { getGemIntervalMs } from '../currency';
import { computeMultipliers } from '../multipliers';
import { canRebirth, cashForRebirthGain, getRebirthGain, getRebirthGemReward, getRebirthRequirement, rebirth } from '../rebirth';
import { getCategoryStatus, isAutoOpenUnlocked, setAutoOpen } from '../runes';
import { decodeSave, encodeSave, normalizeState } from '../save';
import { catchUp } from '../simulation';
import { createInitialState, type GameState } from '../state';
import { buyUpgrade, getNodeStatus, getUpgradeCost, getMaxOfflineMs, hasFeature } from '../upgrades';

const T0 = 1_700_000_000_000;

function withGems(gems: number, upgrades: Record<string, number> = {}): GameState {
  const s = createInitialState(T0);
  return { ...s, currencies: { ...s.currencies, gems }, upgrades };
}

describe('upgrade tree config', () => {
  it('has unique ids, valid prerequisites and no overlapping nodes', () => {
    const ids = new Set(UPGRADE_NODES.map((n) => n.id));
    expect(ids.size).toBe(UPGRADE_NODES.length);
    const spots = new Set(UPGRADE_NODES.map((n) => `${n.x},${n.y}`));
    expect(spots.size).toBe(UPGRADE_NODES.length);
    for (const n of UPGRADE_NODES) {
      for (const r of n.requires) expect(ids.has(r), `${n.id} requires ${r}`).toBe(true);
      expect(n.maxLevel).toBeGreaterThan(0);
      expect(n.baseCost).toBeGreaterThan(0);
    }
  });

  it('every node can be reached from the core', () => {
    const reached = new Set(['core']);
    let grew = true;
    while (grew) {
      grew = false;
      for (const n of UPGRADE_NODES) {
        if (!reached.has(n.id) && n.requires.every((r) => reached.has(r))) {
          reached.add(n.id);
          grew = true;
        }
      }
    }
    expect(reached.size).toBe(UPGRADE_NODES.length);
  });
});

describe('buying upgrades', () => {
  it('spends Gems, raises the level and grows the cost', () => {
    let s = withGems(1000);
    const core = buyUpgrade(s, 'core');
    expect(core.ok).toBe(true);
    if (!core.ok) return;
    s = core.state;
    expect(s.currencies.gems).toBe(1000 - UPGRADE_BY_ID.core.baseCost);
    const node = UPGRADE_BY_ID.gem_amount;
    const r1 = buyUpgrade(s, 'gem_amount');
    if (!r1.ok) throw new Error('expected success');
    expect(r1.state.upgrades.gem_amount).toBe(1);
    expect(getNodeStatus(r1.state, node).cost).toBe(getUpgradeCost(node, 1));
    expect(getUpgradeCost(node, 1)).toBeGreaterThan(getUpgradeCost(node, 0));
  });

  it('refuses locked, maxed, sealed and unaffordable nodes', () => {
    expect(buyUpgrade(withGems(1e9), 'gem_amount')).toEqual({ ok: false, reason: 'locked' });
    expect(buyUpgrade(withGems(1e9, { core: 1 }), 'core')).toEqual({ ok: false, reason: 'maxed' });
    // Every system exists now, so seal one for the duration of the check.
    NAV_BY_ID.expeditions.available = false;
    try {
      expect(buyUpgrade(withGems(1e9, { core: 1 }), 'exp_rewards')).toEqual({ ok: false, reason: 'sealed' });
    } finally {
      NAV_BY_ID.expeditions.available = true;
    }
    expect(buyUpgrade(withGems(1e9, { core: 1 }), 'exp_rewards').ok).toBe(true);
    expect(buyUpgrade(withGems(1, { core: 1 }), 'gem_amount')).toEqual({ ok: false, reason: 'funds' });
    expect(buyUpgrade(withGems(1e9), 'nope')).toEqual({ ok: false, reason: 'unknown' });
  });

  it('enforces Rebirth requirements', () => {
    const s = withGems(1e9, { core: 1, gem_amount: 1, gem_speed: 1, gem_mult: 1 });
    expect(getNodeStatus(s, UPGRADE_BY_ID.gem_echo).rebirthsNeeded).toBe(1);
    expect(buyUpgrade(s, 'gem_echo').ok).toBe(false);
    const reborn = { ...s, progression: { ...s.progression, rebirths: 1 } };
    expect(buyUpgrade(reborn, 'gem_echo').ok).toBe(true);
  });
});

describe('upgrade effects', () => {
  it('feeds the multiplier table', () => {
    const s = withGems(0, { core: 1, cash_boost: 4, cash_mult: 2, rune_luck: 5, fortune: 2 });
    const m = computeMultipliers(s);
    expect(m.cash.bySource.upgrades).toBeCloseTo(1.25 * 3 * 2.25);
    expect(m.runeLuck.bySource.upgrades).toBeCloseTo((1 + 5 * 0.05) * 1.15 ** 2); // Rune Luck +5%/level, Fortune x1.15
  });

  it('Gem Timer shortens the gem payout interval', () => {
    const base = getGemIntervalMs(withGems(0));
    expect(base).toBe(ECONOMY.gems.baseIntervalMs);
    expect(getGemIntervalMs(withGems(0, { gem_speed: 5 }))).toBeCloseTo(base / 1.5);
  });

  it('Gem Echo scales with Rebirths', () => {
    const s = withGems(0, { gem_echo: 5 });
    const reborn = { ...s, progression: { ...s.progression, rebirths: 10 } };
    // x(1 + 0.2 x level x log10(1 + Rebirths)): grows with every order of magnitude of Rebirths.
    expect(computeMultipliers(reborn).gems.bySource.upgrades).toBeCloseTo(1 + 0.2 * 5 * Math.log10(11));
  });

  it('Auto Open and Secret Runes come from the tree', () => {
    const s = withGems(0);
    expect(isAutoOpenUnlocked(s)).toBe(false);
    expect(setAutoOpen(s, true).runes.autoOpen).toBe(false);
    const auto = { ...s, upgrades: { auto_open: 1 } };
    expect(isAutoOpenUnlocked(auto)).toBe(true);
    expect(getCategoryStatus(s, CATEGORY_BY_ID.secret).current).toBe(0);
    expect(hasFeature({ ...s, upgrades: { secret_runes: 1 } }, 'secretRunes')).toBe(true);
  });

  it('Dreamwalker extends the offline cap', () => {
    const s = withGems(0, { offline_cap: 3 });
    expect(getMaxOfflineMs(s)).toBe(ECONOMY.offline.maxOfflineMs + 60 * 60_000);
    const away = catchUp(s, T0 + 24 * 3600_000).away!;
    expect(away.simulatedMs).toBe(getMaxOfflineMs(s));
    expect(away.capMs).toBe(getMaxOfflineMs(s));
  });
});

describe('rebirth', () => {
  it('needs enough Cash', () => {
    const s = createInitialState(T0);
    expect(canRebirth(s)).toBe(false);
    expect(rebirth(s)).toBeNull();
  });

  it('resets Cash only and grants the rewards', () => {
    const s = createInitialState(T0);
    const rich: GameState = {
      ...s,
      currencies: { ...s.currencies, cash: REBIRTH_CONFIG.baseCost, gems: 40 },
      runes: { ...s.runes, owned: { ember: { level: 5, xp: 1, found: 9n } } },
      upgrades: { core: 1 },
      stats: { ...s.stats, totalCashEarned: 5e9 },
    };
    const r = rebirth(rich)!;
    expect(r.rebirths).toBe(1);
    expect(r.state.progression.rebirths).toBe(1);
    expect(r.state.currencies.cash).toBe(ECONOMY.cash.starting);
    expect(r.state.currencies.gems).toBe(40 + getRebirthGemReward(1));
    expect(r.state.runes.owned.ember).toEqual({ level: 5, xp: 1, found: 9n }); // Runes are never reset
    expect(r.state.upgrades.core).toBe(1);
    expect(r.state.stats.totalCashEarned).toBe(5e9);
    expect(computeMultipliers(r.state).cash.bySource.rebirths).toBeCloseTo(Math.SQRT2);
    // The requirement ($1M) doesn't rise with Rebirths: going over it gives more instead.
    expect(getRebirthRequirement(s)).toBe(1e6);
    expect(getRebirthRequirement(r.state)).toBe(1e6);
    // Each Prestige and Ultra Prestige raises it.
    const later = { ...r.state, progression: { ...r.state.progression, prestiges: 2, ultraPrestiges: 1 } };
    expect(getRebirthRequirement(later) / (1e6 * 3 ** REBIRTH_CONFIG.prestigeExponent * 2 ** REBIRTH_CONFIG.ultraExponent)).toBeCloseTo(1);
  });

  it('gives more Rebirths the further Cash goes over the requirement, without rounding', () => {
    const s = createInitialState(T0);
    const at = (cash: number) => getRebirthGain({ ...s, currencies: { ...s.currencies, cash } });
    expect(at(999_999)).toBe(0);
    expect(at(1e6)).toBe(1);
    // 1, then 1.1 ... : fractional gains, growing smoothly with Cash.
    expect(at(1e6 * 2.6)).toBeCloseTo(2.6 ** REBIRTH_CONFIG.gainExponent);
    expect(at(1e6 * 2.6) % 1).not.toBe(0);
    for (let c = 1e6; c < 1e30; c *= 10) expect(at(c * 10)).toBeGreaterThan(at(c));
    // cashForRebirthGain is the inverse.
    expect(at(cashForRebirthGain(s, 5))).toBeCloseTo(5);
    const r = rebirth({ ...s, currencies: { ...s.currencies, cash: 1e6 * 2.6 } })!;
    expect(r.gained).toBeCloseTo(2.6 ** REBIRTH_CONFIG.gainExponent);
    expect(r.state.progression.rebirths).toBeCloseTo(r.gained);
  });

  it('Rebirth Bargain and Head Start apply', () => {
    const s = withGems(0, { rebirth_discount: 2, head_start: 5 });
    const cost = getRebirthRequirement(s);
    expect(cost).toBeCloseTo(REBIRTH_CONFIG.baseCost * 0.92 ** 2);
    const r = rebirth({ ...s, currencies: { ...s.currencies, cash: cost } })!;
    expect(r.state.currencies.cash).toBeCloseTo(cost * 0.1);
  });
});

describe('phase 3 saves', () => {
  it('round-trips upgrades and drops bad entries', () => {
    const s = withGems(10, { core: 1, rune_luck: 4 });
    const raw = JSON.parse(json(s));
    raw.upgrades.rune_luck = 999;
    raw.upgrades.fake = 3;
    raw.upgrades.core = 'x';
    const loaded = normalizeState(raw, T0);
    expect(loaded.upgrades).toEqual({ rune_luck: UPGRADE_BY_ID.rune_luck.maxLevel });
    expect(decodeSave(encodeSave(s), T0).upgrades).toEqual({ core: 1, rune_luck: 4 });
  });

  it('keeps Auto Open for Phase 2 players who had earned it', () => {
    const raw = JSON.parse(json(createInitialState(T0)));
    delete raw.upgrades;
    raw.runes.totalOpened = '80';
    expect(isAutoOpenUnlocked(normalizeState(raw, T0))).toBe(true);
    raw.runes.totalOpened = '10';
    expect(isAutoOpenUnlocked(normalizeState(raw, T0))).toBe(false);
  });
});
