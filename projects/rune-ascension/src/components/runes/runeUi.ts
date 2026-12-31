import type { CategoryStatus } from '../../systems/runes';
import type { MultiplierStat } from '../../systems/multipliers';

/** Text colour per multiplier stat, so stat lines read at a glance. */
export const STAT_COLORS: Record<MultiplierStat, string> = {
  cash: '#4ade80',
  gems: '#38bdf8',
  gemSpeed: '#818cf8',
  runeLuck: '#facc15',
  runeSpeed: '#22d3ee',
  runeBulk: '#fb923c',
  runeXp: '#c084fc',
  rebirthGain: '#fb7185',
  runeClone: '#5eead4',
  expeditionRewards: '#f472b6',
  expeditionSpeed: '#2dd4bf',
  passiveLuck: '#e879f9',
  passiveSpeed: '#a3e635',
};

interface Formatter {
  num: (n: number) => string;
  count: (n: number) => string;
}

export function describeRequirement(status: CategoryStatus, f: Formatter): string {
  switch (status.kind) {
    case 'none':
      return 'Always open';
    case 'lifetimeCash':
      return `Earn $${f.num(status.target)} Cash in total`;
    case 'rebirths':
      return `Reach ${f.count(status.target)} Rebirths`;
    case 'prestiges':
      return `Prestige ${f.count(status.target)} time${status.target === 1 ? '' : 's'}`;
    case 'ultras':
      return `Ultra Prestige ${f.count(status.target)} time${status.target === 1 ? '' : 's'}`;
    case 'flag':
      return status.label;
  }
}

export function describeProgress(status: CategoryStatus, f: Formatter): string {
  if (status.kind === 'lifetimeCash') return `$${f.num(status.current)} / $${f.num(status.target)}`;
  if (status.kind === 'flag') return status.unlocked ? 'Found' : 'Not found';
  return `${f.count(status.current)} / ${f.count(status.target)}`;
}

/** A Rune stat line's value as shown: "+5" for flat lines, "x3" for multiplying ones. */
export function formatLineValue(f: { num: (n: number) => string; mult: (n: number) => string }, line: { add?: boolean }, value: number): string {
  if (!line.add) return f.mult(value);
  // Flat lines are small numbers early on: keep two decimals until they grow.
  return `+${value < 100 ? String(Number(value.toFixed(value < 10 ? 2 : 1))) : f.num(value)}`;
}
