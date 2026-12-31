import { ACHIEVEMENT_BY_ID, ACHIEVEMENT_CONFIG, ACHIEVEMENTS, achievementGems, type AchievementDef, type AchievementMetric } from '../config/achievements';
import { PET_BY_ID } from '../config/pets';
import { CATEGORY_BY_ID, RUNE_BY_ID } from '../config/runes';
import { grant } from './currency';
import { RUNE_EXPANSIONS } from '../config/runeExpansions';
import { approxNumber } from '../utils/bigNum';
import { runeMaxLevel } from './runeBonuses';
import type { AchievementState, GameState, PrestigeRecord, Records } from './state';

export type AchievementMetrics = Record<AchievementMetric, number>;

const sum = (values: Record<string, number>) => Object.values(values).reduce((a, v) => a + v, 0);

/** Every metric achievements watch, computed in one pass over the state. */
export function getAchievementMetrics(state: GameState): AchievementMetrics {
  const owned = state.runes.owned;
  let maxedRunes = 0;
  for (const [id, rune] of Object.entries(owned)) {
    const def = RUNE_BY_ID[id];
    // The normal max level, so Ultra Prestige bonuses never move the goalposts.
    if (def && rune.level >= runeMaxLevel(def)) maxedRunes += 1;
  }
  let mythicPets = 0;
  for (const [id, n] of Object.entries(state.pets.hatched)) {
    const rarity = PET_BY_ID[id]?.rarity;
    if (rarity === 'mythic' || rarity === 'secret') mythicPets += n;
  }
  return {
    cashEarned: state.stats.totalCashEarned,
    gemsEarned: state.stats.totalGemsEarned,
    runesOpened: approxNumber(state.runes.totalOpened),
    bestBulk: approxNumber(state.runes.bestBulk),
    expansions: RUNE_EXPANSIONS.filter((e) => (state.upgrades[e.id] ?? 0) > 0).length,
    runesDiscovered: Object.keys(owned).filter((id) => id in RUNE_BY_ID).length,
    secretRunes: CATEGORY_BY_ID.secret.runes.filter((r) => r.id in owned).length,
    maxedRunes,
    rebirths: state.stats.totalRebirths,
    prestiges: state.stats.totalPrestiges,
    ultras: state.progression.ultraPrestiges,
    prestigePoints: state.stats.totalPrestigePoints,
    upgradeLevels: sum(state.upgrades),
    perkLevels: sum(state.perks),
    petsHatched: state.pets.totalHatched,
    petTypes: Object.keys(state.pets.hatched).filter((id) => id in PET_BY_ID).length,
    mythicPets,
    artifactTypes: Object.keys(state.artifacts.found).length,
    passiveTypes: Object.keys(state.passives.owned).length,
    passiveRolls: state.passives.totalRolls,
    expeditionClaims: state.expeditions.totalClaims,
    troopLevels: sum(state.expeditions.troops),
    playTime: state.stats.playTimeMs,
  };
}

export interface AchievementProgress {
  value: number;
  /** 0..1 toward the goal. */
  ratio: number;
  done: boolean;
  doneAt?: number;
}

export function getAchievementProgress(state: GameState, def: AchievementDef, metrics: AchievementMetrics): AchievementProgress {
  const doneAt = state.achievements.done[def.id];
  const value = metrics[def.metric];
  if (doneAt) return { value, ratio: 1, done: true, doneAt };
  // Huge goals (Cash) fill on a log scale, so the bar moves while you play.
  const ratio = def.goal >= 1e6 && value > 1 ? Math.log10(value) / Math.log10(def.goal) : value / def.goal;
  return { value, ratio: Math.min(1, Math.max(0, ratio)), done: false };
}

export function getCompletedCount(state: GameState): number {
  return Object.keys(state.achievements.done).length;
}

/** Achievements completed since the player last opened the Achievements page. */
export function getUnseenAchievements(state: GameState): number {
  return Math.max(0, getCompletedCount(state) - state.achievements.seen);
}

