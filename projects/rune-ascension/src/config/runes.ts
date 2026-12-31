import type { Rarity } from '../data/rarities';
import type { FeatureFlag } from './upgrades';
import type { MultiplierStat } from '../systems/multipliers';
import { EXPANSION_RUNES } from './runeExpansions';

/**
 * Rune balancing: categories, prices, odds, multipliers and XP curves.
 *
 * Every rune has one or more stat lines. A stat line's value at level L is
 *   base + perLevel * (min(L, maxLevel) - 1)
 * Most lines multiply ("x3 Rune Bulk") and every Rune's "x" lines multiply together;
 * flat lines ("+5 Rune Bulk", see `add`) add up first. Rarer Runes have more and stronger lines.
 * and the rune's max level is the highest maxLevel among its lines, so lines
 * can show [MAX] individually before the whole rune reaches MAX LEVEL.
 *
 * Odds: the first rune of a category is its "base" rune and receives whatever
 * chance is left over. Every other rune has a 1-in-N chance, multiplied by
 * Rune Luck (see RUNE_CONFIG for the caps).
 */

export type RuneCategoryId = 'basic' | 'advanced' | 'cosmic' | 'hacker' | 'celestial' | 'divine' | 'secret' | 'abyss' | 'aether';

export interface RuneStatDef {
  stat: MultiplierStat;
  base: number;
  perLevel: number;
  maxLevel: number;
  /**
   * Flat line ("+5 Rune Bulk"): adds to the stat's base of 1 instead of multiplying.
   * All flat lines of a stat add up first, then every "x" line multiplies the result. Rune Clone only has flat lines.
   */
  add?: boolean;
}

export interface RuneDef {
  id: string;
  name: string;
  /** Runic character drawn on the rune badge. */
  glyph: string;
  rarity: Rarity;
  /** Base 1-in-N chance. Ignored for the category's first (base) rune. */
  oneIn: number;
  stats: RuneStatDef[];
  /** Rune Expansions (Upgrade Tree) that must all be owned before this Rune can drop. */
  expansions?: string[];
}

export type CategoryRequirement =
  | { type: 'lifetimeCash'; amount: number }
  | { type: 'rebirths'; amount: number }
  | { type: 'prestiges'; amount: number }
  | { type: 'ultras'; amount: number }
  | { type: 'flag'; flag: FeatureFlag; label: string };

export interface RuneCategoryDef {
  id: RuneCategoryId;
  name: string;
  description: string;
  color: string;
  color2: string;
  glyph: string;
  /** Cash per rune opened. */
  cost: number;
  /** XP needed for level 2 of a common rune; scaled by rarity below. */
  xpBase: number;
  /** XP requirement growth per level. */
  xpGrowth: number;
  requirement: CategoryRequirement | null;
  runes: RuneDef[];
}

export const RUNE_CONFIG = {
  /** Time between openings before Rune Speed. Applies to manual and auto opening. */
  baseOpenCooldownMs: 1000,
  /** Fastest possible: Rune Speed can bring the 1 s cooldown down to 0.001 s (x1000), never lower. */
  minOpenCooldownMs: 1,
  /** Runes opened per click before Rune Bulk. */
  baseBulk: 1,
  /** Luck can never push a single non-base rune above this chance. */
  maxBoostedChance: 0.5,
  /** The base rune always keeps at least this chance. */
  minBaseChance: 0.05,
  /** XP requirement multiplier per rarity: rarer runes drop less often, so they need less XP. */
  rarityXpFactor: {
    common: 1,
    uncommon: 0.7,
    rare: 0.4,
    epic: 0.22,
    legendary: 0.13,
    mythic: 0.08,
    secret: 0.05,
  } satisfies Record<Rarity, number>,
  /** Levels past lateLevelStart cost extra, more for each level (see xpRequired), so high levels slow down. */
  lateLevelStart: 10,
  lateLevelGrowth: 1.1,
  lateLevelScale: 6,
} as const;

const s = (stat: MultiplierStat, base: number, perLevel: number, maxLevel: number): RuneStatDef => ({ stat, base, perLevel, maxLevel });
/** A flat "+N" line. */
const a = (stat: MultiplierStat, base: number, perLevel: number, maxLevel: number): RuneStatDef => ({ stat, base, perLevel, maxLevel, add: true });

