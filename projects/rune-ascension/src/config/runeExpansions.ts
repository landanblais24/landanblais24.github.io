import type { MultiplierStat } from '../systems/multipliers';
import type { RuneCategoryId, RuneDef, RuneStatDef } from './runes';

/**
 * Rune Expansions: a Gem branch of the Upgrade Tree that adds more Runes to the
 * EXISTING categories (never new categories). Each expansion is a one-level
 * node with chained prerequisites; buying it puts its Runes into that
 * category's drop pool. Runes listing several expansions need all of them.
 *
 * Locked expansion Runes are still shown in the collection with what unlocks them.
 * "Ultimate" expansions add endgame Runes with extremely low chances and also
 * need a Rune Bulk milestone (minBulk), so they are found by huge bulk openings.
 */

export interface ExpansionDef {
  id: string;
  name: string;
  category: RuneCategoryId;
  /** Gems for the node. */
  cost: number;
  requires: string[];
  /** Grid position in the Upgrade Tree. */
  x: number;
  y: number;
  minRebirths?: number;
  minPrestiges?: number;
  /** Highest Rune Bulk ever reached. */
  minBulk?: bigint;
}

export const RUNE_EXPANSIONS: ExpansionDef[] = [
  { id: 'exp_basic_2', name: 'Basic Expansion II', category: 'basic', cost: 1_500, requires: ['auto_open'], x: 2, y: -3 },
  { id: 'exp_basic_3', name: 'Basic Expansion III', category: 'basic', cost: 25_000, requires: ['exp_basic_2'], x: 2, y: -4, minRebirths: 10 },
  { id: 'exp_basic_4', name: 'Basic Expansion IV', category: 'basic', cost: 1.5e6, requires: ['exp_basic_3'], x: 2, y: -5, minPrestiges: 1 },
  { id: 'exp_advanced_2', name: 'Advanced Expansion II', category: 'advanced', cost: 8_000, requires: ['exp_basic_2'], x: 3, y: -3 },
  { id: 'exp_advanced_3', name: 'Advanced Expansion III', category: 'advanced', cost: 400_000, requires: ['exp_advanced_2'], x: 3, y: -4, minRebirths: 1_000 },
  { id: 'exp_cosmic_2', name: 'Cosmic Expansion II', category: 'cosmic', cost: 60_000, requires: ['exp_advanced_2'], x: 4, y: -3 },
  { id: 'exp_cosmic_3', name: 'Cosmic Expansion III', category: 'cosmic', cost: 3e6, requires: ['exp_cosmic_2'], x: 4, y: -4, minPrestiges: 1 },
  { id: 'exp_hacker_2', name: 'Hacker Expansion II', category: 'hacker', cost: 300_000, requires: ['exp_cosmic_2'], x: 5, y: -3 },
  { id: 'exp_hacker_3', name: 'Hacker Expansion III', category: 'hacker', cost: 2e7, requires: ['exp_hacker_2'], x: 5, y: -4, minPrestiges: 2 },
  { id: 'exp_celestial_2', name: 'Celestial Expansion II', category: 'celestial', cost: 2e6, requires: ['exp_hacker_2'], x: 6, y: -3 },
  { id: 'exp_celestial_3', name: 'Celestial Expansion III', category: 'celestial', cost: 1e8, requires: ['exp_celestial_2'], x: 6, y: -4, minPrestiges: 3 },
  { id: 'exp_divine_2', name: 'Divine Expansion II', category: 'divine', cost: 2e7, requires: ['exp_celestial_2'], x: 7, y: -3 },
  { id: 'exp_divine_3', name: 'Divine Expansion III', category: 'divine', cost: 1e9, requires: ['exp_divine_2'], x: 7, y: -4, minPrestiges: 4 },
  { id: 'exp_secret_2', name: 'Secret Expansion II', category: 'secret', cost: 2e8, requires: ['exp_divine_2'], x: 8, y: -3 },
  { id: 'exp_secret_3', name: 'Secret Expansion III', category: 'secret', cost: 5e9, requires: ['exp_secret_2'], x: 8, y: -4 },
  {
    id: 'exp_ultimate_1', name: 'Ultimate Expansion I', category: 'cosmic', cost: 1e10,
    requires: ['exp_basic_4', 'exp_cosmic_3', 'exp_hacker_3'], x: 3, y: -6, minBulk: 10n ** 15n,
  },
  {
    id: 'exp_ultimate_2', name: 'Ultimate Expansion II', category: 'divine', cost: 1e12,
    requires: ['exp_ultimate_1', 'exp_celestial_3', 'exp_divine_3', 'exp_secret_3'], x: 6, y: -6, minBulk: 10n ** 21n,
  },
];

