import { NAV_BY_ID } from '../../config/navigation';
import type { UpgradeNode } from '../../config/upgrades';
import { expansionRunes } from '../../config/runeExpansions';
import { STAT_INFO } from '../../systems/multipliers';
import { statEffectValue } from '../../systems/upgrades';
import { formatDuration } from '../../utils/format';

type Fmt = { mult: (v: number) => string; num: (v: number) => string };

const SLOT_LABEL = { pet: 'Pet slots', ring: 'Ring slots', necklace: 'Necklace slots', troop: 'Expedition slots', passive: 'Passive slots' } as const;
const POWER_LABEL = {
  equipment: 'Pet & Artifact power',
  troops: 'Troop bonuses',
  passives: 'Passive power',
  expeditionRare: 'Rare reward chance',
} as const;

/** What a node does at a given level, e.g. "Rune Luck x1.40". */
export function describeEffect(node: UpgradeNode, level: number, f: Fmt): string {
  const e = node.effect;
  switch (e.kind) {
    case 'stat':
    case 'curve':
      return `${STAT_INFO[e.stat].label} ${f.mult(statEffectValue(e, level))}`;
    case 'expansion': {
      const n = expansionRunes(node.id).length;
      return level > 0 ? `${n} new Rune${n === 1 ? '' : 's'} in the pool` : `Adds ${n} Rune${n === 1 ? '' : 's'}`;
    }
    case 'flag':
      return level > 0 ? 'Unlocked' : 'Locked';
    case 'offlineCap':
      return `+${formatDuration(e.perLevelMs * level)} offline time`;
    case 'rebirthDiscount':
      return `Rebirth cost -${Math.round((1 - Math.pow(1 - e.perLevel, level)) * 100)}%`;
    case 'headStart':
      return `Start with ${Math.round(e.perLevel * level * 100)}% of the Rebirth cost`;
    case 'gemsPerRebirth':
      return `+${Math.round(e.perLevel * level * 100)}% Gems per Rebirth`;
    case 'slot':
      return `+${e.perLevel * level} ${SLOT_LABEL[e.slot]}`;
    case 'systemPower':
      return `+${Math.round(e.perLevel * level * 100)}% ${POWER_LABEL[e.system]}`;
    case 'runeLevels':
      return `+${e.perLevel * level} Rune max levels`;
  }
}

/** Why a sealed node can't be bought yet. */
export function sealedReason(node: UpgradeNode): string {
  if (!node.requiresSystem) return '';
  const nav = NAV_BY_ID[node.requiresSystem];
  return `Arrives with ${nav.label} (Phase ${nav.phase})`;
}
