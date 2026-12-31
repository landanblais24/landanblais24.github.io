import type { CSSProperties } from 'react';
import { ECONOMY, GAME_LOOP } from '../config/economy';
import { NAV_BY_ID, NAV_ITEMS, type PageId } from '../config/navigation';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { Icon, type IconName } from '../components/ui/Icon';
import { Panel } from '../components/ui/Panel';
import { getPendingRolls, getRunFullAt } from '../systems/expeditions';
import { RingTimer } from '../components/ui/RingTimer';
import { useFormat, useGame, useMultipliers, useStore } from '../hooks/useGame';
import { getCashPerSecond, getGemIntervalMs, getGemsPerPayout } from '../systems/currency';
import { getMaxOfflineMs } from '../systems/upgradeEffects';
import { formatClock, formatDuration, formatTimeAgo } from '../utils/format';

interface LayerCardProps {
  icon: IconName;
  name: string;
  count: string;
  bonus: string;
  onOpen: () => void;
  accent: string;
  accent2: string;
}

function LayerCard({ icon, name, count, bonus, onOpen, accent, accent2 }: LayerCardProps) {
  return (
    <div className="layer-card" style={{ '--accent': accent, '--accent-2': accent2 } as CSSProperties}>
      <span className="layer-card__icon">
        <Icon name={icon} size={26} />
      </span>
      <div className="layer-card__body">
        <span className="layer-card__name">{name}</span>
        <span className="layer-card__count">{count}</span>
        <span className="layer-card__bonus">{bonus}</span>
      </div>
      <Button variant="ghost" size="sm" onClick={onOpen}>
        Open
      </Button>
    </div>
  );
}

