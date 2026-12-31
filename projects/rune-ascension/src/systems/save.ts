import { sanitizeAchievements, sanitizeRecords } from './achievements';
import { SAVE_CONFIG } from '../config/economy';
import { isRuneCategoryId } from '../config/runes';
import { sanitizeOwnedRunes } from './runeBonuses';
import { sanitizeUpgrades } from './upgradeEffects';
import { getRuneLevelBonus, hasAutoPrestige, hasAutoRebirth, sanitizePerks, sanitizeUltraUpgrades } from './prestigeEffects';
import { ARTIFACT_BY_ID } from '../config/artifacts';
import { PET_BY_ID } from '../config/pets';
import { STORAGE_UPGRADES } from '../config/shop';
import { RARITIES } from '../data/rarities';
import { getArtifactSlots, getPetSlots, sanitizeCounts, sanitizeEquipped, sanitizeInstances } from './equipment';
import { DIFFICULTIES } from '../config/expeditions';
import { PASSIVE_BY_ID } from '../config/passives';
import { TROOP_BY_ID, TROOP_CONFIG } from '../config/troops';
import { emptyLoot } from './expeditions';
import { canAutoRoll, getPassiveSlots, sanitizePassives } from './passives';
import { getTroopSlots } from './troops';
import { bigintReplacer, parseBig } from '../utils/bigNum';
import { BULK_RESULTS_MODES, createInitialState, NUMBER_FORMATS, type ExpeditionRun, type GameState, type LootBag } from './state';

/**
 * Save system: localStorage persistence, versioned migrations, validation,
 * and the export / import string format.
 *
 * Loading never trusts the stored data: it is merged field by field onto a
 * fresh default state, so missing or corrupt values fall back to defaults
 * and new fields added in later phases appear automatically.
 */

export class SaveError extends Error {}

type RawSave = Record<string, unknown>;

/** version -> function upgrading a save from that version to version + 1. */
const MIGRATIONS: Record<number, (raw: RawSave) => RawSave> = {
  // v1 -> v2 (Rune Expansion update): Rune counts became exact big integers (saved as strings),
  // and Passives got rarity-based max levels instead of a flat 10. Old Passive levels are
  // rescaled in sanitizePassives (it reads legacyMaxLevel) so every Passive keeps its strength.
  1: (raw) => {
    const runes = isRecord(raw.runes) ? { ...raw.runes } : {};
    const asText = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? String(Math.max(0, Math.floor(v))) : v);
    runes.totalOpened = asText(runes.totalOpened);
    if (isRecord(runes.owned)) {
      runes.owned = Object.fromEntries(Object.entries(runes.owned).map(([id, r]) => [id, isRecord(r) ? { ...r, found: asText(r.found) } : r]));
    }
    const passives = isRecord(raw.passives) ? { ...raw.passives, legacyMaxLevel: 10 } : raw.passives;
    return { ...raw, runes, passives };
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Recursively copies `raw` onto `defaults`, keeping only values of the right type. */
function mergeOnto<T>(defaults: T, raw: unknown): T {
  if (Array.isArray(defaults)) return (Array.isArray(raw) ? raw : defaults) as T;
  if (isRecord(defaults)) {
    if (!isRecord(raw)) return defaults;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(defaults)) {
      out[key] = mergeOnto((defaults as Record<string, unknown>)[key], raw[key]);
    }
    return out as T;
  }
  if (typeof defaults === 'bigint') return parseBig(raw, defaults) as T;
  if (typeof defaults === 'number') return (typeof raw === 'number' && Number.isFinite(raw) ? raw : defaults) as T;
  if (typeof defaults === 'boolean') return (typeof raw === 'boolean' ? raw : defaults) as T;
  if (typeof defaults === 'string') return (typeof raw === 'string' ? raw : defaults) as T;
  return defaults;
}

function migrate(raw: RawSave): RawSave {
  let version = typeof raw.version === 'number' ? raw.version : 1;
  if (version > SAVE_CONFIG.version) {
    throw new SaveError('This save was made by a newer version of the game.');
  }
  let current = raw;
  while (version < SAVE_CONFIG.version) {
    const step = MIGRATIONS[version];
    if (step) current = step(current);
    version += 1;
  }
  return { ...current, version };
}

