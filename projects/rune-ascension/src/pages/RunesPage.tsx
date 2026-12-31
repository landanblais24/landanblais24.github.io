import { useState, type CSSProperties } from 'react';
import { CATEGORY_BY_ID, isRuneCategoryId, TOTAL_RUNES, type RuneCategoryId } from '../config/runes';
import { NAV_BY_ID } from '../config/navigation';
import { PageHeader } from '../components/layout/PageHeader';
import { CategoryTabs } from '../components/runes/CategoryTabs';
import { RuneAltar } from '../components/runes/RuneAltar';
import { RuneCard } from '../components/runes/RuneCard';
import { RuneDetailModal } from '../components/runes/RuneDetailModal';
import { Panel } from '../components/ui/Panel';
import { useFormat, useGame, useGameEvent, useMultipliers, useStore } from '../hooks/useGame';
import { getCategoryRunes, getCategoryStatus, getCollectionProgress, selectCategory, getRuneLevelBonus } from '../systems/runes';

let flashCounter = 1;

export function RunesPage() {
  const store = useStore();
  const game = useGame();
  const m = useMultipliers();
  const f = useFormat();
  const levelBonus = getRuneLevelBonus(game);
  const [detail, setDetail] = useState<string | null>(null);
  const [flashes, setFlashes] = useState<Record<string, number>>({});

  const categoryId: RuneCategoryId = isRuneCategoryId(game.runes.selectedCategory) ? game.runes.selectedCategory : 'basic';
  const category = CATEGORY_BY_ID[categoryId];
  const status = getCategoryStatus(game, category);
  const entries = getCategoryRunes(game, categoryId, m);
  const total = getCollectionProgress(game);
  const inCategory = getCollectionProgress(game, categoryId);

  // Pulse the cards of runes that were just rolled.
  useGameEvent((event) => {
    if (event.type !== 'runes') return;
    setFlashes((prev) => {
      const next = { ...prev };
      for (const d of event.summary.drops) next[d.runeId] = flashCounter++;
      return next;
    });
  });

  return (
    <div className="page">
      <PageHeader item={NAV_BY_ID.runes} />

      <div className="collection-bar">
        <span className="chip" style={{ '--accent': '#a78bfa' } as CSSProperties}>
          Discovered {total.discovered}/{TOTAL_RUNES}
        </span>
        <span className="chip" style={{ '--accent': '#22d3ee' } as CSSProperties}>
          Maxed {total.maxed}
        </span>
        <span className="chip" style={{ '--accent': '#4ade80' } as CSSProperties}>
          Opened {f.count(game.runes.totalOpened)}
        </span>
        <span className="chip" style={{ '--accent': '#facc15' } as CSSProperties}>
          Rune Cash bonus {f.mult(m.cash.bySource.runes)}
        </span>
      </div>

      <CategoryTabs selected={categoryId} onSelect={(id) => store.update((s) => selectCategory(s, id))} />

      <div className="runes-layout">
        <RuneAltar category={category} status={status} />

        <Panel
          className="rune-collection"
          title={`${category.name} Runes`}
          icon="rune"
          accent={category.color}
          accent2={category.color2}
          actions={
            <span className="muted small">
              {inCategory.discovered}/{inCategory.total} found · {inCategory.maxed} maxed
            </span>
          }
        >
          <div className="rune-grid">
            {entries.map(({ rune, chance, missing }) => (
              <RuneCard
                key={rune.id}
                rune={rune}
                owned={game.runes.owned[rune.id]}
                chance={chance}
                missing={missing}
                flash={flashes[rune.id]}
                onSelect={setDetail}
                levelBonus={levelBonus}
              />
            ))}
          </div>
        </Panel>
      </div>

      <RuneDetailModal runeId={detail} onClose={() => setDetail(null)} />
    </div>
  );
}
