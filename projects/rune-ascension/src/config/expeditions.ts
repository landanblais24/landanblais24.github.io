import type { Rarity } from '../data/rarities';

/**
 * Expedition difficulties and their reward tables.
 *
 * A troop on an Expedition rolls one reward every `intervalMs` (1 minute; shortened by
 * Expedition Speed) and keeps it until claimed. Loot piles up for at most the
 * max offline time (3h 40m plus Dreamwalker) since the last claim, so the
 * same rules hold while the game is open or closed.
 *
 * Cash rewards are measured in minutes of income and converted when claimed,
 * so loot held across a Rebirth is worth what the new run earns.
 */

export type DifficultyId = 'easy' | 'medium' | 'hard' | 'veryHard' | 'extreme' | 'secret';

export type RewardEntry =
  | { kind: 'cash'; minutes: number; weight: number }
  | { kind: 'gems'; min: number; max: number; weight: number }
  | { kind: 'shards'; min: number; max: number; weight: number }
  /** A random Gem Shop Artifact of this rarity. */
  | { kind: 'artifact'; rarity: Rarity; weight: number }
  /** A specific Expedition-exclusive Artifact. */
  | { kind: 'exclusive'; artifactId: string; weight: number }
  | { kind: 'passive'; passiveId: string; weight: number };

export interface DifficultyDef {
  id: DifficultyId;
  name: string;
  color: string;
  color2: string;
  /** Time per reward roll before Expedition Speed. */
  intervalMs: number;
  /** Troop power needed to join. */
  power: number;
  /** Rebirths needed before the row opens. */
  rebirths: number;
  rewards: RewardEntry[];
}

const MIN = 60_000;

export const EXPEDITION_CONFIG = {
  /** Speed bonuses can never make a reward roll faster than this. */
  minIntervalMs: 10_000,
  /** Troops stronger than required loot more: +x per doubling of the requirement. */
  overpowerPerDoubling: 0.1,
  overpowerMax: 0.5,
  /** Gems returned for an Artifact reward that does not fit in storage. */
  salvageGems: { common: 20, uncommon: 50, rare: 150, epic: 500, legendary: 2000, mythic: 8000, secret: 30000 } as Record<Rarity, number>,
  /** Safety bound for one catch-up step. */
  maxRollsPerAdvance: 20_000,
};

export const DIFFICULTIES: DifficultyDef[] = [
  {
    id: 'easy',
    name: 'Easy',
    color: '#4ade80',
    color2: '#16a34a',
    intervalMs: 1 * MIN,
    power: 5,
    rebirths: 0,
    rewards: [
      { kind: 'cash', minutes: 0.5, weight: 50 },
      { kind: 'gems', min: 2, max: 6, weight: 30 },
      { kind: 'shards', min: 1, max: 2, weight: 20 },
    ],
  },
  {
    id: 'medium',
    name: 'Medium',
    color: '#facc15',
    color2: '#ca8a04',
    intervalMs: 1 * MIN,
    power: 25,
    rebirths: 0,
    rewards: [
      { kind: 'cash', minutes: 0.8, weight: 40 },
      { kind: 'gems', min: 5, max: 10, weight: 28 },
      { kind: 'shards', min: 1, max: 3, weight: 26 },
      { kind: 'artifact', rarity: 'common', weight: 2.1 },
      { kind: 'artifact', rarity: 'uncommon', weight: 1.4 },
      { kind: 'exclusive', artifactId: 'wayfarer_compass', weight: 0.71 },
    ],
  },
  {
    id: 'hard',
    name: 'Hard',
    color: '#fb923c',
    color2: '#ea580c',
    intervalMs: 1 * MIN,
    power: 70,
    rebirths: 1,
    rewards: [
      { kind: 'cash', minutes: 1.1, weight: 35 },
      { kind: 'gems', min: 8, max: 18, weight: 25 },
      { kind: 'shards', min: 1, max: 3, weight: 28 },
      { kind: 'artifact', rarity: 'uncommon', weight: 2 },
      { kind: 'artifact', rarity: 'rare', weight: 2 },
      { kind: 'exclusive', artifactId: 'wayfarer_compass', weight: 1 },
      { kind: 'exclusive', artifactId: 'tidecaller_ring', weight: 0.5 },
    ],
  },
  {
    id: 'veryHard',
    name: 'Very Hard',
    color: '#f87171',
    color2: '#dc2626',
    intervalMs: 1 * MIN,
    power: 200,
    rebirths: 100,
    rewards: [
      { kind: 'cash', minutes: 1.4, weight: 30 },
      { kind: 'gems', min: 15, max: 35, weight: 22 },
      { kind: 'shards', min: 2, max: 4, weight: 30 },
      { kind: 'artifact', rarity: 'rare', weight: 2.6 },
      { kind: 'artifact', rarity: 'epic', weight: 1.5 },
      { kind: 'exclusive', artifactId: 'tidecaller_ring', weight: 1.5 },
      { kind: 'exclusive', artifactId: 'ring_of_echoes', weight: 0.57 },
      { kind: 'exclusive', artifactId: 'kraken_tooth', weight: 0.57 },
    ],
  },
  {
    id: 'extreme',
    name: 'Extreme',
    color: '#c084fc',
    color2: '#7e22ce',
    intervalMs: 1 * MIN,
    power: 600,
    rebirths: 5_000,
    rewards: [
      { kind: 'cash', minutes: 1.8, weight: 25 },
      { kind: 'gems', min: 30, max: 70, weight: 20 },
      { kind: 'shards', min: 3, max: 5, weight: 32 },
      { kind: 'artifact', rarity: 'epic', weight: 2.6 },
      { kind: 'artifact', rarity: 'legendary', weight: 1.2 },
      { kind: 'exclusive', artifactId: 'ring_of_echoes', weight: 1.2 },
      { kind: 'exclusive', artifactId: 'kraken_tooth', weight: 1.2 },
      { kind: 'exclusive', artifactId: 'voidheart_ring', weight: 0.29 },
      { kind: 'exclusive', artifactId: 'heart_of_abyss', weight: 0.29 },
    ],
  },
  {
    id: 'secret',
    name: 'Secret',
    color: '#f0abfc',
    color2: '#db2777',
    intervalMs: 1 * MIN,
    power: 2000,
    rebirths: 10_000,
    rewards: [
      { kind: 'cash', minutes: 2.5, weight: 20 },
      { kind: 'gems', min: 60, max: 120, weight: 18 },
      { kind: 'shards', min: 4, max: 8, weight: 35 },
      { kind: 'artifact', rarity: 'legendary', weight: 2.7 },
      { kind: 'exclusive', artifactId: 'voidheart_ring', weight: 1.3 },
      { kind: 'exclusive', artifactId: 'heart_of_abyss', weight: 1.3 },
      { kind: 'passive', passiveId: 'first_echo', weight: 0.67 },
    ],
  },
];

export const DIFFICULTY_BY_ID: Record<DifficultyId, DifficultyDef> = Object.fromEntries(DIFFICULTIES.map((d) => [d.id, d])) as Record<
  DifficultyId,
  DifficultyDef
>;

export function isDifficultyId(value: string): value is DifficultyId {
  return value in DIFFICULTY_BY_ID;
}

/** Rewards whose weight grows with rare-reward bonuses. */
export function isRareReward(entry: RewardEntry): boolean {
  return entry.kind === 'artifact' || entry.kind === 'exclusive' || entry.kind === 'passive';
}
