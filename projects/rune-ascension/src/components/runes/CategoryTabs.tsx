import type { CSSProperties } from 'react';
import { RUNE_CATEGORIES, type RuneCategoryId } from '../../config/runes';
import { useFormat, useGame } from '../../hooks/useGame';
import { getCategoryStatus, getCollectionProgress } from '../../systems/runes';
import { playSfx } from '../../utils/audio';
import { Icon } from '../ui/Icon';
import { describeRequirement } from './runeUi';

interface CategoryTabsProps {
  selected: string;
  onSelect: (id: RuneCategoryId) => void;
}

export function CategoryTabs({ selected, onSelect }: CategoryTabsProps) {
  const game = useGame();
  const f = useFormat();
  return (
    <div className="cat-tabs" role="tablist" aria-label="Rune categories">
      {RUNE_CATEGORIES.map((category) => {
        const status = getCategoryStatus(game, category);
        const progress = getCollectionProgress(game, category.id);
        const active = category.id === selected;
        return (
          <button
            key={category.id}
            type="button"
            role="tab"
            aria-selected={active}
            title={status.unlocked ? category.name : `${category.name}: ${describeRequirement(status, f)}`}
            className={`cat-tab ${active ? 'cat-tab--active' : ''} ${status.unlocked ? '' : 'cat-tab--locked'}`}
            style={{ '--accent': category.color, '--accent-2': category.color2 } as CSSProperties}
            onClick={() => {
              playSfx('click');
              onSelect(category.id);
            }}
          >
            <span className="cat-tab__glyph">{status.unlocked ? category.glyph : <Icon name="lock" size={16} strokeWidth={2.5} />}</span>
            <span className="cat-tab__text">
              <span className="cat-tab__name">{category.name}</span>
              <span className="cat-tab__count">
                {progress.discovered}/{progress.total} found
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
