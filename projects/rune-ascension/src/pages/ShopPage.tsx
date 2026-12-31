import type { CSSProperties } from 'react';
import { ARTIFACTS } from '../config/artifacts';
import { NAV_BY_ID } from '../config/navigation';
import { CAPSULES } from '../config/pets';
import { SHOP_CONFIG, STORAGE_UPGRADES, type StorageKind } from '../config/shop';
import { PageHeader } from '../components/layout/PageHeader';
import { ItemPortrait, rarityStyle, StatLines, viewItem } from '../components/items/itemUi';
import { CapsuleArt, useHatch } from '../components/pets/CapsulePanel';
import { Button } from '../components/ui/Button';
import { Icon } from '../components/ui/Icon';
import { Panel } from '../components/ui/Panel';
import { RARITIES, RARITY_INFO } from '../data/rarities';
import { useFormat, useGame, useStore } from '../hooks/useGame';
import { isCapsuleUnlocked } from '../systems/pets';
import { getCacheOdds, getFreeArtifactSpace, getMaxBuyable, getShopPrice, getStorageCost, SHOP_POOL, type ShopFailure } from '../systems/shop';
import { getArtifactStorage, getPetStorage } from '../systems/equipment';
import { playSfx } from '../utils/audio';

const FAILURES: Record<ShopFailure, string> = {
  unknown: 'That item is not sold here.',
  funds: 'Not enough Gems.',
  storage: 'Artifact storage is full. Delete some or buy Artifact Storage.',
  max: 'Already at the maximum.',
};

