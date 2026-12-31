import { useState, type CSSProperties } from 'react';
import { ARTIFACT_CONFIG, ARTIFACTS, SOURCE_LABEL, type ArtifactKind } from '../config/artifacts';
import { NAV_BY_ID } from '../config/navigation';
import { PageHeader } from '../components/layout/PageHeader';
import { CleanUp, EquipSlots, maxExtraSlots, SortSelect, type SortMode } from '../components/items/EquipSlots';
import { ItemCard } from '../components/items/ItemCard';
import { ItemDetailModal } from '../components/items/ItemDetailModal';
import { BonusSummary, ItemPortrait, StatLines, viewItem } from '../components/items/itemUi';
import { sortItems } from '../components/items/sortItems';
import { Button } from '../components/ui/Button';
import { Icon } from '../components/ui/Icon';
import { Panel } from '../components/ui/Panel';
import { RARITY_INFO } from '../data/rarities';
import { useGame, useGameEvent, useStore } from '../hooks/useGame';
import {
  artifactCleanUpCandidates,
  artifactKind,
  deleteArtifacts,
  equipBestArtifacts,
  getArtifactIndexProgress,
  necklaceContribution,
  ringContribution,
  unequipAllArtifacts,
} from '../systems/artifacts';
import { getArtifactSlots, getArtifactStorage, getEquipmentPower } from '../systems/equipment';
import { playSfx } from '../utils/audio';

const KINDS: { id: ArtifactKind; label: string; plural: string }[] = [
  { id: 'ring', label: 'Ring', plural: 'Rings' },
  { id: 'necklace', label: 'Necklace', plural: 'Necklaces' },
];

let flashCounter = 1;

export function ArtifactsPage() {
  const store = useStore();
  const game = useGame();
  const [kind, setKind] = useState<ArtifactKind>('ring');
  const [sort, setSort] = useState<SortMode>('best');
  const [detail, setDetail] = useState<number | null>(null);
  const [flashes, setFlashes] = useState<Record<string, number>>({});

  useGameEvent((event) => {
    if (event.type === 'artifact') setFlashes((prev) => ({ ...prev, [event.artifactId]: flashCounter++ }));
  });

  const label = KINDS.find((k) => k.id === kind)!;
  const power = getEquipmentPower(game);
  const storage = getArtifactStorage(game);
  const slots = getArtifactSlots(game, kind);
  const equippedUids = game.artifacts.equipped[kind];
  const equipped = equippedUids.map((uid) => game.artifacts.owned.find((a) => a.uid === uid)).filter((a) => a !== undefined);
  const pool = game.artifacts.owned.filter((a) => artifactKind(a) === kind);
  const sorted = sortItems('artifact', pool, equippedUids, sort);
  const index = getArtifactIndexProgress(game, kind);

  return (
    <div className="page">
      <PageHeader item={NAV_BY_ID.artifacts} />

      <div className="kind-tabs">
        {KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            className={`kind-tab ${k.id === kind ? 'kind-tab--active' : ''}`}
            onClick={() => {
              playSfx('click');
              setKind(k.id);
            }}
          >
            <Icon name={k.id === 'ring' ? 'ring' : 'necklace'} size={20} />
            {k.plural}
            <span className="muted small">
              {game.artifacts.equipped[k.id].length}/{getArtifactSlots(game, k.id)}
            </span>
          </button>
        ))}
      </div>

      <div className="collection-bar">
        <span className="chip" style={{ '--accent': '#facc15' } as CSSProperties}>
          {label.plural} equipped {equipped.length}/{slots}
        </span>
        <span className="chip" style={{ '--accent': game.artifacts.owned.length >= storage ? '#f87171' : '#38bdf8' } as CSSProperties}>
          Storage {game.artifacts.owned.length}/{storage}
        </span>
        <span className="chip" style={{ '--accent': '#a78bfa' } as CSSProperties}>
          Index {index.discovered}/{index.total}
        </span>
        <BonusSummary label={label.plural} bonus={kind === 'ring' ? ringContribution(game) : necklaceContribution(game)} />
      </div>

      <div className="items-main">
        <Panel title={`Equipped ${label.plural}`} icon={kind === 'ring' ? 'ring' : 'necklace'} accent="#facc15" accent2="#fb923c">
          <EquipSlots
            kind="artifact"
            equipped={equipped}
            slots={slots}
            maxSlots={ARTIFACT_CONFIG.baseSlots[kind] + maxExtraSlots(kind)}
            onOpen={setDetail}
          />
          <div className="items-actions">
            <Button icon="sparkle" onClick={() => store.update((s) => equipBestArtifacts(s, kind))} disabled={pool.length === 0}>
              Equip Best
            </Button>
            <Button variant="ghost" onClick={() => store.update((s) => unequipAllArtifacts(s, kind))} disabled={equipped.length === 0}>
              Unequip All
            </Button>
          </div>
        </Panel>

        <Panel title={`${label.plural} Inventory`} icon="layers" accent="#fb923c" accent2="#f472b6" actions={<SortSelect value={sort} onChange={setSort} />}>
          {sorted.length === 0 ? (
            <p className="muted empty-note">
              No {label.plural} yet. Buy them in the Shop, open an Artifact Cache, or earn them from Rebirth milestones.
            </p>
          ) : (
            <div className="item-grid">
              {sorted.map((a) => {
                const view = viewItem('artifact', a.id);
                return (
                  view && (
                    <ItemCard
                      key={a.uid}
                      item={view}
                      power={power}
                      equipped={equippedUids.includes(a.uid)}
                      locked={a.locked}
                      flash={flashes[a.id]}
                      onClick={() => setDetail(a.uid)}
                    />
                  )
                );
              })}
            </div>
          )}
          <CleanUp
            countFor={(r) => artifactCleanUpCandidates(game, kind, r).length}
            onConfirm={(r) => {
              const uids = artifactCleanUpCandidates(store.state, kind, r).map((a) => a.uid);
              store.update((s) => deleteArtifacts(s, uids));
              store.toast(`Deleted ${uids.length} ${uids.length === 1 ? label.label : label.plural}.`, 'info');
            }}
          />
        </Panel>

        <Panel title={`${label.label} Index`} icon="book" accent="#38bdf8" accent2="#a78bfa" actions={<span className="muted small">{index.discovered}/{index.total} found</span>}>
          <div className="artifact-index">
            {ARTIFACTS.filter((a) => a.kind === kind).map((def) => {
              const found = game.artifacts.found[def.id] ?? 0;
              const view = viewItem('artifact', def.id)!;
              return (
                <div key={def.id} className={`artifact-index__entry ${found ? '' : 'artifact-index__entry--unknown'}`}>
                  <ItemPortrait item={view} size={48} hidden={!found} />
                  <div className="artifact-index__text">
                    <strong>{found ? def.name : '???'}</strong>
                    <span style={{ color: RARITY_INFO[def.rarity].color }}>{RARITY_INFO[def.rarity].label}</span>
                    <span className={`source-tag source-tag--${def.source}`}>{SOURCE_LABEL[def.source]}</span>
                  </div>
                  {found ? <StatLines stats={def.stats} compact /> : <span className="muted small">Not found yet</span>}
                </div>
              );
            })}
          </div>
        </Panel>
      </div>

      <ItemDetailModal kind="artifact" uid={detail} onClose={() => setDetail(null)} />
    </div>
  );
}
