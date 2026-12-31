import { ECONOMY, SAVE_CONFIG } from '../config/economy';

/**
 * The single source of truth for a save. Everything that matters for
 * progression lives here; UI-only state (open modals, hover, animations)
 * never does. Systems are pure functions of the form (state, ...) => state.
 */

export type NumberFormat = 'suffix' | 'scientific' | 'engineering' | 'full';
export const NUMBER_FORMATS: NumberFormat[] = ['suffix', 'scientific', 'engineering', 'full'];

export type BulkResultsMode = 'combined' | 'individual';
export const BULK_RESULTS_MODES: BulkResultsMode[] = ['combined', 'individual'];

export type CurrencyId = 'cash' | 'gems' | 'passiveShards';

export interface Settings {
  muted: boolean;
  /** 0..1 */
  masterVolume: number;
  /** 0..1 */
  sfxVolume: number;
  /** 0..1, background music. */
  musicVolume: number;
  uiSounds: boolean;
  numberFormat: NumberFormat;
  reducedMotion: boolean;
  floatingText: boolean;
  /** Reveal animation, rare-drop banner and discovery toasts after opening Runes. Rewards apply either way. */
  runePopups: boolean;
  /** How an opening's results are listed: one combined row per Rune, or every copy separately (small openings only). */
  bulkResults: BulkResultsMode;
}

export interface Currencies {
  cash: number;
  gems: number;
  passiveShards: number;
}

export interface Progression {
  rebirths: number;
  prestiges: number;
  ultraPrestiges: number;
  /** Highest counts ever reached: unlocks read these, so a reset never re-locks content. */
  bestRebirths: number;
  bestPrestiges: number;
  /** Unspent Prestige Points (spent on Prestige Perks). */
  prestigePoints: number;
  /** Prestige Points earned since the last Ultra Prestige (spent or not): drives Prestige multipliers. */
  prestigeEarned: number;
  /** Cash earned since the last Prestige: decides the next Prestige's points. */
  prestigeCash: number;
  /** Game time (online and credited offline) since the last Prestige: longer Prestiges pay more points. */
  prestigeTimeMs: number;
  /** Auto Rebirth toggle (needs the Auto Rebirth Perk). */
  autoRebirth: boolean;
  /** Auto Prestige toggle (needs the Auto Prestige Ultra Upgrade). */
  autoPrestige: boolean;
  /** Unspent Ultra Points (spent on Ultra Upgrades). */
  ultraPoints: number;
}

export interface LifetimeStats {
  totalCashEarned: number;
  totalGemsEarned: number;
  totalShardsEarned: number;
  totalCashSpent: number;
  totalGemsSpent: number;
  gemPayouts: number;
  /** Time spent with the game open and visible. */
  playTimeMs: number;
  /** Time credited through offline progress (after the cap). */
  offlineTimeMs: number;
  highestCash: number;
  totalRebirths: number;
  totalPrestiges: number;
  totalPrestigePoints: number;
  createdAt: number;
  saveCount: number;
}

export interface OwnedRune {
  level: number;
  /** XP toward the next level. */
  xp: number;
  /** Copies opened in total. Exact: bulk openings can pass Number.MAX_SAFE_INTEGER. */
  found: bigint;
}

export interface RuneState {
  /** Keyed by rune id (see config/runes.ts). */
  owned: Record<string, OwnedRune>;
  selectedCategory: string;
  autoOpen: boolean;
  /** Timestamp when the next opening is allowed (shared by manual and auto opening). */
  nextOpenAt: number;
  /** Runes opened in total (exact). */
  totalOpened: bigint;
  /** Highest Rune Bulk ever reached: Bulk Milestones read this, so they are never lost. */
  bestBulk: bigint;
}

/** One owned Pet or Artifact. Duplicates are separate instances. */
export interface ItemInstance {
  uid: number;
  /** Definition id (config/pets.ts or config/artifacts.ts). */
  id: string;
  locked: boolean;
}

export interface PetState {
  owned: ItemInstance[];
  /** uids of equipped Pets. */
  equipped: number[];
  /** Times each Pet was hatched (index and statistics). */
  hatched: Record<string, number>;
  totalHatched: number;
  /** Rarities deleted automatically right after hatching. */
  autoDelete: string[];
}

export interface ArtifactState {
  owned: ItemInstance[];
  equipped: { ring: number[]; necklace: number[] };
  /** Times each Artifact was obtained. */
  found: Record<string, number>;
}

export interface ShopState {
  /** Storage expansions bought. */
  storage: { pets: number; artifacts: number };
  cachesOpened: number;
}

export interface OwnedPassive {
  /** 1..PASSIVE_CONFIG.maxLevel; every duplicate adds a level. */
  level: number;
  /** Copies obtained in total (rolls and Expeditions). */
  found: number;
  /** Shard-equivalent progress toward the next level (duplicates add to it, Shards fill the rest). */
  progress: number;
}

export interface PassiveState {
  /** Keyed by Passive id (config/passives.ts). */
  owned: Record<string, OwnedPassive>;
  /** Ids of equipped Passives. */
  equipped: string[];
  autoRoll: boolean;
  /** Timestamp when Auto Roll may roll again. */
  nextRollAt: number;
  totalRolls: number;
}