export function ShopPage() {
  const store = useStore();
  const game = useGame();
  const f = useFormat();
  const hatch = useHatch();
  const gems = game.currencies.gems;
  const freeSpace = getFreeArtifactSpace(game);
  // Every shop Artifact, cheapest first: no stock, no rotation.
  const catalog = [...SHOP_POOL].sort((a, b) => getShopPrice(a) - getShopPrice(b) || a.name.localeCompare(b.name));

  const report = (failure: ShopFailure | null, success: string | null) => {
    if (failure) {
      playSfx('error');
      store.toast(FAILURES[failure], 'error');
    } else if (success) {
      playSfx('reward');
      store.toast(success, 'success');
    }
  };

  // Odds of the Artifact Cache grouped by rarity.
  const cacheByRarity = RARITIES.map((r) => ({
    rarity: r,
    chance: getCacheOdds()
      .filter((o) => o.artifact.rarity === r)
      .reduce((a, o) => a + o.chance, 0),
  })).filter((x) => x.chance > 0);

  const storageRows: { kind: StorageKind; current: number }[] = [
    { kind: 'pets', current: getPetStorage(game) },
    { kind: 'artifacts', current: getArtifactStorage(game) },
  ];

  return (
    <div className="page">
      <PageHeader item={NAV_BY_ID.shop} />

      <div className="collection-bar">
        <span className="chip" style={{ '--accent': '#38bdf8' } as CSSProperties}>
          <Icon name="gem" size={15} /> {f.num(gems)} Gems
        </span>
      </div>

      <Panel
        title="Artifacts"
        icon="ring"
        accent="#facc15"
        accent2="#fb923c"
        actions={
          <span className="shop-timer">
            <Icon name="ring" size={15} /> Storage: {f.num(freeSpace)} free
          </span>
        }
      >
        <p className="muted small">Every Ring and Necklace is always for sale. No stock: buy as many as your Gems and storage allow.</p>
        <div className="shop-offers">
          {catalog.map((def) => {
            const view = viewItem('artifact', def.id)!;
            const price = getShopPrice(def);
            const max = getMaxBuyable(game, def.id);
            const owned = game.artifacts.owned.filter((a) => a.id === def.id).length;
            const buy = (amount: number) => {
              const result = store.buyShopArtifact(def.id, amount);
              if (typeof result === 'string') report(result, null);
              else report(null, result.bought > 1 ? `Bought ${f.count(result.bought)}x ${view.name}!` : `Bought ${view.name}!`);
            };
            return (
              <div key={def.id} className="shop-offer" style={rarityStyle(view.rarity)}>
                <span className="shop-offer__kind">{def.kind === 'ring' ? 'Ring' : 'Necklace'}</span>
                {owned > 0 && <span className="shop-offer__owned">Owned {f.count(owned)}</span>}
                <ItemPortrait item={view} size={70} />
                <strong className="shop-offer__name">{view.name}</strong>
                <span className="shop-offer__rarity">{RARITY_INFO[view.rarity].label}</span>
                <StatLines stats={view.stats} compact />
                <span className="shop-offer__price">
                  <Icon name="gem" size={13} /> {f.num(price)} each
                </span>
                <div className="shop-offer__buy">
                  <Button variant="gem" size="sm" disabled={max < 1} sound={null} onClick={() => buy(1)}>
                    x1
                  </Button>
                  <Button variant="gem" size="sm" disabled={max < 10} sound={null} onClick={() => buy(10)}>
                    x10
                  </Button>
                  <Button variant="gem" size="sm" disabled={max < 1} sound={null} onClick={() => buy(Infinity)}>
                    Max{max > 1 ? ` (${f.count(max)})` : ''}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      <div className="shop-columns">
        <Panel title="Capsules" icon="paw" accent="#f472b6" accent2="#a78bfa">
          <ul className="shop-list">
            {CAPSULES.map((c) => {
              const unlocked = isCapsuleUnlocked(game, c.id);
              return (
                <li key={c.id} className="shop-row">
                  <CapsuleArt id={c.id} size={44} />
                  <div className="shop-row__text">
                    <strong>{c.name}</strong>
                    <span className="muted small">{unlocked ? 'Hatches one random Pet' : `Requires ${f.count(c.rebirths)} Rebirth${c.rebirths === 1 ? '' : 's'}`}</span>
                  </div>
                  <div className="shop-row__buy">
                    <Button variant="gem" size="sm" disabled={!unlocked || gems < c.cost} onClick={() => hatch(c.id, 1)} sound={null}>
                      <Icon name="gem" size={13} /> {f.num(c.cost)}
                    </Button>
                    <Button variant="gem" size="sm" disabled={!unlocked || gems < c.cost * 10} onClick={() => hatch(c.id, 10)} sound={null}>
                      x10
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel title="Special Items" icon="sparkle" accent="#22d3ee" accent2="#a78bfa">
          <ul className="shop-list">
            <li className="shop-row shop-row--tall">
              <span className="shop-row__icon">
                <Icon name="shop" size={26} />
              </span>
              <div className="shop-row__text">
                <strong>Artifact Cache</strong>
                <span className="muted small">A random Ring or Necklace from the shop pool.</span>
                <span className="cache-odds">
                  {cacheByRarity.map(({ rarity, chance }) => (
                    <span key={rarity} style={{ color: RARITY_INFO[rarity].color }}>
                      {RARITY_INFO[rarity].label} {(chance * 100).toFixed(1)}%
                    </span>
                  ))}
                </span>
              </div>
              <div className="shop-row__buy">
                <Button variant="gem" size="sm" disabled={gems < SHOP_CONFIG.cachePrice} onClick={() => report(store.openArtifactCache(1), null)} sound={null}>
                  <Icon name="gem" size={13} /> {f.num(SHOP_CONFIG.cachePrice)}
                </Button>
                <Button variant="gem" size="sm" disabled={gems < SHOP_CONFIG.cachePrice * 10} onClick={() => report(store.openArtifactCache(10), null)} sound={null}>
                  x10
                </Button>
              </div>
            </li>
            {storageRows.map(({ kind, current }) => {
              const cfg = STORAGE_UPGRADES[kind];
              const purchased = game.shop.storage[kind];
              const maxed = purchased >= cfg.max;
              const cost = getStorageCost(kind, purchased);
              return (
                <li key={kind} className="shop-row">
                  <span className="shop-row__icon">
                    <Icon name={kind === 'pets' ? 'paw' : 'ring'} size={24} />
                  </span>
                  <div className="shop-row__text">
                    <strong>{cfg.name}</strong>
                    <span className="muted small">
                      {cfg.description} · now {current} ({purchased}/{cfg.max} bought)
                    </span>
                  </div>
                  <Button
                    variant="gem"
                    size="sm"
                    disabled={maxed || gems < cost}
                    sound={null}
                    onClick={() => report(store.buyStorage(kind), `${cfg.name} expanded!`)}
                  >
                    {maxed ? (
                      'Max'
                    ) : (
                      <>
                        <Icon name="gem" size={13} /> {f.num(cost)}
                      </>
                    )}
                  </Button>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>

      <Panel title="Not Sold Here" icon="compass" accent="#2dd4bf" accent2="#4ade80">
        <p className="muted small">These Artifacts can't be bought. Expedition exclusives drop from Expeditions (Phase 5); milestone items come from Rebirths.</p>
        <div className="shop-exclusives">
          {ARTIFACTS.filter((a) => a.source !== 'shop').map((def) => {
            const view = viewItem('artifact', def.id)!;
            const found = !!game.artifacts.found[def.id];
            return (
              <div key={def.id} className="shop-exclusive" style={rarityStyle(def.rarity)}>
                <ItemPortrait item={view} size={44} hidden={!found} />
                <div>
                  <strong>{found ? def.name : '???'}</strong>
                  <span className={`source-tag source-tag--${def.source}`}>{def.source === 'expedition' ? 'Expedition exclusive' : 'Rebirth milestone'}</span>
                </div>
              </div>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}
