import { RARITY_INFO } from '../../data/rarities';
import { scoreStats } from '../../systems/equipment';
import type { ItemInstance } from '../../systems/state';
import type { SortMode } from './EquipSlots';
import { viewItem, type ItemKind } from './itemUi';

/** Sorted copy for display. Equipped items always come first. */
export function sortItems(kind: ItemKind, items: ItemInstance[], equipped: number[], mode: SortMode): ItemInstance[] {
  const score = (i: ItemInstance) => {
    const v = viewItem(kind, i.id);
    if (!v) return 0;
    if (mode === 'rarity') return RARITY_INFO[v.rarity].tier * 1000 + scoreStats(v.stats);
    if (mode === 'newest') return i.uid;
    return scoreStats(v.stats);
  };
  return [...items].sort((a, b) => {
    const ea = equipped.includes(a.uid) ? 1 : 0;
    const eb = equipped.includes(b.uid) ? 1 : 0;
    return eb - ea || score(b) - score(a);
  });
}