/** Loot an Expedition has gathered since its last claim. */
export interface LootBag {
  /** Minutes of Cash income, converted at the moment of claiming. */
  cashMinutes: number;
  gems: number;
  shards: number;
  /** Artifact ids, granted on claim. */
  artifacts: string[];
  /** Passive ids, granted on claim. */
  passives: string[];
}

export interface ExpeditionRun {
  troopId: string;
  startedAt: number;
  /** Loot piles up for at most the max offline time after this moment. */
  claimedAt: number;
  nextRewardAt: number;
  /** Reward rolls since the last claim. */
  rolls: number;
  loot: LootBag;
}

export interface ExpeditionState {
  /** Running Expeditions keyed by difficulty id (config/expeditions.ts). */
  runs: Record<string, ExpeditionRun>;
  /** Troop levels keyed by troop id; a troop is owned when present. */
  troops: Record<string, number>;
  totalRolls: number;
  totalClaims: number;
}

/** One finished Prestige, kept for the personal leaderboards (Phase 7). */
export interface PrestigeRecord {
  /** Prestige number within its Ultra cycle (1 = first). */
  number: number;
  ultras: number;
  points: number;
  durationMs: number;
  at: number;
}

export interface AchievementState {
  /** Completion timestamps keyed by achievement id (config/achievements.ts). */
  done: Record<string, number>;
  /** Completed achievements the player has already looked at (drives the nav badge). */
  seen: number;
}

export interface Records {
  /** Top Prestiges by Prestige Points gained. */
  biggestPrestiges: PrestigeRecord[];
  /** Top Prestiges by shortest run time. */
  fastestPrestiges: PrestigeRecord[];
}

export interface GameState {
  version: number;
  currencies: Currencies;
  progression: Progression;
  gemTimer: {
    /** Progress toward the next payout, in ms of "gem time". */
    progressMs: number;
  };
  runes: RuneState;
  pets: PetState;
  artifacts: ArtifactState;
  shop: ShopState;
  passives: PassiveState;
  expeditions: ExpeditionState;
  /** Next id handed to a new Pet, Artifact or Passive instance. */
  nextUid: number;
  /** Upgrade Tree levels, keyed by node id (see config/upgrades.ts). */
  upgrades: Record<string, number>;
  /** Prestige Perk levels, keyed by perk id (see config/prestige.ts). */
  perks: Record<string, number>;
  /** Ultra Upgrade levels, keyed by upgrade id (see config/prestige.ts). */
  ultraUpgrades: Record<string, number>;
  achievements: AchievementState;
  records: Records;
  /** Feature flags granted by upgrades and milestones (e.g. "secretRunes"). */
  unlocks: string[];
  stats: LifetimeStats;
  settings: Settings;
  /** Timestamp of the last simulated moment. Offline progress is measured from here. */
  lastTick: number;
  /** Timestamp of the last successful write to storage (0 = never). */
  lastSaved: number;
}

export const DEFAULT_SETTINGS: Settings = {
  muted: false,
  masterVolume: 0.6,
  sfxVolume: 0.8,
  musicVolume: 0.35,
  uiSounds: true,
  numberFormat: 'suffix',
  reducedMotion: false,
  floatingText: true,
  runePopups: true,
  bulkResults: 'combined',
};

export function createInitialState(now: number = Date.now()): GameState {
  return {
    version: SAVE_CONFIG.version,
    currencies: {
      cash: ECONOMY.cash.starting,
      gems: ECONOMY.gems.starting,
      passiveShards: ECONOMY.passiveShards.starting,
    },
    progression: { rebirths: 0, prestiges: 0, ultraPrestiges: 0, bestRebirths: 0, bestPrestiges: 0, prestigePoints: 0, prestigeEarned: 0, prestigeCash: 0, prestigeTimeMs: 0, autoRebirth: false, autoPrestige: false, ultraPoints: 0 },
    gemTimer: { progressMs: 0 },
    runes: { owned: {}, selectedCategory: 'basic', autoOpen: false, nextOpenAt: 0, totalOpened: 0n, bestBulk: 1n },
    unlocks: [],
    pets: { owned: [], equipped: [], hatched: {}, totalHatched: 0, autoDelete: [] },
    artifacts: { owned: [], equipped: { ring: [], necklace: [] }, found: {} },
    shop: { storage: { pets: 0, artifacts: 0 }, cachesOpened: 0 },
    passives: { owned: {}, equipped: [], autoRoll: false, nextRollAt: 0, totalRolls: 0 },
    expeditions: { runs: {}, troops: {}, totalRolls: 0, totalClaims: 0 },
    nextUid: 1,
    upgrades: {},
    perks: {},
    ultraUpgrades: {},
    achievements: { done: {}, seen: 0 },
    records: { biggestPrestiges: [], fastestPrestiges: [] },
    stats: {
      totalCashEarned: 0,
      totalGemsEarned: 0,
      totalShardsEarned: 0,
      totalCashSpent: 0,
      totalGemsSpent: 0,
      gemPayouts: 0,
      playTimeMs: 0,
      offlineTimeMs: 0,
      highestCash: ECONOMY.cash.starting,
      totalRebirths: 0,
      totalPrestiges: 0,
      totalPrestigePoints: 0,
      createdAt: now,
      saveCount: 0,
    },
    settings: { ...DEFAULT_SETTINGS },
    lastTick: now,
    lastSaved: 0,
  };
}