export function HomePage({ onNavigate }: { onNavigate: (page: PageId) => void }) {
  const store = useStore();
  const game = useGame();
  const m = useMultipliers();
  const f = useFormat();

  const cps = getCashPerSecond(game, m);
  const interval = getGemIntervalMs(game, m);
  const perPayout = getGemsPerPayout(game, m);
  const now = game.lastTick;
  const sinceSave = game.lastSaved ? now - game.lastSaved : null;
  const builtCount = NAV_ITEMS.filter((i) => i.available).length;

  const saveNow = () => {
    if (store.save()) store.toast('Game saved', 'success');
    else store.toast('Could not save: browser storage is unavailable', 'error');
  };

  // Expeditions: soonest reward among troops whose loot is not full yet.
  const nowMs = Date.now();
  const runs = Object.values(game.expeditions.runs);
  const active = runs.filter((r) => nowMs < getRunFullAt(game, r));
  const pendingRolls = getPendingRolls(game);
  let expeditionLabel = 'Expeditions';
  let expeditionValue = 'none running';
  if (active.length > 0) {
    expeditionLabel = `Next Expedition reward (${f.count(pendingRolls)} waiting)`;
    expeditionValue = formatClock(Math.min(...active.map((r) => r.nextRewardAt)) - nowMs);
  } else if (runs.length > 0) {
    expeditionLabel = 'Expedition loot';
    expeditionValue = 'full, claim it';
  }

  return (
    <div className="page">
      <PageHeader item={NAV_BY_ID.home} />

      <div className="home-grid">
        <Panel className="hero" title="Cash Production" icon="cash" accent="#4ade80" accent2="#22d3ee">
          <div className="hero__rate">
            <span className="hero__rate-value">${f.num(cps)}</span>
            <span className="hero__rate-unit">per second</span>
          </div>
          <div className="hero__balance">
            Balance <strong>${f.num(game.currencies.cash)}</strong>
          </div>
          <div className="chip-row">
            <span className="chip" style={{ '--accent': '#4ade80' } as CSSProperties}>
              Cash {f.mult(m.cash.total)}
            </span>
            <span className="chip" style={{ '--accent': '#38bdf8' } as CSSProperties}>
              Gems {f.mult(m.gems.total)}
            </span>
            <span className="chip" style={{ '--accent': '#c084fc' } as CSSProperties}>
              Gem Speed {f.mult(m.gemSpeed.total)}
            </span>
            <span className="chip" style={{ '--accent': '#facc15' } as CSSProperties}>
              Rune Luck {f.mult(m.runeLuck.total)}
            </span>
          </div>
          <p className="muted small">
            Base income is ${f.num(ECONOMY.cash.basePerSecond)}/s. Runes, Pets, Artifacts and Rebirths multiply it as you
            unlock them.
          </p>
        </Panel>

        <Panel className="gem-forge" title="Gem Forge" icon="gem" accent="#38bdf8" accent2="#c084fc">
          <div className="gem-forge__body">
            <RingTimer value={game.gemTimer.progressMs / interval} size={156}>
              <Icon name="gem" size={30} className="gem-forge__icon" />
              <span className="gem-forge__clock">{formatClock(interval - game.gemTimer.progressMs)}</span>
              <span className="gem-forge__next">+{f.num(perPayout)} Gems</span>
            </RingTimer>
            <dl className="kv">
              <div>
                <dt>Payout</dt>
                <dd>{f.num(perPayout)} Gems</dd>
              </div>
              <div>
                <dt>Every</dt>
                <dd>{formatDuration(interval)}</dd>
              </div>
              <div>
                <dt>Payouts so far</dt>
                <dd>{f.count(game.stats.gemPayouts)}</dd>
              </div>
              <div>
                <dt>Lifetime Gems</dt>
                <dd>{f.num(game.stats.totalGemsEarned)}</dd>
              </div>
            </dl>
          </div>
        </Panel>

        <Panel className="timers" title="Timers" icon="clock" accent="#818cf8" accent2="#22d3ee">
          <ul className="timer-list">
            <li>
              <Icon name="gem" size={18} />
              <span>Next Gem payout</span>
              <strong>{formatClock(interval - game.gemTimer.progressMs)}</strong>
            </li>
            <li>
              <Icon name="compass" size={18} />
              <span>{expeditionLabel}</span>
              <strong>{expeditionValue}</strong>
            </li>
            <li>
              <Icon name="save" size={18} />
              <span>Last save</span>
              <strong>{sinceSave === null ? 'never' : formatTimeAgo(sinceSave)}</strong>
            </li>
            <li>
              <Icon name="clock" size={18} />
              <span>Autosave every</span>
              <strong>{formatDuration(GAME_LOOP.autosaveIntervalMs)}</strong>
            </li>
            <li>
              <Icon name="moon" size={18} />
              <span>Offline earnings cap</span>
              <strong>{formatDuration(getMaxOfflineMs(game))}</strong>
            </li>
            <li>
              <Icon name="sparkle" size={18} />
              <span>Time played</span>
              <strong>{formatDuration(game.stats.playTimeMs)}</strong>
            </li>
          </ul>
          <Button variant="ghost" size="sm" icon="save" onClick={saveNow}>
            Save now
          </Button>
        </Panel>

        <Panel className="layers" title="Ascension Layers" icon="ultra" accent="#fb923c" accent2="#e879f9">
          <div className="layer-list">
            <LayerCard
              icon="rebirth"
              name="Rebirths"
              count={f.num(game.progression.rebirths)}
              bonus={`Cash ${f.mult(m.cash.bySource.rebirths)} · gain more by going over the requirement`}
              onOpen={() => onNavigate('rebirth')}
              accent="#fb923c"
              accent2="#f43f5e"
            />
            <LayerCard
              icon="prestige"
              name="Prestiges"
              count={f.num(game.progression.prestiges)}
              bonus={`Cash bonus grows with each Prestige · now ${f.mult(m.cash.bySource.prestiges)}`}
              onOpen={() => onNavigate('prestige')}
              accent="#facc15"
              accent2="#fb923c"
            />
            <LayerCard
              icon="ultra"
              name="Ultra Prestiges"
              count={f.num(game.progression.ultraPrestiges)}
              bonus={`Cash, Gems, Bulk & Luck · now ${f.mult(m.cash.bySource.ultraPrestiges)}`}
              onOpen={() => onNavigate('prestige')}
              accent="#f43f5e"
              accent2="#e879f9"
            />
          </div>
        </Panel>

        <Panel
          className="roadmap"
          title="Systems"
          icon="rune"
          accent="#a78bfa"
          accent2="#38bdf8"
          actions={
            <span className="muted small">
              {builtCount}/{NAV_ITEMS.length} online
            </span>
          }
        >
          <div className="system-grid">
            {NAV_ITEMS.filter((i) => i.id !== 'home').map((item) => (
              <button
                key={item.id}
                type="button"
                className={`system-tile ${item.available ? '' : 'system-tile--locked'}`}
                style={{ '--accent': item.accent, '--accent-2': item.accent2 } as CSSProperties}
                onClick={() => onNavigate(item.id)}
              >
                <Icon name={item.icon} size={24} />
                <span className="system-tile__name">{item.label}</span>
                <span className="system-tile__state">{item.available ? 'Open' : `Phase ${item.phase}`}</span>
              </button>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
