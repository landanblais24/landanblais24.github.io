import type { IconName } from '../components/ui/Icon';

export type PageId =
  | 'home'
  | 'runes'
  | 'upgrades'
  | 'rebirth'
  | 'prestige'
  | 'achievements'
  | 'pets'
  | 'artifacts'
  | 'passives'
  | 'expeditions'
  | 'shop'
  | 'stats'
  | 'settings';

export interface NavItem {
  id: PageId;
  label: string;
  icon: IconName;
  /** Accent colour used for the button glow and the page header. */
  accent: string;
  accent2: string;
  /** Development phase the system is delivered in. */
  phase: number;
  /** True once the system is built and playable. */
  available: boolean;
  tagline: string;
  /** Shown on the locked preview while the system is still being built. */
  features: string[];
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: 'home',
    label: 'Sanctum',
    icon: 'home',
    accent: '#7dd3fc',
    accent2: '#c084fc',
    phase: 1,
    available: true,
    tagline: 'Your progress, income and timers at a glance.',
    features: [],
  },
  {
    id: 'runes',
    label: 'Runes',
    icon: 'rune',
    accent: '#a78bfa',
    accent2: '#38bdf8',
    phase: 2,
    available: true,
    tagline: 'Open Runes, collect every type and level them up.',
    features: [
      'Seven Rune categories, from Basic to Secret',
      'Opening animations, bulk and auto opening',
      'Rune XP, levels and per-Rune max level',
      'Collection index with current and next-level stats',
    ],
  },
  {
    id: 'upgrades',
    label: 'Upgrade Tree',
    icon: 'tree',
    accent: '#34d399',
    accent2: '#22d3ee',
    phase: 3,
    available: true,
    tagline: 'Spend Gems on a branching tree of permanent upgrades.',
    features: [
      'Rune, Gem, Equipment, Expedition and Special branches',
      'Connected nodes with prerequisites',
      'Rune bulk, speed, luck, auto-open and XP upgrades',
    ],
  },
  {
    id: 'rebirth',
    label: 'Rebirth',
    icon: 'rebirth',
    accent: '#fb923c',
    accent2: '#f43f5e',
    phase: 3,
    available: true,
    tagline: 'Trade your Cash for permanent multipliers.',
    features: [
      'Rebirths with scaling Cash requirements',
      'Prestiges and Ultra Prestiges with their own rewards',
    ],
  },
  {
    id: 'prestige',
    label: 'Prestige',
    icon: 'prestige',
    accent: '#facc15',
    accent2: '#e879f9',
    phase: 6,
    available: true,
    tagline: 'Prestige for points and Perks, then Ultra Prestige to ascend further.',
    features: ['Prestige Points and permanent Perks', 'Ultra Prestiges with higher Rune max levels'],
  },
  {
    id: 'pets',
    label: 'Pets',
    icon: 'paw',
    accent: '#f472b6',
    accent2: '#facc15',
    phase: 4,
    available: true,
    tagline: 'Hatch Capsules and equip Pets for big multipliers.',
    features: [
      'Capsule tiers with seven Pet rarities',
      'Equip Best, Unequip All, lock and delete',
      'Extra Pet slots from the Upgrade Tree',
    ],
  },
  {
    id: 'artifacts',
    label: 'Artifacts',
    icon: 'ring',
    accent: '#facc15',
    accent2: '#fb923c',
    phase: 4,
    available: true,
    tagline: 'Equip Rings and Necklaces in dedicated slots.',
    features: ['3 Ring and 3 Necklace slots to start', 'Stat comparison and Equip Best', 'Expedition-exclusive Artifacts'],
  },
  {
    id: 'passives',
    label: 'Passives',
    icon: 'passive',
    accent: '#e879f9',
    accent2: '#818cf8',
    phase: 5,
    available: true,
    tagline: 'Roll Passives at the Altar with Shards, then level them with Shards. Duplicates level them for free.',
    features: ['Roll, Roll x5 and Auto Roll with Passive Shards', 'Rarer Passives carry more stats (up to 7)', 'Levels 1-10 from duplicates, collection grid'],
  },
  {
    id: 'expeditions',
    label: 'Expeditions',
    icon: 'compass',
    accent: '#22d3ee',
    accent2: '#4ade80',
    phase: 5,
    available: true,
    tagline: 'Send troops on timed missions that run even while you are away.',
    features: ['Six difficulties from Easy to Secret', 'Troop selection and Claim All', 'Offline progress up to 3h 40m'],
  },
  {
    id: 'shop',
    label: 'Shop',
    icon: 'shop',
    accent: '#38bdf8',
    accent2: '#a78bfa',
    phase: 4,
    available: true,
    tagline: 'Spend Gems on Capsules, Artifacts and rotating deals.',
    features: ['Every Artifact always for sale, no stock', 'Capsules, Rings, Necklaces and special items'],
  },
  {
    id: 'achievements',
    label: 'Achievements',
    icon: 'trophy',
    accent: '#facc15',
    accent2: '#4ade80',
    phase: 7,
    available: true,
    tagline: 'Goals for every part of the game. Each one pays Gems and adds +2% Cash forever.',
    features: ['60 achievements in 6 categories', 'Gem rewards and a permanent Cash bonus'],
  },
  {
    id: 'stats',
    label: 'Stats',
    icon: 'stats',
    accent: '#4ade80',
    accent2: '#38bdf8',
    phase: 1,
    available: true,
    tagline: 'Every multiplier, where it comes from, and your lifetime records.',
    features: [],
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: 'settings',
    accent: '#94a3b8',
    accent2: '#7dd3fc',
    phase: 1,
    available: true,
    tagline: 'Sound, display and save data.',
    features: [],
  },
];

export const NAV_BY_ID: Record<PageId, NavItem> = Object.fromEntries(
  NAV_ITEMS.map((item) => [item.id, item]),
) as Record<PageId, NavItem>;

export function isPageId(value: string): value is PageId {
  return value in NAV_BY_ID;
}
