import { useState } from 'react';
import { UPGRADE_NODES, type SlotKind } from '../../config/upgrades';
import { RARITIES, RARITY_INFO, type Rarity } from '../../data/rarities';
import type { ItemInstance } from '../../systems/state';
import { maxUltraSlots } from '../../systems/prestigeEffects';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { ItemPortrait, viewItem, type ItemKind } from './itemUi';

/** Most slots the Upgrade Tree and Ultra Prestige milestones can ever add for a slot type. */
export function maxExtraSlots(slot: SlotKind): number {
  return UPGRADE_NODES.reduce((a, n) => (n.effect.kind === 'slot' && n.effect.slot === slot ? a + n.effect.perLevel * n.maxLevel : a), maxUltraSlots(slot));
}

interface SlotsProps {
  kind: ItemKind;
  equipped: ItemInstance[];
  slots: number;
  maxSlots: number;
  onOpen: (uid: number) => void;
}

export function EquipSlots({ kind, equipped, slots, maxSlots, onOpen }: SlotsProps) {
  return (
    <div className="equip-slots">
      {Array.from({ length: maxSlots }, (_, i) => {
        const inst = equipped[i];
        const view = inst ? viewItem(kind, inst.id) : null;
        if (i >= slots) {
          return (
            <div key={`locked-${i}`} className="equip-slot equip-slot--locked" title="Unlock more slots in the Upgrade Tree (Equipment branch)">
              <Icon name="lock" size={18} />
              <span>Upgrade Tree</span>
            </div>
          );
        }
        if (!inst || !view) {
          return (
            <div key={`empty-${i}`} className="equip-slot equip-slot--empty">
              <span>Empty</span>
            </div>
          );
        }
        return (
          <button key={`item-${inst.uid}`} type="button" className="equip-slot" onClick={() => onOpen(inst.uid)} title={view.name}>
            <ItemPortrait item={view} size={54} />
            <span className="equip-slot__name">{view.name}</span>
          </button>
        );
      })}
    </div>
  );
}

interface CleanUpProps {
  /** How many items each rarity choice would delete. */
  countFor: (rarity: Rarity) => number;
  onConfirm: (rarity: Rarity) => void;
}

/** "Delete every unlocked, unequipped item up to a rarity", with a confirm step. */
export function CleanUp({ countFor, onConfirm }: CleanUpProps) {
  const [rarity, setRarity] = useState<Rarity>('common');
  const [confirming, setConfirming] = useState(false);
  const count = countFor(rarity);
  return (
    <div className="clean-up">
      <label className="clean-up__label">
        Clean up up to
        <select
          value={rarity}
          onChange={(e) => {
            setRarity(e.target.value as Rarity);
            setConfirming(false);
          }}
        >
          {RARITIES.slice(0, 5).map((r) => (
            <option key={r} value={r}>
              {RARITY_INFO[r].label}
            </option>
          ))}
        </select>
      </label>
      {confirming ? (
        <>
          <Button
            variant="danger"
            size="sm"
            icon="trash"
            sound={null}
            onClick={() => {
              onConfirm(rarity);
              setConfirming(false);
            }}
          >
            Delete {count}?
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
            Cancel
          </Button>
        </>
      ) : (
        <Button variant="ghost" size="sm" icon="trash" disabled={count === 0} onClick={() => setConfirming(true)}>
          {count} item{count === 1 ? '' : 's'}
        </Button>
      )}
      <span className="muted small">Locked and equipped items are always kept.</span>
    </div>
  );
}

export type SortMode = 'best' | 'rarity' | 'newest';

export function SortSelect({ value, onChange }: { value: SortMode; onChange: (v: SortMode) => void }) {
  return (
    <label className="sort-select">
      Sort
      <select value={value} onChange={(e) => onChange(e.target.value as SortMode)}>
        <option value="best">Best</option>
        <option value="rarity">Rarity</option>
        <option value="newest">Newest</option>
      </select>
    </label>
  );
}
