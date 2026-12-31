import { useEffect, useState } from 'react';
import { ARTIFACT_BY_ID, SOURCE_LABEL } from '../../config/artifacts';
import { CAPSULE_BY_ID } from '../../config/pets';
import { RARITY_INFO } from '../../data/rarities';
import { useFormat, useGame, useStore } from '../../hooks/useGame';
import { artifactToReplace, deleteArtifacts, equipArtifact, toggleArtifactLock, unequipArtifact } from '../../systems/artifacts';
import { boostValue, getEquipmentPower, getPetSlots, petStats, weakestEquipped } from '../../systems/equipment';
import { STAT_INFO, type MultiplierStat } from '../../systems/multipliers';
import { deletePets, equipPet, togglePetLock, unequipPet } from '../../systems/pets';
import type { GameState, ItemInstance } from '../../systems/state';
import { playSfx } from '../../utils/audio';
import { STAT_COLORS } from '../runes/runeUi';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { ItemPortrait, StatLines, viewItem, type ItemKind } from './itemUi';

/** Pets and Artifacts (Passives have their own altar screen). */
type DetailKind = Exclude<ItemKind, 'passive'>;

interface Props {
  kind: DetailKind;
  uid: number | null;
  onClose: () => void;
}

/** What the dialog needs from each item system. */
interface ItemOps {
  owned: (s: GameState) => ItemInstance[];
  isEquipped: (s: GameState, uid: number) => boolean;
  /** The equipped item that equipping `uid` would replace, if any. */
  toReplace: (s: GameState, uid: number) => ItemInstance | null;
  equip: (s: GameState, uid: number) => GameState;
  unequip: (s: GameState, uid: number) => GameState;
  toggleLock: (s: GameState, uid: number) => GameState;
  remove: (s: GameState, uid: number) => GameState;
  power: (s: GameState) => number;
  powerName: string;
}

const OPS: Record<DetailKind, ItemOps> = {
  pet: {
    owned: (s) => s.pets.owned,
    isEquipped: (s, uid) => s.pets.equipped.includes(uid),
    toReplace: (s) => (s.pets.equipped.length >= getPetSlots(s) ? weakestEquipped(s.pets.owned, s.pets.equipped, petStats) : null),
    equip: equipPet,
    unequip: unequipPet,
    toggleLock: togglePetLock,
    remove: (s, uid) => deletePets(s, [uid]),
    power: getEquipmentPower,
    powerName: 'Attunement',
  },
  artifact: {
    owned: (s) => s.artifacts.owned,
    isEquipped: (s, uid) => [...s.artifacts.equipped.ring, ...s.artifacts.equipped.necklace].includes(uid),
    toReplace: artifactToReplace,
    equip: equipArtifact,
    unequip: unequipArtifact,
    toggleLock: toggleArtifactLock,
    remove: (s, uid) => deleteArtifacts(s, [uid]),
    power: getEquipmentPower,
    powerName: 'Attunement',
  },
};

export function ItemDetailModal({ kind, uid, onClose }: Props) {
  const store = useStore();
  const game = useGame();
  const f = useFormat();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const ops = OPS[kind];

  const instance = uid === null ? undefined : ops.owned(game).find((i) => i.uid === uid);
  const item = instance ? viewItem(kind, instance.id) : null;

  useEffect(() => setConfirmDelete(false), [uid]);
  // The item can vanish (deleted): close instead of showing stale data.
  useEffect(() => {
    if (uid !== null && !instance) onClose();
  }, [uid, instance, onClose]);

  if (!instance || !item) return null;

  const power = ops.power(game);
  const info = RARITY_INFO[item.rarity];
  const equipped = ops.isEquipped(game, instance.uid);
  const replaced = equipped ? null : ops.toReplace(game, instance.uid);
  const replacedView = replaced ? viewItem(kind, replaced.id) : null;

  const times = (n: number) => `${f.count(n)} time${n === 1 ? '' : 's'}`;
  let origin = '';
  if (item.pet) origin = `${CAPSULE_BY_ID[item.pet.capsule].name} · hatched ${times(game.pets.hatched[item.id] ?? 0)}`;
  if (item.artifact) {
    const def = ARTIFACT_BY_ID[item.id];
    origin = `${def.kind === 'ring' ? 'Ring' : 'Necklace'} · ${SOURCE_LABEL[def.source]} · found ${times(game.artifacts.found[item.id] ?? 0)}`;
  }

  const toggleEquip = () => store.update((s) => (equipped ? ops.unequip(s, instance.uid) : ops.equip(s, instance.uid)));
  const toggleLock = () => store.update((s) => ops.toggleLock(s, instance.uid));
  const remove = () => {
    playSfx('error');
    store.update((s) => ops.remove(s, instance.uid));
    store.toast(`${item.name} deleted.`, 'info');
    onClose();
  };

  // Stats compared with the item that equipping this one would replace.
  const compareStats = replacedView
    ? ([...new Set([...Object.keys(item.stats), ...Object.keys(replacedView.stats)])] as MultiplierStat[])
    : [];

  return (
    <Modal open title={item.name} onClose={onClose} accent={info.color} accent2={info.glow} width={460}>
      <div className="item-detail">
        <div className="item-detail__top">
          <ItemPortrait item={item} size={96} />
          <div>
            <span className="item-detail__rarity" style={{ color: info.color }}>
              {info.label}
            </span>
            <p className="muted small">{origin}</p>
            {equipped && <span className="item-card__equipped">Equipped</span>}
          </div>
        </div>

        <StatLines stats={item.stats} power={power} />
        {power > 0 && (
          <p className="muted small">
            Includes {ops.powerName}: +{Math.round(power * 100)}% to every bonus.
          </p>
        )}

        {replacedView && (
          <div className="item-compare">
            <h4>Equipping replaces {replacedView.name}</h4>
            <table>
              <thead>
                <tr>
                  <th>Bonus</th>
                  <th>{replacedView.name}</th>
                  <th>This</th>
                </tr>
              </thead>
              <tbody>
                {compareStats.map((stat) => {
                  const mine = boostValue(item.stats[stat] ?? 1, power);
                  const theirs = boostValue(replacedView.stats[stat] ?? 1, power);
                  const cls = mine > theirs ? 'up' : mine < theirs ? 'down' : '';
                  return (
                    <tr key={stat}>
                      <th style={{ color: STAT_COLORS[stat] }}>{STAT_INFO[stat].label}</th>
                      <td>{f.mult(theirs)}</td>
                      <td className={`item-compare__${cls}`}>{f.mult(mine)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="item-detail__actions">
          <Button variant={equipped ? 'ghost' : 'primary'} icon={equipped ? 'close' : 'check'} onClick={toggleEquip}>
            {equipped ? 'Unequip' : 'Equip'}
          </Button>
          <Button variant="ghost" icon="lock" onClick={toggleLock}>
            {instance.locked ? 'Unlock' : 'Lock'}
          </Button>
          {confirmDelete ? (
            <Button variant="danger" icon="trash" onClick={remove} sound={null}>
              Really delete?
            </Button>
          ) : (
            <Button variant="danger" icon="trash" disabled={instance.locked} onClick={() => setConfirmDelete(true)} title={instance.locked ? 'Unlock it first' : undefined}>
              Delete
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