const BASE_CATEGORIES: RuneCategoryDef[] = [
  {
    id: 'basic',
    name: 'Basic',
    description: 'Humble stones carved by apprentice runesmiths. Cheap, common and the start of every collection.',
    color: '#94a3b8',
    color2: '#5eead4',
    glyph: 'ᚠ',
    cost: 10,
    xpBase: 4,
    xpGrowth: 1.45,
    requirement: null,
    runes: [
      { id: 'ember', name: 'Ember', glyph: 'ᚲ', rarity: 'common', oneIn: 1, stats: [s('cash', 1.1, 0.05, 25), a('runeBulk', 1, 0.167, 25)] },
      { id: 'pebble', name: 'Pebble', glyph: 'ᛟ', rarity: 'uncommon', oneIn: 4, stats: [s('cash', 1.15, 0.08, 25), s('gems', 1.05, 0.02, 15), a('runeBulk', 1.6, 0.267, 25)] },
      { id: 'spark', name: 'Spark', glyph: 'ᚨ', rarity: 'uncommon', oneIn: 10, stats: [s('gems', 1.1, 0.02, 25), a('runeBulk', 1.6, 0.221, 30), s('runeLuck', 1, 0.0000588, 30)] },
      { id: 'pollen', name: 'Pollen', glyph: 'ᛚ', rarity: 'uncommon', oneIn: 15, stats: [s('gems', 1.1, 0.02, 30), a('runeBulk', 1.6, 0.221, 30), s('runeLuck', 1, 0.0000588, 30)] },
      { id: 'breeze', name: 'Breeze', glyph: 'ᚹ', rarity: 'rare', oneIn: 30, stats: [s('cash', 1.25, 0.1, 25), s('runeSpeed', 1, 0.00051, 20), s('runeLuck', 1, 0.000244, 15)] },
      { id: 'rill', name: 'Rill', glyph: 'ᚱ', rarity: 'rare', oneIn: 95, stats: [s('gems', 1.2, 0.04, 20), a('runeBulk', 2.4, 0.331, 30), s('runeXp', 1, 0.000391, 30)] },
      { id: 'tide', name: 'Tide', glyph: 'ᛚ', rarity: 'epic', oneIn: 300, stats: [s('gems', 1.2, 0.04, 20), s('runeXp', 1, 0.00163, 15), s('gemSpeed', 1.03, 0.005, 20), s('runeBulk', 1.02, 0.0516, 20)] },
      { id: 'bramble', name: 'Bramble', glyph: 'ᛒ', rarity: 'epic', oneIn: 950, stats: [s('gems', 1.1, 0.02, 30), s('runeBulk', 1.02, 0.0408, 25), s('rebirthGain', 1, 0.000887, 25), s('gemSpeed', 1.03, 0.005, 25)] },
      { id: 'cairn', name: 'Cairn', glyph: 'ᚳ', rarity: 'epic', oneIn: 1690, stats: [s('gems', 1.1, 0.02, 35), s('runeBulk', 1.02, 0.0288, 35), s('rebirthGain', 1, 0.000626, 35), s('gemSpeed', 1.03, 0.005, 35)] },
      { id: 'thorn', name: 'Thorn', glyph: 'ᚦ', rarity: 'legendary', oneIn: 3000, stats: [s('cash', 1.6, 0.2, 30), s('runeLuck', 1, 0.000632, 20), s('runeXp', 1, 0.00212, 20), s('gems', 1.05, 0.01, 20), s('runeBulk', 1.04, 0.0676, 30)] },
      { id: 'beacon', name: 'Beacon', glyph: 'ᛠ', rarity: 'legendary', oneIn: 9485, stats: [s('gems', 1.1, 0.02, 35), s('runeBulk', 1.04, 0.0576, 35), s('runeLuck', 1, 0.000353, 35), s('runeXp', 1, 0.00118, 35), s('rebirthGain', 1, 0.0011, 35)] },
      { id: 'glimmer', name: 'Glimmer', glyph: 'ᛊ', rarity: 'mythic', oneIn: 30_000, stats: [s('cash', 2, 0.5, 30), s('gemSpeed', 1.05, 0.01, 20), s('runeLuck', 1, 0.000861, 25), s('runeBulk', 1.08, 0.206, 20), s('runeXp', 1.01, 0.0025, 25), s('rebirthGain', 1.01, 0.0019, 30), a('runeClone', 1, 0, 30)] },
    ],
  },
  {
    id: 'advanced',
    name: 'Advanced',
    description: 'Polished runes humming with focused power. Some of them let you open several at once.',
    color: '#c084fc',
    color2: '#f472b6',
    glyph: 'ᚨ',
    cost: 400,
    xpBase: 50,
    xpGrowth: 1.5,
    requirement: { type: 'lifetimeCash', amount: 5_000 },
    runes: [
      { id: 'quartz', name: 'Quartz', glyph: 'ᛁ', rarity: 'common', oneIn: 1, stats: [s('cash', 1.3, 0.1, 30), a('runeBulk', 1.25, 0.172, 30)] },
      { id: 'sigil', name: 'Sigil', glyph: 'ᛗ', rarity: 'uncommon', oneIn: 5, stats: [s('gems', 1.15, 0.05, 25), s('cash', 1.2, 0.05, 25), a('runeBulk', 2, 0.333, 25)] },
      { id: 'facet', name: 'Facet', glyph: 'ᛃ', rarity: 'uncommon', oneIn: 15, stats: [s('gems', 1.1, 0.02, 25), a('runeBulk', 2, 0.276, 30), s('runeLuck', 1, 0.000104, 30)] },
      { id: 'gauge', name: 'Gauge', glyph: 'ᚴ', rarity: 'uncommon', oneIn: 25, stats: [s('gems', 1.1, 0.02, 30), a('runeBulk', 2, 0.276, 30), s('runeLuck', 1, 0.000104, 30)] },
      { id: 'ward', name: 'Ward', glyph: 'ᛉ', rarity: 'rare', oneIn: 38, stats: [s('cash', 1.5, 0.2, 30), a('runeBulk', 3, 0.667, 19), s('runeSpeed', 1, 0.000649, 20)] },
      { id: 'lattice', name: 'Lattice', glyph: 'ᛝ', rarity: 'rare', oneIn: 120, stats: [s('gems', 1.08, 0.02, 20), a('runeBulk', 3, 0.353, 35), s('runeXp', 1, 0.000801, 35)] },
      { id: 'echo', name: 'Echo', glyph: 'ᛖ', rarity: 'epic', oneIn: 380, stats: [s('runeXp', 1.01, 0.00238, 20), s('runeSpeed', 1, 0.00131, 20), s('gems', 1.08, 0.02, 20), s('runeBulk', 1.02, 0.0582, 20)] },
      { id: 'bastion', name: 'Bastion', glyph: 'ᛞ', rarity: 'epic', oneIn: 1235, stats: [s('gems', 1.1, 0.02, 40), s('runeBulk', 1.02, 0.046, 25), s('rebirthGain', 1, 0.00174, 25), s('gemSpeed', 1.03, 0.005, 25)] },
      { id: 'rampart', name: 'Rampart', glyph: 'ᛔ', rarity: 'epic', oneIn: 2225, stats: [s('gems', 1.1, 0.02, 45), s('runeBulk', 1.02, 0.0251, 45), s('rebirthGain', 1, 0.000948, 45), s('gemSpeed', 1.03, 0.005, 45)] },
      { id: 'rift', name: 'Rift', glyph: 'ᛈ', rarity: 'legendary', oneIn: 4000, stats: [s('cash', 3, 0.5, 40), s('gemSpeed', 1.1, 0.01, 20), s('runeLuck', 1, 0.000892, 25), s('expeditionRewards', 1.1, 0.02, 25), s('runeBulk', 1.04, 0.0567, 40)] },
      { id: 'vector', name: 'Vector', glyph: 'ᚡ', rarity: 'legendary', oneIn: 13_855, stats: [s('gems', 1.1, 0.02, 45), s('runeBulk', 1.04, 0.0502, 45), s('runeLuck', 1, 0.000486, 45), s('runeXp', 1.01, 0.00202, 45), s('rebirthGain', 1.01, 0.00146, 45)] },
      { id: 'paragon', name: 'Paragon', glyph: 'ᛞ', rarity: 'mythic', oneIn: 48_000, stats: [s('cash', 5, 1, 40), s('runeLuck', 1, 0.00195, 20), s('gems', 1.15, 0.02, 30), s('runeXp', 1.02, 0.00646, 25), s('runeBulk', 1.09, 0.232, 20), s('rebirthGain', 1.01, 0.00309, 40), a('runeClone', 1, 0, 40)] },
    ],
  },
  {
    id: 'cosmic',
    name: 'Cosmic Prism',
    description: 'Shards of starlight split through a prism. They bend luck itself.',
    color: '#22d3ee',
    color2: '#e879f9',
    glyph: 'ᛜ',
    cost: 40_000,
    xpBase: 5_000,
    xpGrowth: 1.55,
    requirement: { type: 'lifetimeCash', amount: 2_500_000 },
    runes: [
      { id: 'nebula', name: 'Nebula', glyph: 'ᚾ', rarity: 'common', oneIn: 1, stats: [s('cash', 1.5, 0.1, 40), a('runeBulk', 1.5, 0.154, 40)] },
      { id: 'pulsar', name: 'Pulsar', glyph: 'ᛃ', rarity: 'uncommon', oneIn: 6, stats: [s('gems', 1.2, 0.03, 30), s('cash', 1.3, 0.05, 30), a('runeBulk', 2.4, 0.331, 30)] },
      { id: 'orbit', name: 'Orbit', glyph: 'ᛜ', rarity: 'uncommon', oneIn: 20, stats: [s('gems', 1.1, 0.02, 30), a('runeBulk', 2.4, 0.282, 35), s('runeLuck', 1, 0.0000834, 35)] },
      { id: 'aster', name: 'Aster', glyph: 'ᛥ', rarity: 'uncommon', oneIn: 35, stats: [s('gems', 1.1, 0.02, 35), a('runeBulk', 2.4, 0.282, 35), s('runeLuck', 1, 0.0000834, 35)] },
      { id: 'quasar', name: 'Quasar', glyph: 'ᛇ', rarity: 'rare', oneIn: 60, stats: [s('cash', 2, 0.15, 30), s('runeLuck', 1, 0.000237, 25), s('runeXp', 1, 0.00162, 20)] },
      { id: 'corona', name: 'Corona', glyph: 'ᛇ', rarity: 'rare', oneIn: 195, stats: [s('gems', 1.15, 0.03, 35), a('runeBulk', 3.6, 0.424, 35), s('runeXp', 1, 0.000906, 35)] },
      { id: 'spectra', name: 'Spectra', glyph: 'ᛒ', rarity: 'epic', oneIn: 630, stats: [s('runeBulk', 1.02, 0.0615, 21), s('expeditionRewards', 1.2, 0.05, 20), s('cash', 1.5, 0.1, 21), s('runeLuck', 1, 0.00057, 21)] },
      { id: 'starwell', name: 'Starwell', glyph: 'ᛉ', rarity: 'epic', oneIn: 2245, stats: [s('gems', 1.1, 0.02, 21), s('runeBulk', 1.02, 0.0492, 26), s('rebirthGain', 1.01, 0.00163, 26), s('gemSpeed', 1.03, 0.005, 26)] },
      { id: 'parallax', name: 'Parallax', glyph: 'ᚵ', rarity: 'epic', oneIn: 4240, stats: [s('gems', 1.1, 0.02, 26), s('runeBulk', 1.02, 0.0492, 26), s('rebirthGain', 1.01, 0.00163, 26), s('gemSpeed', 1.03, 0.005, 26)] },
      { id: 'prismheart', name: 'Prismheart', glyph: 'ᛝ', rarity: 'legendary', oneIn: 8000, stats: [s('cash', 5, 1, 50), s('gems', 1.2, 0.02, 30), s('runeSpeed', 1, 0.00121, 25), s('runeLuck', 1, 0.000834, 25), s('runeBulk', 1.05, 0.05, 50)] },
      { id: 'redshift', name: 'Redshift', glyph: 'ᛕ', rarity: 'legendary', oneIn: 26_835, stats: [s('gems', 1.1, 0.02, 55), s('runeBulk', 1.05, 0.0454, 55), s('runeLuck', 1, 0.000371, 55), s('runeXp', 1.01, 0.00189, 55), s('rebirthGain', 1.01, 0.00149, 55)] },
      { id: 'singularity', name: 'Singularity', glyph: 'ᛟ', rarity: 'mythic', oneIn: 90_000, stats: [s('cash', 12, 3, 50), s('runeSpeed', 1.01, 0.00168, 25), s('gems', 1.2, 0.03, 30), s('runeLuck', 1, 0.00119, 30), s('expeditionSpeed', 1.1, 0.01, 25), s('runeBulk', 1.1, 0.1, 50), a('runeClone', 1, 0, 50)] },
    ],
  },
  {
    id: 'hacker',
    name: 'Hacker',
    description: 'Runes etched in glowing code. Tamper with the machine and it pays you back.',
    color: '#4ade80',
    color2: '#a3e635',
    glyph: 'ᛃ',
    cost: 50_000_000,
    xpBase: 200_000,
    xpGrowth: 1.6,
    requirement: { type: 'lifetimeCash', amount: 5e12 },
    runes: [
      { id: 'bitflip', name: 'Bitflip', glyph: 'ᛏ', rarity: 'common', oneIn: 1, stats: [s('cash', 2.63, 0.102, 50), a('runeBulk', 1.75, 0.143, 50)] },
      { id: 'packet', name: 'Packet', glyph: 'ᚱ', rarity: 'uncommon', oneIn: 8, stats: [s('gems', 1.2, 0.025, 30), s('expeditionSpeed', 1.05, 0.01, 20), a('runeBulk', 2.8, 0.386, 30)] },
      { id: 'socket', name: 'Socket', glyph: 'ᛈ', rarity: 'uncommon', oneIn: 25, stats: [s('gems', 1.1, 0.02, 50), a('runeBulk', 2.8, 0.329, 35), s('runeLuck', 1, 0.0000801, 50)] },
      { id: 'cache', name: 'Cache', glyph: 'ᚥ', rarity: 'uncommon', oneIn: 45, stats: [s('gems', 1.1, 0.02, 55), a('runeBulk', 2.8, 0.207, 55), s('runeLuck', 1, 0.0000726, 55)] },
      { id: 'firewall', name: 'Firewall', glyph: 'ᚺ', rarity: 'rare', oneIn: 75, stats: [s('cash', 3.98, 0.154, 50), s('runeXp', 1, 0.00139, 20), s('gemSpeed', 1.05, 0.01, 20)] },
      { id: 'daemon', name: 'Daemon', glyph: 'ᛏ', rarity: 'rare', oneIn: 275, stats: [s('gems', 1.15, 0.03, 55), a('runeBulk', 4.2, 0.311, 55), s('runeXp', 1, 0.000488, 55)] },
      { id: 'overclock', name: 'Overclock', glyph: 'ᛋ', rarity: 'epic', oneIn: 1000, stats: [s('runeSpeed', 1, 0.00106, 25), s('runeBulk', 1.03, 0.0673, 21), s('cash', 1.93, 0.0873, 25), s('runeLuck', 1, 0.000658, 25)] },
      { id: 'proxy', name: 'Proxy', glyph: 'ᛗ', rarity: 'epic', oneIn: 3465, stats: [s('gems', 1.1, 0.02, 25), s('runeBulk', 1.03, 0.0464, 30), s('rebirthGain', 1.01, 0.00213, 30), s('gemSpeed', 1.03, 0.005, 30)] },
      { id: 'exploit', name: 'Exploit', glyph: 'ᛑ', rarity: 'epic', oneIn: 6450, stats: [s('gems', 1.1, 0.02, 30), s('runeBulk', 1.03, 0.0464, 30), s('rebirthGain', 1.01, 0.00213, 30), s('gemSpeed', 1.03, 0.005, 30)] },
      { id: 'zeroday', name: 'Zero Day', glyph: 'ᛪ', rarity: 'legendary', oneIn: 12_000, stats: [s('cash', 10.5, 0.641, 60), s('runeLuck', 1, 0.00116, 25), s('gems', 1.15, 0.02, 30), s('expeditionRewards', 1.15, 0.03, 25), s('runeBulk', 1.05, 0.0458, 60)] },
      { id: 'backdoor', name: 'Backdoor', glyph: 'ᚧ', rarity: 'legendary', oneIn: 42_425, stats: [s('gems', 1.1, 0.02, 65), s('runeBulk', 1.05, 0.0422, 65), s('runeLuck', 1, 0.000434, 65), s('runeXp', 1.01, 0.00133, 65), s('rebirthGain', 1.01, 0.00186, 65)] },
      { id: 'mainframe', name: 'Mainframe', glyph: 'ᛯ', rarity: 'mythic', oneIn: 150_000, stats: [s('cash', 24, 1.47, 60), s('gems', 1.3, 0.03, 30), s('runeXp', 1.02, 0.00514, 30), s('runeSpeed', 1.01, 0.00285, 25), s('runeLuck', 1, 0.00166, 30), s('runeBulk', 1.11, 0.0914, 60), a('runeClone', 1, 0, 60)] },
    ],
  },
  {
    id: 'celestial',
    name: 'Celestial',
    description: 'Fragments of the sky above the sky. Only the reborn can reach them.',
    color: '#fde68a',
    color2: '#7dd3fc',
    glyph: 'ᛉ',
    cost: 5e10,
    xpBase: 2e7,
    xpGrowth: 1.65,
    requirement: { type: 'rebirths', amount: 100 },
    runes: [
      { id: 'halo', name: 'Halo', glyph: 'ᛟ', rarity: 'common', oneIn: 1, stats: [s('cash', 3.31, 0.0655, 60), a('runeBulk', 2, 0.136, 60)] },
      { id: 'comet', name: 'Comet', glyph: 'ᚳ', rarity: 'uncommon', oneIn: 10, stats: [s('gems', 1.25, 0.025, 40), s('gemSpeed', 1.1, 0.01, 25), a('runeBulk', 3.2, 0.328, 40)] },
      { id: 'dawn', name: 'Dawn', glyph: 'ᛖ', rarity: 'uncommon', oneIn: 30, stats: [s('gems', 1.1, 0.02, 60), a('runeBulk', 3.2, 0.291, 45), s('runeLuck', 1, 0.0000857, 60)] },
      { id: 'zephyr', name: 'Zephyr', glyph: 'ᛙ', rarity: 'uncommon', oneIn: 50, stats: [s('gems', 1.1, 0.02, 65), a('runeBulk', 3.2, 0.2, 65), s('runeLuck', 1, 0.000079, 65)] },
      { id: 'aurora', name: 'Aurora', glyph: 'ᚫ', rarity: 'rare', oneIn: 90, stats: [s('cash', 4.78, 0.0945, 60), s('expeditionRewards', 1.3, 0.05, 25), s('runeLuck', 1, 0.000423, 25)] },
      { id: 'nimbus', name: 'Nimbus', glyph: 'ᚷ', rarity: 'rare', oneIn: 340, stats: [s('gems', 1.15, 0.03, 65), a('runeBulk', 4.8, 0.3, 65), s('runeXp', 1, 0.000504, 65)] },
      { id: 'zenith', name: 'Zenith', glyph: 'ᛡ', rarity: 'epic', oneIn: 1300, stats: [s('runeLuck', 1, 0.000703, 30), s('runeBulk', 1.03, 0.0612, 25), s('cash', 2.51, 0.0627, 30), s('rebirthGain', 1.01, 0.00189, 30)] },
      { id: 'halcyon', name: 'Halcyon', glyph: 'ᚺ', rarity: 'epic', oneIn: 4560, stats: [s('gems', 1.1, 0.02, 30), s('runeBulk', 1.03, 0.0432, 35), s('rebirthGain', 1.01, 0.00161, 35), s('gemSpeed', 1.03, 0.005, 35)] },
      { id: 'vesper', name: 'Vesper', glyph: 'ᚨ', rarity: 'epic', oneIn: 8540, stats: [s('gems', 1.1, 0.02, 35), s('runeBulk', 1.03, 0.0432, 35), s('rebirthGain', 1.01, 0.00161, 35), s('gemSpeed', 1.03, 0.005, 35)] },
      { id: 'seraph', name: 'Seraph', glyph: 'ᛠ', rarity: 'legendary', oneIn: 16_000, stats: [s('cash', 12, 0.327, 75), s('gems', 1.4, 0.03, 40), s('runeXp', 1.01, 0.00371, 30), s('gemSpeed', 1.1, 0.01, 30), s('runeBulk', 1.06, 0.0397, 75)] },
      { id: 'solace', name: 'Solace', glyph: 'ᛟ', rarity: 'legendary', oneIn: 61_970, stats: [s('gems', 1.1, 0.02, 80), s('runeBulk', 1.06, 0.0372, 80), s('runeLuck', 1, 0.000455, 80), s('runeXp', 1.01, 0.00136, 80), s('rebirthGain', 1.01, 0.00135, 80)] },
      { id: 'eclipse', name: 'Eclipse', glyph: 'ᛥ', rarity: 'mythic', oneIn: 240_000, stats: [s('cash', 30.2, 0.822, 75), s('runeXp', 1.02, 0.00655, 30), s('gems', 1.4, 0.04, 40), s('runeLuck', 1.01, 0.00181, 30), s('expeditionSpeed', 1.15, 0.02, 25), s('runeBulk', 1.12, 0.0795, 75), a('runeClone', 1, 0, 75)] },
    ],
  },
  {
    id: 'divine',
    name: 'Divine',
    description: 'Runes sworn to the old gods. Granted only to those who have Prestiged.',
    color: '#fbbf24',
    color2: '#fb7185',
    glyph: 'ᛞ',
    cost: 1e15,
    xpBase: 1e8,
    xpGrowth: 1.7,
    requirement: { type: 'prestiges', amount: 1 },
    runes: [
      { id: 'grace', name: 'Grace', glyph: 'ᚷ', rarity: 'rare', oneIn: 1, stats: [s('cash', 1.28, 0.0813, 75), s('gems', 1.2, 0.02, 40), a('runeBulk', 5.4, 0.292, 75)] },
      { id: 'hymn', name: 'Hymn', glyph: 'ᛡ', rarity: 'rare', oneIn: 5, stats: [s('gems', 1.2, 0.02, 40), a('runeBulk', 5.4, 0.273, 80), s('runeXp', 1, 0.00017, 80)] },
      { id: 'oath', name: 'Oath', glyph: 'ᛦ', rarity: 'epic', oneIn: 30, stats: [s('gems', 1.4, 0.03, 40), s('expeditionSpeed', 1.2, 0.02, 25), s('cash', 1.52, 0.062, 40), s('runeBulk', 1.03, 0.0409, 40)] },
      { id: 'psalm', name: 'Psalm', glyph: 'ᚾ', rarity: 'epic', oneIn: 100, stats: [s('cash', 1.52, 0.062, 40), s('runeBulk', 1.03, 0.0362, 45), s('rebirthGain', 1, 0.000639, 45), s('gemSpeed', 1.03, 0.005, 45)] },
      { id: 'relic', name: 'Relic', glyph: 'ᚸ', rarity: 'legendary', oneIn: 320, stats: [s('cash', 1.52, 0.108, 75), s('runeSpeed', 1, 0.000682, 30), s('runeLuck', 1, 0.000661, 30), s('runeBulk', 1.06, 0.0431, 75), s('rebirthGain', 1, 0.000672, 75)] },
      { id: 'vigil', name: 'Vigil', glyph: 'ᛁ', rarity: 'legendary', oneIn: 1160, stats: [s('cash', 1.52, 0.108, 75), s('runeBulk', 1.06, 0.0404, 80), s('runeLuck', 1, 0.000243, 80), s('runeXp', 1, 0.000605, 80), s('rebirthGain', 1, 0.000629, 80)] },
      { id: 'canticle', name: 'Canticle', glyph: 'ᛢ', rarity: 'legendary', oneIn: 2205, stats: [s('cash', 1.52, 0.108, 75), s('runeBulk', 1.06, 0.0404, 80), s('runeLuck', 1, 0.000243, 80), s('runeXp', 1, 0.000605, 80), s('rebirthGain', 1, 0.000629, 80)] },
      { id: 'covenant', name: 'Covenant', glyph: 'ᛢ', rarity: 'mythic', oneIn: 4200, stats: [s('runeLuck', 1, 0.00114, 30), s('runeXp', 1.01, 0.00253, 30), s('gems', 1.3, 0.03, 30), s('runeBulk', 1.13, 0.255, 26), s('rebirthGain', 1.01, 0.00265, 30), s('runeSpeed', 1, 0.00118, 30)] },
      { id: 'ascendant', name: 'Ascendant', glyph: 'ᛣ', rarity: 'mythic', oneIn: 36_000, stats: [s('cash', 1.93, 0.427, 90), s('gems', 1.6, 0.04, 50), s('runeXp', 1.01, 0.00188, 40), s('gemSpeed', 1.15, 0.01, 40), s('expeditionRewards', 1.3, 0.05, 40), s('runeBulk', 1.13, 0.0716, 90)] },
      { id: 'exalt', name: 'Exalt', glyph: 'ᛣ', rarity: 'mythic', oneIn: 131_455, stats: [s('cash', 1.93, 0.427, 90), s('runeBulk', 1.13, 0.0678, 95), s('runeLuck', 1, 0.000352, 95), s('runeXp', 1.01, 0.00078, 95), s('rebirthGain', 1.01, 0.000816, 95), s('runeSpeed', 1, 0.000363, 95)] },
      { id: 'genesis', name: 'Genesis', glyph: 'ᛤ', rarity: 'secret', oneIn: 480_000, stats: [s('cash', 2.63, 0.799, 100), s('runeBulk', 1.36, 0.701, 26), s('gems', 1.8, 0.04, 50), s('runeLuck', 1.01, 0.00117, 40), s('runeXp', 1.01, 0.0034, 40), s('runeSpeed', 1.01, 0.0019, 26), a('runeClone', 1, 0, 100)] },
    ],
  },
  {
    id: 'secret',
    name: 'Secret',
    description: 'Nobody remembers carving these. Their altar only answers to a hidden upgrade.',
    color: '#f0abfc',
    color2: '#818cf8',
    glyph: 'ᛇ',
    cost: 1e20,
    xpBase: 1e10,
    xpGrowth: 1.75,
    requirement: { type: 'flag', flag: 'secretRunes', label: 'Found on a hidden branch of the Upgrade Tree' },
    runes: [
      { id: 'whisper', name: 'Whisper', glyph: 'ᚢ', rarity: 'epic', oneIn: 1, stats: [s('cash', 1.52, 0.0959, 100), s('runeLuck', 1, 0.00018, 50), s('runeBulk', 1.03, 0.0174, 100), s('rebirthGain', 1, 0.00033, 100)] },
      { id: 'hush', name: 'Hush', glyph: 'ᚤ', rarity: 'epic', oneIn: 10, stats: [s('cash', 1.52, 0.0959, 100), s('runeBulk', 1.03, 0.0165, 105), s('rebirthGain', 1, 0.000314, 105), s('gemSpeed', 1.03, 0.005, 105)] },
      { id: 'veil', name: 'Veil', glyph: 'ᚬ', rarity: 'legendary', oneIn: 60, stats: [s('gems', 1.8, 0.04, 50), s('gemSpeed', 1.2, 0.01, 40), s('cash', 1.93, 0.075, 50), s('runeBulk', 1.07, 0.07, 50), s('runeLuck', 1, 0.000316, 50)] },
      { id: 'rumor', name: 'Rumor', glyph: 'ᛅ', rarity: 'legendary', oneIn: 190, stats: [s('cash', 1.93, 0.075, 50), s('runeBulk', 1.07, 0.0635, 55), s('runeLuck', 1, 0.000287, 55), s('runeXp', 1.01, 0.000798, 55), s('rebirthGain', 1.01, 0.000885, 55)] },
      { id: 'enigma', name: 'Enigma', glyph: 'ᚭ', rarity: 'mythic', oneIn: 600, stats: [s('cash', 1.93, 0.191, 100), s('runeLuck', 1, 0.000685, 40), s('runeXp', 1.01, 0.00212, 40), s('runeBulk', 1.14, 0.0693, 100), s('rebirthGain', 1.01, 0.00092, 100), s('runeSpeed', 1.01, 0.000489, 100)] },
      { id: 'lacuna', name: 'Lacuna', glyph: 'ᛋ', rarity: 'mythic', oneIn: 2190, stats: [s('cash', 1.93, 0.191, 100), s('runeBulk', 1.14, 0.066, 105), s('runeLuck', 1, 0.000257, 105), s('runeXp', 1.01, 0.000796, 105), s('rebirthGain', 1.01, 0.000876, 105), s('runeSpeed', 1.01, 0.000465, 105)] },
      { id: 'riddle', name: 'Riddle', glyph: 'ᛦ', rarity: 'mythic', oneIn: 4185, stats: [s('cash', 1.93, 0.191, 100), s('runeBulk', 1.14, 0.066, 105), s('runeLuck', 1, 0.000257, 105), s('runeXp', 1.01, 0.000796, 105), s('rebirthGain', 1.01, 0.000876, 105), s('runeSpeed', 1.01, 0.000465, 105)] },
      { id: 'paradox', name: 'Paradox', glyph: 'ᚮ', rarity: 'secret', oneIn: 8000, stats: [s('runeBulk', 1.39, 0.629, 31), s('runeSpeed', 1.01, 0.00223, 41), s('gems', 1.8, 0.04, 40), s('expeditionSpeed', 1.3, 0.02, 40), s('runeLuck', 1, 0.00112, 41), s('rebirthGain', 1.02, 0.00385, 41)] },
      { id: 'oblivion', name: 'Oblivion', glyph: 'ᚯ', rarity: 'secret', oneIn: 80_000, stats: [s('cash', 2.63, 0.582, 120), s('expeditionRewards', 3, 0.1, 40), s('gems', 2, 0.05, 50), s('runeLuck', 1, 0.00115, 40), s('gemSpeed', 1.2, 0.01, 50), s('runeBulk', 1.39, 0.158, 120)] },
      { id: 'nullmark', name: 'Nullmark', glyph: 'ᛧ', rarity: 'secret', oneIn: 252_980, stats: [s('cash', 2.63, 0.582, 120), s('runeBulk', 1.39, 0.152, 125), s('runeLuck', 1, 0.000362, 125), s('runeXp', 1.02, 0.00112, 125), s('rebirthGain', 1.02, 0.00124, 125), s('runeSpeed', 1.01, 0.000719, 125)] },
      { id: 'unnamed', name: 'The Unnamed', glyph: 'ᚰ', rarity: 'secret', oneIn: 800_000, stats: [s('cash', 3.98, 1.23, 150), s('gems', 2, 0.06, 50), s('runeXp', 1.02, 0.00357, 40), s('runeLuck', 1, 0.00115, 40), s('runeBulk', 1.39, 0.629, 31), s('expeditionSpeed', 1.4, 0.02, 40), a('runeClone', 1, 0, 150)] },
    ],
  },
  {
    id: 'abyss',
    name: 'Abyss',
    description: 'Runes dredged from the bottom of the world. Only an Ultra Prestige reaches this deep.',
    color: '#38bdf8',
    color2: '#1e3a8a',
    glyph: 'ᛜ',
    cost: 1e30,
    xpBase: 1e14,
    xpGrowth: 1.8,
    requirement: { type: 'ultras', amount: 1 },
    runes: [
      { id: 'silt', name: 'Silt', glyph: 'ᚠ', rarity: 'rare', oneIn: 1, stats: [s('cash', 2, 0.1, 120), s('gems', 1.5, 0.03, 80), a('runeBulk', 6.6, 0.222, 120)] },
      { id: 'murk', name: 'Murk', glyph: 'ᚢ', rarity: 'epic', oneIn: 40, stats: [s('gems', 1.8, 0.04, 80), s('runeBulk', 1.04, 0.0206, 90), s('cash', 2, 0.1, 120), s('runeLuck', 1, 0.000232, 120)] },
      { id: 'undertow', name: 'Undertow', glyph: 'ᚦ', rarity: 'epic', oneIn: 150, stats: [s('cash', 2, 0.1, 120), s('runeBulk', 1.04, 0.0195, 95), s('rebirthGain', 1.01, 0.000871, 95), s('gemSpeed', 1.1, 0.01, 60)] },
      { id: 'trench', name: 'Trench', glyph: 'ᚨ', rarity: 'legendary', oneIn: 600, stats: [s('cash', 2.5, 0.15, 120), s('runeBulk', 1.07, 0.0372, 100), s('runeLuck', 1, 0.000493, 100), s('runeXp', 1.01, 0.00125, 100), s('rebirthGain', 1.02, 0.00123, 120)] },
      { id: 'kraken', name: 'Kraken', glyph: 'ᚱ', rarity: 'legendary', oneIn: 2500, stats: [s('cash', 2.5, 0.15, 120), s('runeBulk', 1.07, 0.0372, 100), s('rebirthGain', 1.02, 0.00148, 100), s('runeSpeed', 1, 0.000487, 100), s('gems', 1.8, 0.04, 80)] },
      { id: 'maw', name: 'The Maw', glyph: 'ᚲ', rarity: 'mythic', oneIn: 12_000, stats: [s('cash', 3, 0.25, 140), s('runeBulk', 1.15, 0.0674, 110), s('runeLuck', 1.01, 0.00069, 110), s('runeXp', 1.02, 0.00202, 110), s('rebirthGain', 1.03, 0.00249, 110), s('runeSpeed', 1.01, 0.000533, 140)] },
      { id: 'leviathan', name: 'Leviathan', glyph: 'ᚷ', rarity: 'mythic', oneIn: 80_000, stats: [s('cash', 3, 0.25, 140), s('runeBulk', 1.15, 0.0618, 120), s('gems', 2, 0.05, 80), s('runeXp', 1.02, 0.00185, 120), s('expeditionRewards', 2, 0.05, 60), s('runeLuck', 1.01, 0.000541, 140)] },
      { id: 'abyssal_eye', name: 'Abyssal Eye', glyph: 'ᚹ', rarity: 'secret', oneIn: 600_000, stats: [s('cash', 4, 0.4, 160), s('runeBulk', 1.41, 0.157, 130), s('runeLuck', 1.01, 0.00105, 130), s('runeXp', 1.04, 0.00304, 130), s('rebirthGain', 1.06, 0.00381, 130), s('runeSpeed', 1.01, 0.00104, 130), a('runeClone', 1, 0, 160)] },
    ],
  },
  {
    id: 'aether',
    name: 'Aether',
    description: 'Weightless runes that drift above the sky. They answer only to three Ultra Prestiges.',
    color: '#fde68a',
    color2: '#c084fc',
    glyph: 'ᛞ',
    cost: 1e40,
    xpBase: 1e16,
    xpGrowth: 1.85,
    requirement: { type: 'ultras', amount: 3 },
    runes: [
      { id: 'mote', name: 'Mote', glyph: 'ᚺ', rarity: 'rare', oneIn: 1, stats: [s('cash', 2.5, 0.12, 140), s('gems', 1.8, 0.04, 90), a('runeBulk', 7.2, 0.207, 140)] },
      { id: 'drift', name: 'Drift', glyph: 'ᚾ', rarity: 'epic', oneIn: 40, stats: [s('gems', 2, 0.05, 90), s('runeBulk', 1.04, 0.0198, 100), s('cash', 2.5, 0.12, 140), s('runeLuck', 1, 0.000215, 140)] },
      { id: 'gleam', name: 'Gleam', glyph: 'ᛁ', rarity: 'epic', oneIn: 160, stats: [s('cash', 2.5, 0.12, 140), s('runeBulk', 1.04, 0.0188, 105), s('rebirthGain', 1.01, 0.000876, 105), s('gemSpeed', 1.15, 0.01, 70)] },
      { id: 'ether', name: 'Ether', glyph: 'ᛃ', rarity: 'legendary', oneIn: 700, stats: [s('cash', 3, 0.18, 140), s('runeBulk', 1.08, 0.036, 110), s('runeLuck', 1.01, 0.000394, 110), s('runeXp', 1.02, 0.00121, 110), s('rebirthGain', 1.02, 0.00118, 140)] },
      { id: 'skyforge', name: 'Skyforge', glyph: 'ᛇ', rarity: 'legendary', oneIn: 3000, stats: [s('cash', 3, 0.18, 140), s('runeBulk', 1.08, 0.036, 110), s('rebirthGain', 1.02, 0.0015, 110), s('runeSpeed', 1, 0.000453, 110), s('gems', 2, 0.05, 90)] },
      { id: 'starsong', name: 'Starsong', glyph: 'ᛈ', rarity: 'mythic', oneIn: 15_000, stats: [s('cash', 3.5, 0.3, 160), s('runeBulk', 1.16, 0.0659, 120), s('runeLuck', 1.01, 0.000693, 120), s('runeXp', 1.03, 0.00205, 120), s('rebirthGain', 1.03, 0.00256, 120), s('runeSpeed', 1.01, 0.000478, 160)] },
      { id: 'ascension', name: 'Ascension', glyph: 'ᛉ', rarity: 'mythic', oneIn: 100_000, stats: [s('cash', 3.5, 0.3, 160), s('runeBulk', 1.16, 0.0608, 130), s('gems', 2.2, 0.05, 90), s('runeXp', 1.03, 0.00189, 130), s('expeditionSpeed', 1.5, 0.02, 60), s('runeLuck', 1.01, 0.000519, 160)] },
      { id: 'aetherheart', name: 'Aetherheart', glyph: 'ᛊ', rarity: 'secret', oneIn: 1_000_000, stats: [s('cash', 5, 0.5, 180), s('runeBulk', 1.44, 0.155, 140), s('runeLuck', 1.02, 0.000999, 140), s('runeXp', 1.05, 0.00322, 140), s('rebirthGain', 1.06, 0.00402, 140), s('runeSpeed', 1.01, 0.000989, 140), a('runeClone', 1, 0, 180)] },
    ],
  },
];

/** Every category with its Expansion Runes appended (see config/runeExpansions.ts). */
export const RUNE_CATEGORIES: RuneCategoryDef[] = BASE_CATEGORIES.map((c) => ({ ...c, runes: [...c.runes, ...EXPANSION_RUNES[c.id]] }));

export const CATEGORY_BY_ID = Object.fromEntries(RUNE_CATEGORIES.map((c) => [c.id, c])) as Record<RuneCategoryId, RuneCategoryDef>;

export const RUNE_BY_ID: Record<string, RuneDef & { category: RuneCategoryId }> = Object.fromEntries(
  RUNE_CATEGORIES.flatMap((c) => c.runes.map((r) => [r.id, { ...r, category: c.id }])),
);

export const TOTAL_RUNES = Object.keys(RUNE_BY_ID).length;

export function isRuneCategoryId(value: string): value is RuneCategoryId {
  return value in CATEGORY_BY_ID;
}
