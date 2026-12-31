import { CATEGORY_BY_ID, RUNE_BY_ID, RUNE_CONFIG, type RuneDef, type RuneStatDef } from '../config/runes';
import type { Contribution, MultiplierStat } from './multipliers';
import { getRuneLevelBonus } from './prestigeEffects';
import type { GameState, OwnedRune } from './state';
import { bigMax, parseBig } from '../utils/bigNum';

/**
 * Low-level rune maths shared by the rune system, the multiplier table and
 * the save loader. Kept free of other system imports to avoid cycles.
 */

/** Highest level of a Rune; `bonus` extra levels come from Ultra Prestiges and Ascendant Carving. */
export function runeMaxLevel(def: RuneDef, bonus = 0): number {
  return Math.max(...def.stats.map((line) => line.maxLevel)) + bonus;
}

/** Max level of one stat line, including the level bonus. */
export function lineMaxLevel(line: RuneStatDef, bonus = 0): number {
  return line.maxLevel + bonus;
}

/** Value of one stat line at a given rune level (levels past the line's cap don't add more). */
export function statValueAt(line: RuneStatDef, level: number, bonus = 0): number {
  const effective = Math.min(Math.max(level, 1), line.maxLevel + bonus);
  return line.base + line.perLevel * (effective - 1);
}

/**
 * XP needed to go from `level` to `level + 1`. Past lateLevelStart the cost climbs faster and faster:
 * an extra lateLevelGrowth ^ (d * d / lateLevelScale), d = levels past the start (level 30: x45, level 50: x4e6).
 */
export function xpRequired(runeId: string, level: number): number {
  const def = RUNE_BY_ID[runeId];
  const category = CATEGORY_BY_ID[def.category];
  const factor = RUNE_CONFIG.rarityXpFactor[def.rarity];
  const d = Math.max(0, level - RUNE_CONFIG.lateLevelStart);
  const late = Math.pow(RUNE_CONFIG.lateLevelGrowth, (d * d) / RUNE_CONFIG.lateLevelScale);
  return Math.max(1, Math.ceil(category.xpBase * factor * Math.pow(category.xpGrowth, level - 1) * late));
}

/** One stat's total from Runes, split into its flat and multiplying parts. */
export interface RuneStatTotal {
  /** Sum of every "+N" line. */
  flat: number;
  /** Product of every "xN" line. */
  mult: number;
  /** (1 + flat) x mult: what the Runes multiply this stat by. */
  total: number;
}

/**
 * Totals of every Rune stat over the owned Runes. Flat lines ("+5 Rune Bulk") add to the
 * stat's base of 1 first; then every "x" line of every Rune multiplies it. Each line stops
 * at its max level, so the totals are bounded even though Runes are never reset.
 */
export function runeStatTotals(state: GameState): Partial<Record<MultiplierStat, RuneStatTotal>> {
  const out: Partial<Record<MultiplierStat, RuneStatTotal>> = {};
  const bonus = getRuneLevelBonus(state);
  for (const [id, owned] of Object.entries(state.runes.owned)) {
    const def = RUNE_BY_ID[id];
    if (!def) continue;
    for (const line of def.stats) {
      const value = statValueAt(line, owned.level, bonus);
      const entry = out[line.stat] ?? { flat: 0, mult: 1, total: 1 };
      if (line.add) entry.flat += value;
      else entry.mult *= value;
      entry.total = (1 + entry.flat) * entry.mult;
      out[line.stat] = entry;
    }
  }
  return out;
}

/** Multiplier contribution of every owned Rune (see runeStatTotals). */
export function runeContribution(state: GameState): Contribution {
  const out: Contribution = {};
  for (const [stat, entry] of Object.entries(runeStatTotals(state))) out[stat as MultiplierStat] = entry.total;
  return out;
}

/** Validates the owned-rune map from a save: unknown ids are dropped, numbers clamped. */
export function sanitizeOwnedRunes(raw: unknown, bonus = 0): Record<string, OwnedRune> {
  const out: Record<string, OwnedRune> = {};
  if (typeof raw !== 'object' || raw === null) return out;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    const def = RUNE_BY_ID[id];
    if (!def || typeof value !== 'object' || value === null) continue;
    const entry = value as Record<string, unknown>;
    const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
    const max = runeMaxLevel(def, bonus);
    const level = Math.min(max, Math.max(1, Math.floor(num(entry.level, 1))));
    out[id] = {
      level,
      xp: level >= max ? 0 : Math.max(0, num(entry.xp, 0)),
      found: bigMax(1n, parseBig(entry.found, 1n)),
    };
  }
  return out;
}