/** Turns any parsed object into a valid GameState. */
export function normalizeState(raw: unknown, now: number = Date.now()): GameState {
  if (!isRecord(raw)) throw new SaveError('Save data is not an object.');
  const migrated = migrate(raw);
  const state = mergeOnto(createInitialState(now), migrated);

  // Invariants that type checks alone cannot guarantee.
  const nonNegative = (v: number) => Math.max(0, v);
  state.currencies = {
    cash: nonNegative(state.currencies.cash),
    gems: nonNegative(state.currencies.gems),
    passiveShards: nonNegative(state.currencies.passiveShards),
  };
  const whole = (v: number) => Math.floor(nonNegative(v));
  const p = state.progression;
  state.progression = {
    // Rebirth, Prestige and Ultra counts grow smoothly (1, 1.1, 1.2 ...): not rounded.
    rebirths: nonNegative(p.rebirths),
    prestiges: nonNegative(p.prestiges),
    ultraPrestiges: nonNegative(p.ultraPrestiges),
    // Saves from before Phase 6 have no best counts: the current ones are the best so far.
    bestRebirths: Math.max(nonNegative(p.bestRebirths), nonNegative(p.rebirths)),
    bestPrestiges: Math.max(nonNegative(p.bestPrestiges), nonNegative(p.prestiges)),
    prestigePoints: whole(p.prestigePoints),
    prestigeEarned: Math.max(whole(p.prestigeEarned), whole(p.prestigePoints)),
    prestigeCash: nonNegative(p.prestigeCash),
    prestigeTimeMs: nonNegative(p.prestigeTimeMs),
    autoRebirth: p.autoRebirth,
    autoPrestige: p.autoPrestige,
    ultraPoints: nonNegative(p.ultraPoints),
  };
  // Upgrades and Perks first: Rune max levels and slots depend on them.
  state.upgrades = sanitizeUpgrades(migrated.upgrades);
  state.perks = sanitizePerks(migrated.perks);
  state.ultraUpgrades = sanitizeUltraUpgrades(migrated.ultraUpgrades);
  state.achievements = sanitizeAchievements(migrated.achievements);
  state.records = sanitizeRecords(migrated.records);
  if (!hasAutoRebirth(state)) state.progression.autoRebirth = false;
  if (!hasAutoPrestige(state)) state.progression.autoPrestige = false;
  state.gemTimer = { progressMs: nonNegative(state.gemTimer.progressMs) };
  if (!NUMBER_FORMATS.includes(state.settings.numberFormat)) state.settings.numberFormat = 'suffix';
  if (!BULK_RESULTS_MODES.includes(state.settings.bulkResults)) state.settings.bulkResults = 'combined';

  // Keyed records and lists are not covered by mergeOnto's shape check: validate them here.
  const rawRunes = isRecord(migrated.runes) ? migrated.runes : {};
  state.runes = {
    ...state.runes,
    owned: sanitizeOwnedRunes(rawRunes.owned, getRuneLevelBonus(state)),
    selectedCategory: isRuneCategoryId(state.runes.selectedCategory) ? state.runes.selectedCategory : 'basic',
    totalOpened: state.runes.totalOpened,
    bestBulk: state.runes.bestBulk > 0n ? state.runes.bestBulk : 1n,
    // A cooldown far in the future can only come from a clock change: clear it.
    nextOpenAt: state.runes.nextOpenAt > now + 60_000 ? 0 : state.runes.nextOpenAt,
  };

  // Pets, Artifacts and the Shop (Phase 4).
  const rawPets = isRecord(migrated.pets) ? migrated.pets : {};
  const pets = sanitizeInstances(rawPets.owned, (id) => id in PET_BY_ID);
  const rawArtifacts = isRecord(migrated.artifacts) ? migrated.artifacts : {};
  const artifacts = sanitizeInstances(rawArtifacts.owned, (id) => id in ARTIFACT_BY_ID);
  const rawEquipped = isRecord(rawArtifacts.equipped) ? rawArtifacts.equipped : {};
  const rawShop = isRecord(migrated.shop) ? migrated.shop : {};
  const rawStorage = isRecord(rawShop.storage) ? rawShop.storage : {};
  const count = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0);
  state.shop = {
    storage: { pets: count(rawStorage.pets, STORAGE_UPGRADES.pets.max), artifacts: count(rawStorage.artifacts, STORAGE_UPGRADES.artifacts.max) },
    cachesOpened: count(rawShop.cachesOpened, Number.MAX_SAFE_INTEGER),
  };
  // Slots depend on upgrades, which were validated above.
  state.pets = {
    owned: pets,
    equipped: sanitizeEquipped(rawPets.equipped, pets, getPetSlots(state)),
    hatched: sanitizeCounts(rawPets.hatched, (id) => id in PET_BY_ID),
    totalHatched: count(rawPets.totalHatched, Number.MAX_SAFE_INTEGER),
    autoDelete: Array.isArray(rawPets.autoDelete) ? RARITIES.filter((r) => (rawPets.autoDelete as unknown[]).includes(r)) : [],
  };
  const isKind = (kind: 'ring' | 'necklace') => (item: { id: string }) => ARTIFACT_BY_ID[item.id]?.kind === kind;
  state.artifacts = {
    owned: artifacts,
    equipped: {
      ring: sanitizeEquipped(rawEquipped.ring, artifacts, getArtifactSlots(state, 'ring'), isKind('ring')),
      necklace: sanitizeEquipped(rawEquipped.necklace, artifacts, getArtifactSlots(state, 'necklace'), isKind('necklace')),
    },
    found: sanitizeCounts(rawArtifacts.found, (id) => id in ARTIFACT_BY_ID),
  };
  // Passives, Troops and Expeditions (Phase 5).
  const rawPassives = isRecord(migrated.passives) ? migrated.passives : {};
  state.passives = sanitizePassives(rawPassives, getPassiveSlots(state));
  if (!canAutoRoll(state)) state.passives.autoRoll = false;
  const rawExp = isRecord(migrated.expeditions) ? migrated.expeditions : {};
  const troops: Record<string, number> = {};
  if (isRecord(rawExp.troops)) {
    for (const [id, level] of Object.entries(rawExp.troops)) {
      const lvl = count(level, TROOP_CONFIG.maxLevel);
      if (id in TROOP_BY_ID && lvl > 0) troops[id] = lvl;
    }
  }
  state.expeditions = {
    troops,
    runs: sanitizeRuns(rawExp.runs, troops, getTroopSlots({ ...state, expeditions: { ...state.expeditions, troops } }), now),
    totalRolls: count(rawExp.totalRolls, Number.MAX_SAFE_INTEGER),
    totalClaims: count(rawExp.totalClaims, Number.MAX_SAFE_INTEGER),
  };
  const maxUid = Math.max(0, ...pets.map((p) => p.uid), ...artifacts.map((a) => a.uid));
  state.nextUid = Math.max(maxUid + 1, Math.floor(state.nextUid) || 1);
  state.unlocks = Array.isArray(migrated.unlocks) ? [...new Set(migrated.unlocks.filter((f): f is string => typeof f === 'string'))] : [];
  // Phase 2 saves earned Auto Open after 50 openings; it now comes from the Upgrade Tree.
  // Keep it for those players instead of taking it away.
  if (!('upgrades' in migrated) && state.runes.totalOpened >= 50n && !state.unlocks.includes('autoOpen')) {
    state.unlocks.push('autoOpen');
  }
  if (state.lastTick > now) state.lastTick = now;
  state.version = SAVE_CONFIG.version;
  return state;
}

