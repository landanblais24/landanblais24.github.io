/**
 * Central economy configuration.
 *
 * Every balancing number for the core loop lives here so the game can be
 * tuned without touching gameplay code. Later phases add their own config
 * files (runes.ts, upgrades.ts, pets.ts, expeditions.ts ...) next to this one.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const ECONOMY = {
  cash: {
    /** Cash granted to a brand-new save. */
    starting: 25,
    /** Base passive Cash per second, before multipliers. */
    basePerSecond: 2,
  },

  gems: {
    /** Gems granted to a brand-new save. */
    starting: 0,
    /** Time between automatic Gem payouts, before Gem Speed multipliers. */
    baseIntervalMs: 30_000,
    /** Fastest possible Gem timer: Gem Speed can bring the 30 s timer down to 1 s (x30), never lower. */
    minIntervalMs: 1_000,
    /** Gems per payout, before Gem multipliers. */
    basePerPayout: 5,
  },

  passiveShards: {
    starting: 0,
  },

  offline: {
    /** Maximum time credited while the game is closed: 3h 40m. */
    maxOfflineMs: 3 * HOUR + 40 * MINUTE,
    /**
     * Gaps longer than this between two ticks are treated as "away time"
     * (game closed, tab hidden, computer asleep) and go through the capped
     * offline calculation instead of the normal tick.
     */
    awayThresholdMs: 10_000,
    /** Only show the "Welcome back" report for absences at least this long. */
    reportThresholdMs: 60_000,
  },
} as const;

/** Rebirth bonus. Prestige and Ultra Prestige balancing lives in config/prestige.ts. */
export const RESET_LAYER_BONUSES = {
  rebirth: {
    /** Cash multiplier from n Rebirths: x(1 + n) ^ cashExponent. Rebirth counts grow fast, so this grows slower. */
    cashExponent: 0.5,
  },
} as const;

export const GAME_LOOP = {
  /** How often the simulation advances while the tab is visible. */
  tickMs: 100,
  /** How often the game writes to localStorage automatically. */
  autosaveIntervalMs: 15_000,
} as const;

export const SAVE_CONFIG = {
  storageKey: 'rune-ascension/save',
  backupKey: 'rune-ascension/save-backup',
  /** Bump when the save shape changes and add a migration in systems/save.ts. */
  version: 2,
  exportPrefix: 'RUNEASC1:',
} as const;
