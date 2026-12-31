import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CAPSULE_BY_ID, type CapsuleId } from '../../config/pets';
import { RARITY_INFO } from '../../data/rarities';
import type { ClaimSummary } from '../../systems/expeditions';
import { useFormat, useGame, useGameEvent, useStore } from '../../hooks/useGame';
import { playRarity, playSfx } from '../../utils/audio';
import { ItemPortrait, StatLines, viewItem, type ItemKind } from '../items/itemUi';
import { CapsuleArt, useHatch } from '../pets/CapsulePanel';
import { Button } from '../ui/Button';

interface RevealItem {
  kind: ItemKind;
  id: string;
  isNew: boolean;
  deleted: boolean;
}

type Source = { type: 'capsule'; id: CapsuleId } | { type: 'cache' } | { type: 'loot'; summary: ClaimSummary };

interface Reveal {
  key: number;
  source: Source;
  count: number;
  items: RevealItem[];
}

const SHAKE_MS = 900;
let revealKey = 1;

/** Full-screen reveal for Capsules, Artifact Caches and Expedition loot (Passive rolls reveal on the Passives page). */
export function RewardReveal() {
  const store = useStore();
  const game = useGame();
  const f = useFormat();
  const hatch = useHatch();
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [opened, setOpened] = useState(false);

  useGameEvent((event) => {
    const key = revealKey++;
    if (event.type === 'hatch') {
      setReveal({
        key,
        source: { type: 'capsule', id: event.capsuleId },
        count: event.results.length,
        items: event.results.map((r) => ({ kind: 'pet', id: r.petId, isNew: r.isNew, deleted: r.uid === null })),
      });
    } else if (event.type === 'artifact' && event.source === 'cache') {
      const ids = event.artifactIds ?? [event.artifactId];
      setReveal({ key, source: { type: 'cache' }, count: ids.length, items: ids.map((id) => ({ kind: 'artifact' as const, id, isNew: false, deleted: false })) });
    } else if (event.type === 'loot') {
      const s = event.summary;
      const items: RevealItem[] = [
        ...s.artifacts.map((id) => ({ kind: 'artifact' as const, id, isNew: false, deleted: false })),
        ...s.passives.map((id) => ({ kind: 'passive' as const, id, isNew: false, deleted: false })),
      ];
      if (items.length > 0) {
        setReveal({ key, source: { type: 'loot', summary: s }, count: 1, items });
      } else {
        playSfx('reward');
        store.toast(`${event.retrieved ? 'Troop is back' : 'Claimed'}: ${lootText(s, f)}`, 'success');
      }
    }
  });

  // Shake first, then crack open with a sound that matches the best result.
  useEffect(() => {
    if (!reveal) return;
    setOpened(false);
    playSfx('open');
    const delay = game.settings.reducedMotion || reveal.source.type === 'loot' ? 0 : SHAKE_MS;
    const timer = window.setTimeout(() => {
      setOpened(true);
      const best = Math.max(...reveal.items.map((i) => RARITY_INFO[viewItem(i.kind, i.id)?.rarity ?? 'common'].tier));
      playRarity(best);
    }, delay);
    return () => window.clearTimeout(timer);
    // Only re-run for a new reveal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reveal?.key]);

  useEffect(() => {
    if (!reveal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') setReveal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [reveal]);

  if (!reveal) return null;
  const { source } = reveal;
  const capsule = source.type === 'capsule' ? CAPSULE_BY_ID[source.id] : null;
  const colors = capsule ?? (source.type === 'loot' ? { color: '#22d3ee', color2: '#4ade80' } : { color: '#facc15', color2: '#fb923c' });
  const accent = { '--c1': colors.color, '--c2': colors.color2 } as CSSProperties;

  let title = 'Artifact Cache opened!';
  if (capsule) title = `${capsule.name} hatched!`;
  if (source.type === 'loot') title = 'Expedition loot!';

  let shaker: ReactNode = <span className="hatch-reveal__cache">?</span>;
  if (capsule) shaker = <CapsuleArt id={capsule.id} size={180} shaking />;

  let again: ReactNode = null;
  if (capsule) {
    again = (
      <Button variant="gem" disabled={game.currencies.gems < capsule.cost * reveal.count} onClick={() => hatch(capsule.id, reveal.count)} sound={null}>
        Hatch x{reveal.count} again
      </Button>
    );
  }

  const many = reveal.items.length > 3;

  return createPortal(
    <div className="hatch-reveal" style={accent} role="dialog" aria-modal="true" aria-label="Reward">
      {!opened ? (
        <div className="hatch-reveal__shaker">{shaker}</div>
      ) : (
        <div className="hatch-reveal__content">
          <div className="hatch-reveal__burst" />
          <h2 className="hatch-reveal__title">{title}</h2>
          {source.type === 'loot' && <p className="hatch-reveal__loot">{lootText(source.summary, f)}</p>}
          <div className={`hatch-reveal__grid ${many ? 'hatch-reveal__grid--many' : ''}`}>
            {reveal.items.map((entry, i) => {
              const view = viewItem(entry.kind, entry.id);
              if (!view) return null;
              const info = RARITY_INFO[view.rarity];
              return (
                <div
                  key={`${reveal.key}-${i}`}
                  className={`reveal-card reveal-card--t${info.tier} ${entry.deleted ? 'reveal-card--deleted' : ''}`}
                  style={{ '--r': info.color, '--rg': info.glow, animationDelay: `${i * 70}ms` } as CSSProperties}
                >
                  {entry.isNew && <span className="reveal-card__new">NEW</span>}
                  <ItemPortrait item={view} size={many ? 56 : 84} />
                  <strong>{view.name}</strong>
                  <span className="reveal-card__rarity">{info.label}</span>
                  {!many && <StatLines stats={view.stats} compact />}
                  {entry.deleted && <span className="reveal-card__auto">Auto-deleted</span>}
                </div>
              );
            })}
          </div>
          <div className="hatch-reveal__actions">
            {again}
            <Button variant="ghost" onClick={() => setReveal(null)}>
              Continue
            </Button>
          </div>
          {capsule && !store.state.pets.equipped.length && <p className="muted small">Tip: open Pets and press Equip Best to use them.</p>}
        </div>
      )}
    </div>,
    document.body,
  );
}

type Fmt = ReturnType<typeof useFormat>;

/** "$1.2M, 40 Gems, 12 Shards (+150 Gems from full storage)" */
export function lootText(s: ClaimSummary, f: Fmt): string {
  const parts: string[] = [];
  if (s.cash > 0) parts.push(`$${f.num(s.cash)}`);
  if (s.gems > 0) parts.push(`${f.num(s.gems)} Gems`);
  if (s.shards > 0) parts.push(`${f.num(s.shards)} Shards`);
  const items = s.artifacts.length + s.passives.length;
  if (items > 0) parts.push(`${items} item${items === 1 ? '' : 's'}`);
  let text = parts.length ? parts.join(', ') : 'nothing yet';
  if (s.salvagedGems > 0 || s.salvagedShards > 0) text += ' (storage full: extra items were salvaged)';
  return text;
}