export function markAchievementsSeen(state: GameState): GameState {
  const count = getCompletedCount(state);
  if (state.achievements.seen === count) return state;
  return { ...state, achievements: { ...state.achievements, seen: count } };
}

/** Permanent bonus: +2% Cash per completed achievement. */
export function achievementContribution(state: GameState) {
  const n = getCompletedCount(state);
  return n > 0 ? { cash: 1 + ACHIEVEMENT_CONFIG.cashPerAchievement * n } : {};
}

export interface AchievementCheck {
  state: GameState;
  unlocked: AchievementDef[];
  gems: number;
}

/** Completes every achievement whose goal is reached and pays its Gems. */
export function checkAchievements(state: GameState, now: number): AchievementCheck {
  let metrics: AchievementMetrics | null = null;
  const unlocked: AchievementDef[] = [];
  for (const def of ACHIEVEMENTS) {
    if (state.achievements.done[def.id]) continue;
    metrics ??= getAchievementMetrics(state);
    if (metrics[def.metric] >= def.goal) unlocked.push(def);
  }
  if (unlocked.length === 0) return { state, unlocked, gems: 0 };
  const done = { ...state.achievements.done };
  let gems = 0;
  for (const def of unlocked) {
    done[def.id] = now;
    gems += achievementGems(def);
  }
  const next = grant({ ...state, achievements: { ...state.achievements, done } }, 'gems', gems);
  return { state: next, unlocked, gems };
}

/** Keeps only known achievements with valid timestamps. */
export function sanitizeAchievements(raw: unknown): AchievementState {
  const out: AchievementState = { done: {}, seen: 0 };
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  if (r.done && typeof r.done === 'object') {
    for (const [id, at] of Object.entries(r.done as Record<string, unknown>)) {
      if (id in ACHIEVEMENT_BY_ID && typeof at === 'number' && Number.isFinite(at) && at > 0) out.done[id] = at;
    }
  }
  const seen = typeof r.seen === 'number' && Number.isFinite(r.seen) ? Math.floor(r.seen) : 0;
  out.seen = Math.min(Object.keys(out.done).length, Math.max(0, seen));
  return out;
}

// ---------- Personal leaderboards ----------

export const RECORD_LIMIT = 5;

function insertRecord(list: PrestigeRecord[], entry: PrestigeRecord, better: (a: PrestigeRecord, b: PrestigeRecord) => number): PrestigeRecord[] {
  return [...list, entry].sort(better).slice(0, RECORD_LIMIT);
}

/** Adds a finished Prestige to the personal leaderboards. */
export function recordPrestige(records: Records, entry: PrestigeRecord): Records {
  return {
    biggestPrestiges: insertRecord(records.biggestPrestiges, entry, (a, b) => b.points - a.points || a.at - b.at),
    fastestPrestiges: insertRecord(records.fastestPrestiges, entry, (a, b) => a.durationMs - b.durationMs || a.at - b.at),
  };
}

export function sanitizeRecords(raw: unknown): Records {
  const out: Records = { biggestPrestiges: [], fastestPrestiges: [] };
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  const valid = (e: unknown): e is PrestigeRecord => {
    if (!e || typeof e !== 'object') return false;
    const x = e as Record<string, unknown>;
    return ['number', 'ultras', 'points', 'durationMs', 'at'].every((k) => typeof x[k] === 'number' && Number.isFinite(x[k] as number) && (x[k] as number) >= 0);
  };
  for (const key of ['biggestPrestiges', 'fastestPrestiges'] as const) {
    const list = Array.isArray(r[key]) ? (r[key] as unknown[]).filter(valid) : [];
    out[key] = list.slice(0, RECORD_LIMIT).map(({ number, ultras, points, durationMs, at }) => ({ number, ultras, points, durationMs, at }));
  }
  return out;
}
