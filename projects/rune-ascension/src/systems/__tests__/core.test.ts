import { getPrestigeMultipliers } from '../prestigeEffects';
import { describe, expect, it } from 'vitest';
import { ECONOMY, SAVE_CONFIG } from '../../config/economy';
import { formatClock, formatDuration, formatNumber } from '../../utils/format';
import { getCashPerSecond, getGemIntervalMs, getGemsPerPayout, grant, spend } from '../currency';
import { computeMultipliers } from '../multipliers';
import { decodeSave, encodeSave, normalizeState, SaveError } from '../save';
import { advanceTime, catchUp } from '../simulation';
import { createInitialState } from '../state';

const T0 = 1_700_000_000_000;

describe('currency', () => {
  it('earns base cash per second with no bonuses', () => {
    const s = createInitialState(T0);
    expect(getCashPerSecond(s)).toBe(ECONOMY.cash.basePerSecond);
    expect(getGemIntervalMs(s)).toBe(ECONOMY.gems.baseIntervalMs);
    expect(getGemsPerPayout(s)).toBe(ECONOMY.gems.basePerPayout);
  });

  it('spend refuses when unaffordable and tracks totals', () => {
    const s = createInitialState(T0);
    expect(spend(s, 'cash', s.currencies.cash + 1)).toBeNull();
    const after = spend(grant(s, 'cash', 100), 'cash', 50)!;
    expect(after.currencies.cash).toBe(s.currencies.cash + 50);
    expect(after.stats.totalCashSpent).toBe(50);
    expect(after.stats.totalCashEarned).toBe(100);
  });
});

describe('multipliers', () => {
  it('multiplies sources together', () => {
    const s = createInitialState(T0);
    s.progression.rebirths = 1; // x(1 + (sqrt(1 + 1) - 1)) = x1.41
    s.progression.prestigeEarned = 1; // Prestige multipliers grow with points earned
    const m = computeMultipliers(s);
    expect(m.cash.bySource.rebirths).toBeCloseTo(Math.SQRT2);
    s.progression.rebirths = 3;
    expect(computeMultipliers({ ...s }).cash.bySource.rebirths).toBe(2);
    expect(m.cash.total).toBeCloseTo(Math.SQRT2 * getPrestigeMultipliers(1).cash);
    expect(m.runeLuck.total).toBe(1);
  });
});

describe('simulation', () => {
  it('pays gems every interval and carries leftover progress', () => {
    const s = createInitialState(T0);
    const { state, gains } = advanceTime(s, ECONOMY.gems.baseIntervalMs * 2.5, 'online');
    expect(gains.gemPayouts).toBe(2);
    expect(state.currencies.gems).toBe(2 * ECONOMY.gems.basePerPayout);
    expect(state.gemTimer.progressMs).toBeCloseTo(ECONOMY.gems.baseIntervalMs * 0.5);
  });

  it('small gaps are normal ticks', () => {
    const s = createInitialState(T0);
    const r = catchUp(s, T0 + 1000);
    expect(r.away).toBeNull();
    expect(r.state.stats.playTimeMs).toBe(1000);
    expect(r.state.lastTick).toBe(T0 + 1000);
  });

  it('caps offline time at 3h 40m', () => {
    const s = createInitialState(T0);
    const tenHours = 10 * 3600_000;
    const r = catchUp(s, T0 + tenHours);
    expect(ECONOMY.offline.maxOfflineMs).toBe(13_200_000);
    expect(r.away?.capped).toBe(true);
    expect(r.away?.simulatedMs).toBe(ECONOMY.offline.maxOfflineMs);
    expect(r.state.stats.offlineTimeMs).toBe(ECONOMY.offline.maxOfflineMs);
    expect(r.gains.cash).toBeCloseTo((ECONOMY.offline.maxOfflineMs / 1000) * ECONOMY.cash.basePerSecond);
  });

  it('ignores a clock that moved backwards', () => {
    const s = createInitialState(T0);
    const r = catchUp(s, T0 - 5000);
    expect(r.state.currencies).toEqual(s.currencies);
    expect(r.state.lastTick).toBe(T0 - 5000);
  });
});

describe('save', () => {
  it('round-trips through the export string', () => {
    const s = grant(createInitialState(T0), 'gems', 1234);
    const text = encodeSave(s);
    expect(text.startsWith(SAVE_CONFIG.exportPrefix)).toBe(true);
    expect(decodeSave(text, T0)).toEqual(s);
  });

  it('repairs missing and invalid fields', () => {
    const s = normalizeState({ currencies: { cash: -50, gems: 'lots' }, settings: { numberFormat: 'roman' } }, T0);
    expect(s.currencies.cash).toBe(0);
    expect(s.currencies.gems).toBe(ECONOMY.gems.starting);
    expect(s.settings.numberFormat).toBe('suffix');
    expect(s.progression.rebirths).toBe(0);
  });

  it('rejects garbage and saves from the future', () => {
    expect(() => decodeSave('hello', T0)).toThrow(SaveError);
    expect(() => decodeSave(`${SAVE_CONFIG.exportPrefix}%%%`, T0)).toThrow(SaveError);
    expect(() => normalizeState({ version: 999 }, T0)).toThrow(SaveError);
  });
});

describe('format', () => {
  it('formats numbers', () => {
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(12.345)).toBe('12.3');
    expect(formatNumber(999)).toBe('999');
    expect(formatNumber(1500)).toBe('1.5K');
    expect(formatNumber(999_960)).toBe('1M');
    expect(formatNumber(2.5e12)).toBe('2.5T');
    expect(formatNumber(1.234e15, 'scientific')).toBe('1.23e15');
    expect(formatNumber(12_345_678, 'engineering')).toBe('12.3e6');
  });

  it('formats time', () => {
    expect(formatDuration(13_200_000)).toBe('3h 40m');
    expect(formatDuration(65_000)).toBe('1m 05s');
    expect(formatClock(27_200)).toBe('00:28');
  });
});