// ---------- Export / import strings ----------

/** JSON for a state: bigints (Rune counts, best bulk) are written as decimal strings. */
export function stringifyState(state: GameState): string {
  return JSON.stringify(state, bigintReplacer);
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function fromBase64(encoded: string): string {
  const binary = atob(encoded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodeSave(state: GameState): string {
  return SAVE_CONFIG.exportPrefix + toBase64(stringifyState(state));
}

/** Accepts an exported save string (or raw JSON) and returns a valid state. */
export function decodeSave(text: string, now: number = Date.now()): GameState {
  const trimmed = text.trim();
  if (!trimmed) throw new SaveError('The save is empty.');
  let json: string;
  if (trimmed.startsWith(SAVE_CONFIG.exportPrefix)) {
    try {
      json = fromBase64(trimmed.slice(SAVE_CONFIG.exportPrefix.length));
    } catch {
      throw new SaveError('The save string is damaged or incomplete.');
    }
  } else if (trimmed.startsWith('{')) {
    json = trimmed;
  } else {
    throw new SaveError('This does not look like a Rune Ascension save.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new SaveError('The save data could not be read.');
  }
  return normalizeState(parsed, now);
}

// ---------- localStorage ----------

export function writeToStorage(state: GameState): boolean {
  try {
    const previous = localStorage.getItem(SAVE_CONFIG.storageKey);
    if (previous) localStorage.setItem(SAVE_CONFIG.backupKey, previous);
    localStorage.setItem(SAVE_CONFIG.storageKey, stringifyState(state));
    return true;
  } catch {
    return false;
  }
}

/** Loads the main save, falling back to the backup if the main one is corrupt. */
export function readFromStorage(now: number = Date.now()): GameState | null {
  for (const key of [SAVE_CONFIG.storageKey, SAVE_CONFIG.backupKey]) {
    try {
      const text = localStorage.getItem(key);
      if (text) return normalizeState(JSON.parse(text), now);
    } catch {
      // Try the next slot.
    }
  }
  return null;
}

export function clearStorage(): void {
  try {
    localStorage.removeItem(SAVE_CONFIG.storageKey);
    localStorage.removeItem(SAVE_CONFIG.backupKey);
  } catch {
    // Storage unavailable; nothing to clear.
  }
}

export function saveFileName(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;
  return `rune-ascension-save_${stamp}.txt`;
}

// ---------- Expedition runs ----------

function sanitizeLoot(raw: unknown): LootBag {
  const loot = emptyLoot();
  if (!isRecord(raw)) return loot;
  const amount = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
  loot.cashMinutes = amount(raw.cashMinutes);
  loot.gems = Math.floor(amount(raw.gems));
  loot.shards = Math.floor(amount(raw.shards));
  if (Array.isArray(raw.artifacts)) loot.artifacts = raw.artifacts.filter((id): id is string => typeof id === 'string' && id in ARTIFACT_BY_ID).slice(0, 100);
  if (Array.isArray(raw.passives)) loot.passives = raw.passives.filter((id): id is string => typeof id === 'string' && id in PASSIVE_BY_ID).slice(0, 100);
  return loot;
}

/** Keeps runs on known difficulties with owned, distinct troops, up to the slot count. */
function sanitizeRuns(raw: unknown, troops: Record<string, number>, slots: number, now: number): Record<string, ExpeditionRun> {
  const out: Record<string, ExpeditionRun> = {};
  if (!isRecord(raw)) return out;
  const used = new Set<string>();
  const time = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(v, now) : now);
  for (const d of DIFFICULTIES) {
    const run = raw[d.id];
    if (!isRecord(run) || Object.keys(out).length >= slots) continue;
    const troopId = run.troopId;
    if (typeof troopId !== 'string' || !troops[troopId] || used.has(troopId)) continue;
    used.add(troopId);
    const claimedAt = time(run.claimedAt);
    const next = typeof run.nextRewardAt === 'number' && Number.isFinite(run.nextRewardAt) ? run.nextRewardAt : claimedAt + d.intervalMs;
    out[d.id] = {
      troopId,
      startedAt: Math.min(time(run.startedAt), claimedAt),
      claimedAt,
      // A reward time far in the future can only come from a clock change.
      nextRewardAt: Math.min(next, now + d.intervalMs),
      rolls: typeof run.rolls === 'number' && Number.isFinite(run.rolls) ? Math.max(0, Math.floor(run.rolls)) : 0,
      loot: sanitizeLoot(run.loot),
    };
  }
  return out;
}
