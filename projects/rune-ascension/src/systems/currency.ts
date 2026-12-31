import { ECONOMY } from '../config/economy';
import { computeMultipliers, type MultiplierTable } from './multipliers';
import type { CurrencyId, GameState } from './state';

/** Rates derived from config + multipliers. UI reads these, never recomputes them. */

export function getCashPerSecond(state: GameState, m: MultiplierTable = computeMultipliers(state)): number {
  return ECONOMY.cash.basePerSecond * m.cash.total;
}

export function getGemIntervalMs(state: GameState, m: MultiplierTable = computeMultipliers(state)): number {
  return Math.max(ECONOMY.gems.minIntervalMs, ECONOMY.gems.baseIntervalMs / m.gemSpeed.total);
}

export function getGemsPerPayout(state: GameState, m: MultiplierTable = computeMultipliers(state)): number {
  return Math.max(1, Math.floor(ECONOMY.gems.basePerPayout * m.gems.total));
}

export function getGemTimeRemainingMs(state: GameState): number {
  return Math.max(0, getGemIntervalMs(state) - state.gemTimer.progressMs);
}

export function canAfford(state: GameState, currency: CurrencyId, amount: number): boolean {
  return amount >= 0 && state.currencies[currency] >= amount;
}

/** Adds currency and records lifetime totals. */
export function grant(state: GameState, currency: CurrencyId, amount: number): GameState {
  if (!(amount > 0) || !Number.isFinite(amount)) return state;
  const value = state.currencies[currency] + amount;
  const stats = { ...state.stats };
  if (currency === 'cash') {
    stats.totalCashEarned += amount;
    stats.highestCash = Math.max(stats.highestCash, value);
  } else if (currency === 'gems') {
    stats.totalGemsEarned += amount;
  } else {
    stats.totalShardsEarned += amount;
  }
  const progression = currency === 'cash' ? { ...state.progression, prestigeCash: state.progression.prestigeCash + amount } : state.progression;
  return { ...state, currencies: { ...state.currencies, [currency]: value }, stats, progression };
}

/** Removes currency. Returns null when the player cannot afford it. */
export function spend(state: GameState, currency: CurrencyId, amount: number): GameState | null {
  if (!Number.isFinite(amount) || amount < 0) return null;
  if (!canAfford(state, currency, amount)) return null;
  const stats = { ...state.stats };
  if (currency === 'cash') stats.totalCashSpent += amount;
  if (currency === 'gems') stats.totalGemsSpent += amount;
  return {
    ...state,
    currencies: { ...state.currencies, [currency]: state.currencies[currency] - amount },
    stats,
  };
}