export const EXPANSION_BY_ID: Record<string, ExpansionDef> = Object.fromEntries(RUNE_EXPANSIONS.map((e) => [e.id, e]));

const s = (stat: MultiplierStat, base: number, perLevel: number, maxLevel: number): RuneStatDef => ({ stat, base, perLevel, maxLevel });
/** A flat "+N" line. */
const a = (stat: MultiplierStat, base: number, perLevel: number, maxLevel: number): RuneStatDef => ({ stat, base, perLevel, maxLevel, add: true });

/** Expansion Runes per category, appended after the category's original Runes. */
export const EXPANSION_RUNES: Record<RuneCategoryId, RuneDef[]> = {
  abyss: [],
  aether: [],
  basic: [
    { id: 'moss', name: 'Moss', glyph: 'ᛗ', rarity: 'uncommon', oneIn: 8, expansions: ['exp_basic_2'], stats: [s('runeXp', 1, 0.000297, 20), s('cash', 1.05, 0.01, 20), a('runeBulk', 1.6, 0.337, 20)] },
    { id: 'flint', name: 'Flint', glyph: 'ᚦ', rarity: 'rare', oneIn: 90, expansions: ['exp_basic_2'], stats: [a('runeBulk', 2.4, 0.505, 20), s('cash', 1.05, 0.01, 20), s('runeLuck', 1, 0.00018, 20)] },
    { id: 'amberwisp', name: 'Amberwisp', glyph: 'ᚨ', rarity: 'epic', oneIn: 1000, expansions: ['exp_basic_2'], stats: [s('runeLuck', 1, 0.000285, 25), s('gems', 1.05, 0.01, 20), s('runeBulk', 1.02, 0.0408, 25), s('rebirthGain', 1, 0.000887, 25)] },
    { id: 'gale', name: 'Gale', glyph: 'ᚱ', rarity: 'legendary', oneIn: 10_000, expansions: ['exp_basic_3'], stats: [s('runeSpeed', 1, 0.00143, 25), s('runeBulk', 1.04, 0.0817, 25), s('runeLuck', 1, 0.0005, 25), s('rebirthGain', 1, 0.00156, 25), s('runeXp', 1, 0.00168, 25)] },
    { id: 'lodestone', name: 'Lodestone', glyph: 'ᛚ', rarity: 'mythic', oneIn: 150_000, expansions: ['exp_basic_3'], stats: [s('cash', 1.2, 0.03, 30), s('runeBulk', 1.08, 0.135, 30), s('passiveLuck', 1.1, 0.01, 25), s('runeLuck', 1, 0.000713, 30), s('rebirthGain', 1.01, 0.0019, 30), s('runeXp', 1.01, 0.00207, 30)] },
    { id: 'hearthstone', name: 'Hearthstone', glyph: 'ᚺ', rarity: 'legendary', oneIn: 400_000, expansions: ['exp_basic_4'], stats: [s('gems', 1.2, 0.02, 30), s('passiveSpeed', 1.1, 0.01, 25), s('runeBulk', 1.04, 0.0676, 30), s('runeLuck', 1, 0.000414, 30), s('rebirthGain', 1, 0.00129, 30)] },
    { id: 'starseed', name: 'Starseed', glyph: 'ᛝ', rarity: 'secret', oneIn: 8_000_000, expansions: ['exp_basic_4'], stats: [s('runeBulk', 1.22, 0.276, 40), s('runeLuck', 1, 0.000889, 40), s('cash', 1.3, 0.04, 40), s('rebirthGain', 1.01, 0.00259, 40), s('runeXp', 1.01, 0.0028, 40), s('runeSpeed', 1.01, 0.00234, 40)] },
    { id: 'primordial', name: 'Primordial Spark', glyph: 'ᛃ', rarity: 'secret', oneIn: 8e15, expansions: ['exp_ultimate_1'], stats: [s('runeBulk', 21, 16.6, 60), s('cash', 2, 0.1, 60), s('runeLuck', 1.01, 0.0017, 60), s('rebirthGain', 1.04, 0.00592, 60), s('runeXp', 1.02, 0.00358, 60), s('runeSpeed', 1.01, 0.000686, 60), s('gems', 1.1, 0.0153, 60)] },
  ],
  advanced: [
    { id: 'glyphwork', name: 'Glyphwork', glyph: 'ᛈ', rarity: 'uncommon', oneIn: 10, expansions: ['exp_advanced_2'], stats: [s('runeXp', 1, 0.000712, 20), s('gems', 1.03, 0.005, 20), a('runeBulk', 2, 0.421, 20)] },
    { id: 'keystone', name: 'Keystone', glyph: 'ᚴ', rarity: 'rare', oneIn: 120, expansions: ['exp_advanced_2'], stats: [a('runeBulk', 3, 0.5, 25), s('runeSpeed', 1, 0.000649, 20), s('runeLuck', 1, 0.000253, 25)] },
    { id: 'mirage', name: 'Mirage', glyph: 'ᛙ', rarity: 'epic', oneIn: 1500, expansions: ['exp_advanced_2'], stats: [s('runeLuck', 1, 0.000507, 25), s('expeditionRewards', 1.1, 0.02, 20), s('runeBulk', 1.02, 0.046, 25), s('rebirthGain', 1, 0.00174, 25)] },
    { id: 'aegis', name: 'Aegis', glyph: 'ᛉ', rarity: 'legendary', oneIn: 20_000, expansions: ['exp_advanced_3'], stats: [s('cash', 1.15, 0.02, 30), s('passiveLuck', 1.1, 0.01, 25), s('runeBulk', 1.04, 0.0762, 30), s('runeLuck', 1, 0.000738, 30), s('rebirthGain', 1.01, 0.00221, 30)] },
    { id: 'cipherheart', name: 'Cipherheart', glyph: 'ᛥ', rarity: 'mythic', oneIn: 300_000, expansions: ['exp_advanced_3'], stats: [s('runeBulk', 1.09, 0.152, 30), s('runeXp', 1.02, 0.00535, 30), s('runeLuck', 1, 0.00127, 30), s('rebirthGain', 1.01, 0.00415, 30), s('runeSpeed', 1.01, 0.00229, 30), s('gems', 1.02, 0.00793, 30)] },
    { id: 'archon', name: 'Archon Seal', glyph: 'ᛯ', rarity: 'secret', oneIn: 2.4e17, expansions: ['exp_ultimate_1'], stats: [s('runeBulk', 21, 16.6, 60), s('gems', 2, 0.05, 60), s('passiveLuck', 1.5, 0.03, 50), s('runeLuck', 1.01, 0.0017, 60), s('rebirthGain', 1.04, 0.00592, 60), s('runeXp', 1.02, 0.00358, 60), s('runeSpeed', 1.01, 0.000686, 60)] },
  ],
  cosmic: [
    { id: 'stardust', name: 'Stardust', glyph: 'ᛪ', rarity: 'uncommon', oneIn: 12, expansions: ['exp_cosmic_2'], stats: [s('runeXp', 1, 0.000637, 25), a('runeBulk', 2.4, 0.4, 25), s('runeLuck', 1, 0.000118, 25)] },
    { id: 'nova', name: 'Nova', glyph: 'ᛡ', rarity: 'rare', oneIn: 150, expansions: ['exp_cosmic_2'], stats: [a('runeBulk', 3.6, 0.6, 25), s('cash', 1.05, 0.01, 25), s('runeLuck', 1, 0.000237, 25)] },
    { id: 'meteor', name: 'Meteor', glyph: 'ᛠ', rarity: 'epic', oneIn: 2000, expansions: ['exp_cosmic_2'], stats: [s('runeSpeed', 1, 0.000687, 25), s('runeLuck', 1, 0.000475, 25), s('runeBulk', 1.02, 0.0512, 25), s('rebirthGain', 1.01, 0.0017, 25)] },
    { id: 'pulsewave', name: 'Pulsewave', glyph: 'ᛲ', rarity: 'legendary', oneIn: 32_000, expansions: ['exp_cosmic_3'], stats: [s('runeBulk', 1.05, 0.0845, 30), s('gemSpeed', 1.05, 0.005, 25), s('runeLuck', 1, 0.00069, 30), s('rebirthGain', 1.01, 0.00277, 30), s('runeXp', 1.01, 0.00352, 30)] },
    { id: 'event_horizon', name: 'Event Horizon', glyph: 'ᛳ', rarity: 'mythic', oneIn: 480_000, expansions: ['exp_cosmic_3'], stats: [s('runeLuck', 1, 0.00102, 35), s('runeBulk', 1.1, 0.144, 35), s('cash', 1.2, 0.03, 35), s('rebirthGain', 1.02, 0.00412, 35), s('runeXp', 1.02, 0.00528, 35), s('runeSpeed', 1.01, 0.00118, 35)] },
    { id: 'big_bang', name: 'Big Bang', glyph: 'ᛴ', rarity: 'secret', oneIn: 4e18, expansions: ['exp_ultimate_1'], stats: [s('runeBulk', 21, 14.2, 70), s('runeLuck', 1.01, 0.0017, 60), s('cash', 2.5, 0.1, 60), s('rebirthGain', 1.04, 0.00507, 70), s('runeXp', 1.02, 0.00306, 70), s('runeSpeed', 1.01, 0.000587, 70), s('gems', 1.1, 0.013, 70)] },
  ],
  hacker: [
    { id: 'script', name: 'Script', glyph: 'ᛵ', rarity: 'uncommon', oneIn: 15, expansions: ['exp_hacker_2'], stats: [s('runeXp', 1, 0.000546, 25), s('runeSpeed', 1, 0.000332, 20), a('runeBulk', 2.8, 0.467, 25)] },
    { id: 'botnet', name: 'Botnet', glyph: 'ᛶ', rarity: 'rare', oneIn: 180, expansions: ['exp_hacker_2'], stats: [a('runeBulk', 4.2, 0.579, 30), s('runeLuck', 1, 0.000271, 30), s('rebirthGain', 1, 0.00122, 30)] },
    { id: 'rootkit', name: 'Rootkit', glyph: 'ᛷ', rarity: 'epic', oneIn: 2500, expansions: ['exp_hacker_2'], stats: [s('runeLuck', 1, 0.000544, 30), s('passiveSpeed', 1.05, 0.01, 25), s('runeBulk', 1.03, 0.0464, 30), s('rebirthGain', 1.01, 0.00213, 30)] },
    { id: 'kernel', name: 'Kernel Panic', glyph: 'ᛸ', rarity: 'legendary', oneIn: 48_000, expansions: ['exp_hacker_3'], stats: [s('runeBulk', 1.05, 0.0794, 35), s('expeditionSpeed', 1.05, 0.005, 25), s('runeLuck', 1, 0.000817, 35), s('rebirthGain', 1.01, 0.0035, 35), s('runeXp', 1.01, 0.00251, 35)] },
    { id: 'quantum', name: 'Quantum Core', glyph: 'ᚡ', rarity: 'mythic', oneIn: 720_000, expansions: ['exp_hacker_3'], stats: [s('runeBulk', 1.11, 0.138, 40), s('runeXp', 1.02, 0.00382, 40), s('cash', 1.25, 0.03, 40), s('runeLuck', 1, 0.00123, 40), s('rebirthGain', 1.02, 0.00541, 40), s('runeSpeed', 1.01, 0.00175, 40)] },
    { id: 'singularity_code', name: 'Singularity Code', glyph: 'ᚣ', rarity: 'secret', oneIn: 1.6e19, expansions: ['exp_ultimate_2'], stats: [s('runeBulk', 21, 12.4, 80), s('runeLuck', 1.01, 0.00146, 70), s('cash', 3, 0.15, 70), s('rebirthGain', 1.04, 0.00442, 80), s('runeXp', 1.02, 0.00267, 80), s('runeSpeed', 1.01, 0.000513, 80), s('gems', 1.1, 0.0114, 80)] },
  ],
  celestial: [
    { id: 'moonbeam', name: 'Moonbeam', glyph: 'ᚤ', rarity: 'uncommon', oneIn: 15, expansions: ['exp_celestial_2'], stats: [s('gems', 1.05, 0.01, 25), s('runeXp', 1, 0.000667, 25), a('runeBulk', 3.2, 0.533, 25)] },
    { id: 'starfall', name: 'Starfall', glyph: 'ᚥ', rarity: 'rare', oneIn: 230, expansions: ['exp_celestial_2'], stats: [a('runeBulk', 4.8, 0.662, 30), s('runeLuck', 1, 0.000423, 25), s('rebirthGain', 1, 0.0011, 30)] },
    { id: 'solstice', name: 'Solstice', glyph: 'ᚧ', rarity: 'epic', oneIn: 3000, expansions: ['exp_celestial_2'], stats: [s('cash', 1.15, 0.02, 30), s('passiveLuck', 1.1, 0.01, 25), s('runeBulk', 1.03, 0.0507, 30), s('runeLuck', 1, 0.000703, 30)] },
    { id: 'constellation', name: 'Constellation', glyph: 'ᚨ', rarity: 'legendary', oneIn: 60_000, expansions: ['exp_celestial_3'], stats: [s('runeBulk', 1.06, 0.0754, 40), s('gems', 1.15, 0.02, 30), s('runeLuck', 1, 0.000922, 40), s('rebirthGain', 1.01, 0.00273, 40), s('runeXp', 1.01, 0.00276, 40)] },
    { id: 'empyrean', name: 'Empyrean', glyph: 'ᚩ', rarity: 'mythic', oneIn: 900_000, expansions: ['exp_celestial_3'], stats: [s('runeLuck', 1.01, 0.00134, 40), s('runeBulk', 1.12, 0.151, 40), s('passiveSpeed', 1.15, 0.01, 30), s('rebirthGain', 1.02, 0.00481, 40), s('runeXp', 1.02, 0.00487, 40), s('runeSpeed', 1.03, 0.00635, 40)] },
    { id: 'firmament', name: 'Firmament', glyph: 'ᚪ', rarity: 'secret', oneIn: 6.4e19, expansions: ['exp_ultimate_2'], stats: [s('runeBulk', 21, 12.4, 80), s('gems', 3, 0.08, 70), s('passiveLuck', 2, 0.05, 60), s('runeLuck', 1.01, 0.00127, 80), s('rebirthGain', 1.04, 0.00442, 80), s('runeXp', 1.02, 0.00267, 80), s('runeSpeed', 1.01, 0.000513, 80)] },
  ],
  divine: [
    { id: 'blessing', name: 'Blessing', glyph: 'ᚫ', rarity: 'epic', oneIn: 50, expansions: ['exp_divine_2'], stats: [s('gems', 1.1, 0.01, 30), s('runeXp', 1, 0.000933, 30), s('runeBulk', 1.03, 0.055, 30), s('runeLuck', 1, 0.000376, 30)] },
    { id: 'sanctum', name: 'Sanctum', glyph: 'ᚳ', rarity: 'legendary', oneIn: 800, expansions: ['exp_divine_2'], stats: [s('runeBulk', 1.06, 0.0938, 35), s('cash', 1.1, 0.02, 30), s('runeLuck', 1, 0.000564, 35), s('rebirthGain', 1, 0.00146, 35), s('runeXp', 1, 0.00141, 35)] },
    { id: 'miracle', name: 'Miracle', glyph: 'ᚵ', rarity: 'mythic', oneIn: 12_000, expansions: ['exp_divine_2'], stats: [s('runeLuck', 1, 0.000973, 35), s('passiveLuck', 1.15, 0.01, 30), s('runeBulk', 1.13, 0.187, 35), s('rebirthGain', 1.01, 0.00226, 35), s('runeXp', 1.01, 0.00216, 35), s('runeSpeed', 1, 0.001, 35)] },
    { id: 'apotheosis', name: 'Apotheosis', glyph: 'ᚶ', rarity: 'mythic', oneIn: 150_000, expansions: ['exp_divine_3'], stats: [s('runeBulk', 1.13, 0.145, 45), s('cash', 1.3, 0.03, 40), s('runeLuck', 1, 0.000752, 45), s('rebirthGain', 1.01, 0.00174, 45), s('runeXp', 1.01, 0.00167, 45), s('runeSpeed', 1, 0.000776, 45)] },
    { id: 'eternity', name: 'Eternity', glyph: 'ᚷ', rarity: 'secret', oneIn: 2_400_000, expansions: ['exp_divine_3'], stats: [s('runeBulk', 1.36, 0.357, 50), s('runeLuck', 1.01, 0.00104, 45), s('runeXp', 1.01, 0.00302, 45), s('rebirthGain', 1.01, 0.00283, 50), s('runeSpeed', 1.01, 0.00097, 50), s('gems', 1.05, 0.00918, 50)] },
    { id: 'godspark', name: 'Godspark', glyph: 'ᚻ', rarity: 'secret', oneIn: 2.4e20, expansions: ['exp_ultimate_2'], stats: [s('runeBulk', 21, 11, 90), s('cash', 3.5, 0.15, 80), s('runeLuck', 1.01, 0.00127, 80), s('rebirthGain', 1.04, 0.00393, 90), s('runeXp', 1.02, 0.00237, 90), s('runeSpeed', 1.01, 0.000455, 90), s('gems', 1.1, 0.0101, 90)] },
  ],
  secret: [
    { id: 'murmur', name: 'Murmur', glyph: 'ᚼ', rarity: 'legendary', oneIn: 120, expansions: ['exp_secret_2'], stats: [s('runeXp', 1.01, 0.00127, 35), s('gems', 1.1, 0.01, 30), s('runeBulk', 1.07, 0.101, 35), s('runeLuck', 1, 0.000456, 35), s('rebirthGain', 1.01, 0.00141, 35)] },
    { id: 'shroud', name: 'Shroud', glyph: 'ᚽ', rarity: 'mythic', oneIn: 2400, expansions: ['exp_secret_2'], stats: [s('runeBulk', 1.14, 0.176, 40), s('passiveSpeed', 1.1, 0.01, 30), s('runeLuck', 1, 0.000685, 40), s('rebirthGain', 1.01, 0.00234, 40), s('runeXp', 1.01, 0.00212, 40), s('runeSpeed', 1.01, 0.00124, 40)] },
    { id: 'nameless_door', name: 'The Nameless Door', glyph: 'ᚾ', rarity: 'secret', oneIn: 400_000, expansions: ['exp_secret_3'], stats: [s('runeBulk', 1.39, 0.385, 50), s('runeLuck', 1, 0.00102, 45), s('rebirthGain', 1.02, 0.00315, 50), s('runeXp', 1.02, 0.00284, 50), s('runeSpeed', 1.01, 0.00182, 50), s('gems', 1.05, 0.00918, 50)] },
    {
      id: 'hollow_star', name: 'Hollow Star', glyph: 'ᚿ', rarity: 'secret', oneIn: 4_000_000, expansions: ['exp_secret_3', 'exp_divine_3'],
      stats: [s('runeBulk', 1.39, 0.349, 55), s('cash', 1.5, 0.04, 50), s('passiveLuck', 1.5, 0.03, 45), s('runeLuck', 1, 0.000831, 55), s('rebirthGain', 1.02, 0.00285, 55), s('runeXp', 1.02, 0.00258, 55)],
    },
    {
      id: 'void_crown', name: 'The Void Crown', glyph: 'ᛀ', rarity: 'secret', oneIn: 8e21, expansions: ['exp_ultimate_2', 'exp_secret_3'],
      stats: [s('runeBulk', 21, 9.89, 100), s('runeLuck', 1.01, 0.00113, 90), s('cash', 4, 0.2, 90), s('passiveLuck', 2.5, 0.06, 70), s('rebirthGain', 1.04, 0.00353, 100), s('runeXp', 1.02, 0.00213, 100), s('runeSpeed', 1.01, 0.000409, 100)],
    },
  ],
};

/** The Runes an expansion adds (a Rune needing several expansions is listed under each of them). */
export function expansionRunes(id: string): { category: RuneCategoryId; rune: RuneDef }[] {
  return (Object.keys(EXPANSION_RUNES) as RuneCategoryId[]).flatMap((category) =>
    EXPANSION_RUNES[category].filter((rune) => rune.expansions?.includes(id)).map((rune) => ({ category, rune })),
  );
}

const title = (id: string) => id[0].toUpperCase() + id.slice(1);

/** "Adds 3 Runes to the Basic altar: Moss, Flint, Amberwisp." */
export function describeExpansion(id: string): string {
  const added = expansionRunes(id);
  const categories = [...new Set(added.map((a) => title(a.category)))];
  const where = categories.length === 1 ? `the ${categories[0]} altar` : `the ${categories.slice(0, -1).join(', ')} and ${categories[categories.length - 1]} altars`;
  return `Adds ${added.length} Rune${added.length === 1 ? '' : 's'} to ${where}: ${added.map((a) => a.rune.name).join(', ')}.`;
}
