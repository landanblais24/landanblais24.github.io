import { useState, type CSSProperties } from 'react';
import { NAV_BY_ID } from '../config/navigation';
import { PET_CONFIG, PETS, type CapsuleId } from '../config/pets';
import { PageHeader } from '../components/layout/PageHeader';
import { CleanUp, EquipSlots, maxExtraSlots, SortSelect, type SortMode } from '../components/items/EquipSlots';
import { ItemCard } from '../components/items/ItemCard';
import { ItemDetailModal } from '../components/items/ItemDetailModal';
import { BonusSummary, ItemPortrait, viewItem } from '../components/items/itemUi';
import { sortItems } from '../components/items/sortItems';
import { CapsulePanel } from '../components/pets/CapsulePanel';
import { Button } from '../components/ui/Button';
import { Panel } from '../components/ui/Panel';
import { useFormat, useGame, useGameEvent, useStore } from '../hooks/useGame';
import { getEquipmentPower, getPetSlots, getPetStorage } from '../systems/equipment';
import { cleanUpCandidates, deletePets, equipBestPets, getPetIndexProgress, petContribution, unequipAllPets } from '../systems/pets';

let flashCounter = 1;

export function PetsPage() {
  const store = useStore();
  const game = useGame();
  const f = useFormat();
  const [capsule, setCapsule] = useState<CapsuleId>('sprout');
  const [sort, setSort] = useState<SortMode>('best');
  const [detail, setDetail] = useState<number | null>(null);
  const [flashes, setFlashes] = useState<Record<number, number>>({});

  useGameEvent((event) => {
    if (event.type !== 'hatch') return;
    setFlashes((prev) => {
      const next = { ...prev };
      for (const r of event.results) if (r.uid !== null) next[r.uid] = flashCounter++;
      return next;
    });
  });

  const slots = getPetSlots(game);
  const storage = getPetStorage(game);
  const power = getEquipmentPower(game);
  const index = getPetIndexProgress(game);
  const equipped = game.pets.equipped.map((uid) => game.pets.owned.find((p) => p.uid === uid)).filter((p) => p !== undefined);
  const sorted = sortItems('pet', game.pets.owned, game.pets.equipped, sort);

  return (
    <div className="page">
      <PageHeader item={NAV_BY_ID.pets} />

      <div className="collection-bar">
        <span className="chip" style={{ '--accent': '#f472b6' } as CSSProperties}>
          Equipped {equipped.length}/{slots}
        </span>
        <span className="chip" style={{ '--accent': game.pets.owned.length >= storage ? '#f87171' : '#38bdf8' } as CSSProperties}>
          Storage {game.pets.owned.length}/{storage}
        </span>
        <span className="chip" style={{ '--accent': '#a78bfa' } as CSSProperties}>
          Index {index.discovered}/{index.total}
        </span>
        <span className="chip" style={{ '--accent': '#4ade80' } as CSSProperties}>
          Hatched {f.count(game.pets.totalHatched)}
        </span>
        <BonusSummary label="Pets" bonus={petContribution(game)} />
      </div>

      <div className="items-layout">
        <CapsulePanel selected={capsule} onSelect={setCapsule} />

        <div className="items-main">
          <Panel title="Equipped Pets" icon="paw" accent="#f472b6" accent2="#facc15">
            <EquipSlots kind="pet" equipped={equipped} slots={slots} maxSlots={PET_CONFIG.baseSlots + maxExtraSlots('pet')} onOpen={setDetail} />
            <div className="items-actions">
              <Button icon="sparkle" onClick={() => store.update(equipBestPets)} disabled={game.pets.owned.length === 0}>
                Equip Best
              </Button>
              <Button variant="ghost" onClick={() => store.update(unequipAllPets)} disabled={equipped.length === 0}>
                Unequip All
              </Button>
            </div>
          </Panel>

          <Panel
            title="Inventory"
            icon="layers"
            accent="#a78bfa"
            accent2="#f472b6"
            actions={<SortSelect value={sort} onChange={setSort} />}
          >
            {sorted.length === 0 ? (
              <p className="muted empty-note">No Pets yet. Hatch a Capsule to get your first one!</p>
            ) : (
              <div className="item-grid">
                {sorted.map((p) => {
                  const view = viewItem('pet', p.id);
                  return (
                    view && (
                      <ItemCard
                        key={p.uid}
                        item={view}
                        power={power}
                        equipped={game.pets.equipped.includes(p.uid)}
                        locked={p.locked}
                        flash={flashes[p.uid]}
                        onClick={() => setDetail(p.uid)}
                      />
                    )
                  );
                })}
              </div>
            )}
            <CleanUp
              countFor={(r) => cleanUpCandidates(game, r).length}
              onConfirm={(r) => {
                const uids = cleanUpCandidates(store.state, r).map((p) => p.uid);
                store.update((s) => deletePets(s, uids));
                store.toast(`Deleted ${uids.length} Pet${uids.length === 1 ? '' : 's'}.`, 'info');
              }}
            />
          </Panel>

          <Panel title="Pet Index" icon="book" accent="#38bdf8" accent2="#a78bfa" actions={<span className="muted small">{index.discovered}/{index.total} discovered</span>}>
            <div className="item-index">
              {PETS.map((pet) => {
                const count = game.pets.hatched[pet.id] ?? 0;
                return (
                  <div key={pet.id} className="item-index__entry" title={count ? `${pet.name}: hatched ${count} times` : 'Not discovered yet'}>
                    <ItemPortrait item={viewItem('pet', pet.id)!} size={44} hidden={!count} />
                    <span>{count ? pet.name : '???'}</span>
                    <small className="muted">{count ? `x${f.count(count)}` : ''}</small>
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>
      </div>

      <ItemDetailModal kind="pet" uid={detail} onClose={() => setDetail(null)} />
    </div>
  );
}
