import { ECONOMY } from '../config/economy';
import { getCashPerSecond, getGemIntervalMs, getGemsPerPayout, grant } from './currency';
import { computeMultipliers } from './multipliers';
import { flowAutoPrestiges } from './prestige';
import { flowAutoRebirths } from './rebirth';
import { getMaxOfflineMs } from './upgradeEffects';
import type { GameState } from './state';

export interface Gains {
  cash: number;
  gems: number;
  gemPayouts: number;
}

export const NO_GAINS: Gains = { cash: 0, gems: 0, gemPayouts: 0 };

export type TimeMode = 'online' | 'offline';

/**
 * Advances the simulation by dtMs. Pure and deterministic: the same state and
 * duration always produce the same result, which is what lets offline
 * progress reuse the exact same code as the live loop.
 */
export function advanceTime(state: GameState, dtMs: number, mode: TimeMode): { state: GameState; gains: Gains } {
  if (!(dtMs > 0) || !Number.isFinite(dtMs)) return { state, gains: NO_GAINS };

  const m = computeMultipliers(state);
  const cash = getCashPerSecond(state, m) * (dtMs / 1000);

  const interval = getGemIntervalMs(state, m);
  const progress = state.gemTimer.progressMs + dtMs;
  const gemPayouts = Math.floor(progress / interval);
  const gems = gemPayouts * getGemsPerPayout(state, m);

  let next: GameState = {
    ...state,
    gemTimer: { progressMs: progress - gemPayouts * interval },
    progression: { ...state.progression, prestigeTimeMs: state.progression.prestigeTimeMs + dtMs },
    stats: {
      ...state.stats,
      gemPayouts: state.stats.gemPayouts + gemPayouts,
      playTimeMs: state.stats.playTimeMs + (mode === 'online' ? dtMs : 0),
      offlineTimeMs: state.stats.offlineTimeMs + (mode === 'offline' ? dtMs : 0),
    },
  };
  next = grant(next, 'cash', cash);
  next = grant(next, 'gems', gems);
  // Auto Rebirth: Rebirths keep flowing in from the Cash held, with no reset.
  next = flowAutoRebirths(next, dtMs, m);
  // Auto Prestige: Prestiges keep flowing in from the Rebirths held, with no reset.
  next = flowAutoPrestiges(next, dtMs);

  return { state: next, gains: { cash, gems, gemPayouts } };
}

export interface AwayReport {
  /** Real time since the last simulated moment. */
  awayMs: number;
  /** Time actually credited (awayMs capped at the offline limit). */
  simulatedMs: number;
  /** The offline cap that applied. */
  capMs: number;
  capped: boolean;
  gains: Gains;
  /** Expedition rewards rolled for the time away (filled in by the store). */
  expeditionRolls: number;
}

/**
 * Brings a state up to `now`. Short gaps are normal ticks; long gaps
 * (closed game, hidden tab, sleeping computer) are credited as offline time,
 * capped at getMaxOfflineMs() (3h 40m plus upgrades). Never relies on timers having run.
 */
export function catchUp(state: GameState, now: number): { state: GameState; gains: Gains; away: AwayReport | null } {
  const elapsed = now - state.lastTick;

  // Clock moved backwards (timezone/clock change): resync without rewards.
  if (!(elapsed > 0)) return { state: { ...state, lastTick: now }, gains: NO_GAINS, away: null };

  if (elapsed < ECONOMY.offline.awayThresholdMs) {
    const result = advanceTime(state, elapsed, 'online');
    return { state: { ...result.state, lastTick: now }, gains: result.gains, away: null };
  }

  const capMs = getMaxOfflineMs(state);
  const simulatedMs = Math.min(elapsed, capMs);
  const result = advanceTime(state, simulatedMs, 'offline');
  return {
    state: { ...result.state, lastTick: now },
    gains: result.gains,
    away: { awayMs: elapsed, simulatedMs, capMs, capped: elapsed > simulatedMs, gains: result.gains, expeditionRolls: 0 },
  };
}

export function mergeAwayReports(a: AwayReport | null, b: AwayReport): AwayReport {
  if (!a) return b;
  return {
    awayMs: a.awayMs + b.awayMs,
    simulatedMs: a.simulatedMs + b.simulatedMs,
    capMs: Math.max(a.capMs, b.capMs),
    capped: a.capped || b.capped,
    expeditionRolls: a.expeditionRolls + b.expeditionRolls,
    gains: {
      cash: a.gains.cash + b.gains.cash,
      gems: a.gains.gems + b.gains.gems,
      gemPayouts: a.gains.gemPayouts + b.gains.gemPayouts,
    },
  };
}
