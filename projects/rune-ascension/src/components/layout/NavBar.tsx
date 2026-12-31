import { getNavBadges } from '../../systems/navBadges';
import type { CSSProperties } from 'react';
import { NAV_ITEMS, type PageId } from '../../config/navigation';
import { useGame } from '../../hooks/useGame';
import { playSfx } from '../../utils/audio';
import { formatTimeAgo } from '../../utils/format';
import { Icon } from '../ui/Icon';

interface NavBarProps {
  page: PageId;
  onNavigate: (page: PageId) => void;
}

/** Sidebar on desktop, scrolling bottom bar on mobile (same markup, CSS decides). */
export function NavBar({ page, onNavigate }: NavBarProps) {
  const game = useGame();
  const badges = getNavBadges(game, game.lastTick);
  return (
    <nav className="nav" aria-label="Main">
      <div className="nav__brand">
        <img src="./rune.svg" alt="" className="nav__logo" />
        <div>
          <div className="nav__title">Rune Ascension</div>
          <div className="nav__subtitle">Incremental Rune Simulator</div>
        </div>
      </div>

      <ul className="nav__list">
        {NAV_ITEMS.map((item) => {
          const active = item.id === page;
          return (
            <li key={item.id}>
              <button
                type="button"
                className={`nav__item ${active ? 'nav__item--active' : ''} ${item.available ? '' : 'nav__item--locked'}`}
                style={{ '--accent': item.accent, '--accent-2': item.accent2 } as CSSProperties}
                onClick={() => {
                  playSfx('open');
                  onNavigate(item.id);
                }}
                aria-current={active ? 'page' : undefined}
                title={item.available ? item.label : `${item.label} (arrives in Phase ${item.phase})`}
              >
                <span className="nav__icon">
                  <Icon name={item.icon} size={22} />
                </span>
                <span className="nav__label">{item.label}</span>
                {badges[item.id] !== undefined && (
                  <span className={`nav__badge ${badges[item.id] === 'dot' ? 'nav__badge--dot' : ''}`} aria-label="Needs attention">
                    {badges[item.id] === 'dot' ? '' : badges[item.id]}
                  </span>
                )}
                {!item.available && (
                  <span className="nav__lock">
                    <Icon name="lock" size={12} strokeWidth={2.5} />
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="nav__footer">
        <Icon name="save" size={14} />
        <span>{game.lastSaved ? `Saved ${formatTimeAgo(game.lastTick - game.lastSaved)}` : 'Not saved yet'}</span>
      </div>
    </nav>
  );
}
