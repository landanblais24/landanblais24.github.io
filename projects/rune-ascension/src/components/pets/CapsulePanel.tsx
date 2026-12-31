import { getUnlockRebirths } from '../../systems/prestigeEffects';
import type { CSSProperties } from 'react';
import { CAPSULE_BY_ID, CAPSULES, PET_CONFIG, type CapsuleId } from '../../config/pets';
import { RARITIES, RARITY_INFO } from '../../data/rarities';
import { useFormat, useGame, useStore } from '../../hooks/useGame';
import { getPetStorage } from '../../systems/equipment';
import { getCapsuleOdds, isCapsuleUnlocked, setAutoDelete, type HatchFailure } from '../../systems/pets';
import { playSfx } from '../../utils/audio';
import { ItemPortrait, viewItem } from '../items/itemUi';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Panel } from '../ui/Panel';

const FAILURES: Record<HatchFailure, string> = {
  locked: 'That Capsule is still locked.',
  funds: 'Not enough Gems.',
  storage: 'Pet storage is full. Delete some Pets or buy Pet Storage in the Shop.',
};

/** Shared by the Pets page and the Shop. */
export function useHatch() {
  const store = useStore();
  return (id: CapsuleId, count: number) => {
    const failure = store.hatch(id, count);
    if (failure) {
      playSfx('error');
      store.toast(FAILURES[failure], 'error');
    }
  };
}

export function CapsuleArt({ id, size = 120, shaking = false }: { id: CapsuleId; size?: number; shaking?: boolean }) {
  const c = CAPSULE_BY_ID[id];
  return (
    <span
      className={`capsule-art ${shaking ? 'capsule-art--shake' : ''}`}
      style={{ '--c1': c.color, '--c2': c.color2, width: size * 0.78, height: size } as CSSProperties}
    >
      <span className="capsule-art__band" />
      <span className="capsule-art__shine" />
    </span>
  );
}

export function CapsulePanel({ selected, onSelect }: { selected: CapsuleId; onSelect: (id: CapsuleId) => void }) {
  const store = useStore();
  const game = useGame();
  const f = useFormat();
  const hatch = useHatch();
  const capsule = CAPSULE_BY_ID[selected];
  const unlocked = isCapsuleUnlocked(game, selected);
  const free = getPetStorage(game) - game.pets.owned.length;

  return (
    <Panel className="capsule-panel" title="Capsules" icon="paw" accent={capsule.color} accent2={capsule.color2}>
      <div className="capsule-tabs">
        {CAPSULES.map((c) => {
          const open = isCapsuleUnlocked(game, c.id);
          return (
            <button
              key={c.id}
              type="button"
              className={`capsule-tab ${c.id === selected ? 'capsule-tab--active' : ''} ${open ? '' : 'capsule-tab--locked'}`}
              style={{ '--c1': c.color, '--c2': c.color2 } as CSSProperties}
              onClick={() => {
                playSfx('click');
                onSelect(c.id);
              }}
            >
              {open ? <CapsuleArt id={c.id} size={34} /> : <Icon name="lock" size={18} />}
              <span>{c.name.replace(' Capsule', '')}</span>
            </button>
          );
        })}
      </div>

      <div className="capsule-stage" style={{ '--c1': capsule.color, '--c2': capsule.color2 } as CSSProperties}>
        <CapsuleArt id={selected} size={130} shaking={unlocked} />
        <div className="capsule-stage__info">
          <h3>{capsule.name}</h3>
          <p className="muted">{capsule.description}</p>
          {!unlocked && (
            <p className="capsule-stage__lock">
              <Icon name="lock" size={16} /> Requires {f.count(capsule.rebirths)} Rebirth{capsule.rebirths === 1 ? '' : 's'} ({f.count(getUnlockRebirths(game))}/
              {f.count(capsule.rebirths)})
            </p>
          )}
        </div>
      </div>

      <div className="capsule-buy">
        {PET_CONFIG.bulkOptions.map((n) => {
          const cost = capsule.cost * n;
          return (
            <Button
              key={n}
              variant="gem"
              disabled={!unlocked || game.currencies.gems < cost}
              onClick={() => hatch(selected, n)}
              sound={null}
              className="capsule-buy__btn"
            >
              Hatch x{n}
              <small>
                <Icon name="gem" size={13} /> {f.num(cost)}
              </small>
            </Button>
          );
        })}
      </div>
      <p className="muted small capsule-free">
        {free > 0 ? `${free} free Pet storage` : 'Pet storage is full'} · Odds per Pet:
      </p>

      <ul className="capsule-odds">
        {getCapsuleOdds(selected).map(({ pet, chance }) => {
          const view = viewItem('pet', pet.id)!;
          const found = !!game.pets.hatched[pet.id];
          return (
            <li key={pet.id} style={{ '--r': RARITY_INFO[pet.rarity].color } as CSSProperties}>
              <ItemPortrait item={view} size={36} hidden={!found} />
              <span className="capsule-odds__name">{found ? pet.name : '???'}</span>
              <span className="capsule-odds__rarity">{RARITY_INFO[pet.rarity].label}</span>
              <strong>{chance >= 0.01 ? `${(chance * 100).toFixed(1)}%` : `${(chance * 100).toFixed(2)}%`}</strong>
            </li>
          );
        })}
      </ul>

      <div className="auto-delete">
        <span className="muted small">Auto-delete on hatch:</span>
        {RARITIES.slice(0, 4).map((r) => {
          const on = game.pets.autoDelete.includes(r);
          return (
            <button
              key={r}
              type="button"
              className={`auto-delete__chip ${on ? 'auto-delete__chip--on' : ''}`}
              style={{ '--r': RARITY_INFO[r].color } as CSSProperties}
              aria-pressed={on}
              onClick={() => {
                playSfx('click');
                store.update((s) => setAutoDelete(s, r, !on));
              }}
            >
              {on && <Icon name="check" size={12} />}
              {RARITY_INFO[r].label}
            </button>
          );
        })}
      </div>
    </Panel>
  );
}
