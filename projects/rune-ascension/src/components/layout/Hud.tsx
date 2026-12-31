import type { CSSProperties, ReactNode } from 'react';
import { useFormat, useGame, useMultipliers } from '../../hooks/useGame';
import { getCashPerSecond, getGemIntervalMs, getGemsPerPayout } from '../../systems/currency';
import { formatClock } from '../../utils/format';
import { Icon, type IconName } from '../ui/Icon';

interface PillProps {
  id?: string;
  icon: IconName;
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  accent: string;
  accent2: string;
  progress?: number;
  dim?: boolean;
}

function HudPill({ id, icon, label, value, sub, accent, accent2, progress, dim }: PillProps) {
  return (
    <div id={id} className={`hud-pill ${dim ? 'hud-pill--dim' : ''}`} style={{ '--accent': accent, '--accent-2': accent2 } as CSSProperties}>
      <span className="hud-pill__icon">
        <Icon name={icon} size={20} />
      </span>
      <div className="hud-pill__text">
        <span className="hud-pill__label">{label}</span>
        <span className="hud-pill__value">{value}</span>
        {sub && <span className="hud-pill__sub">{sub}</span>}
      </div>
      {progress !== undefined && (
        <span className="hud-pill__progress">
          <span style={{ width: `${Math.min(100, progress * 100)}%` }} />
        </span>
      )}
    </div>
  );
}

/** Top bar: every currency, the reset layers and the headline multiplier. */
export function Hud() {
  const game = useGame();
  const m = useMultipliers();
  const f = useFormat();
  const cps = getCashPerSecond(game, m);
  const interval = getGemIntervalMs(game, m);
  const gemProgress = game.gemTimer.progressMs / interval;
  const { rebirths, prestiges, ultraPrestiges } = game.progression;

  return (
    <header className="hud">
      <div className="hud__group hud__group--currencies">
        <HudPill
          id="hud-cash"
          icon="cash"
          label="Cash"
          value={`$${f.num(game.currencies.cash)}`}
          sub={`+$${f.num(cps)}/s`}
          accent="#4ade80"
          accent2="#22d3ee"
        />
        <HudPill
          id="hud-gems"
          icon="gem"
          label="Gems"
          value={f.num(game.currencies.gems)}
          sub={`+${f.num(getGemsPerPayout(game, m))} in ${formatClock(interval - game.gemTimer.progressMs)}`}
          accent="#38bdf8"
          accent2="#c084fc"
          progress={gemProgress}
        />
        <HudPill
          icon="shard"
          label="Shards"
          value={f.num(game.currencies.passiveShards)}
          accent="#f472b6"
          accent2="#a78bfa"
          dim={game.currencies.passiveShards === 0}
        />
      </div>
      <div className="hud__group hud__group--layers">
        <HudPill icon="rebirth" label="Rebirths" value={f.num(rebirths)} accent="#fb923c" accent2="#f43f5e" dim={rebirths === 0} />
        <HudPill
          icon="prestige"
          label="Prestiges"
          value={f.num(prestiges)}
          sub={game.stats.totalPrestigePoints > 0 ? `${f.count(game.progression.prestigePoints)} PP` : undefined}
          accent="#facc15"
          accent2="#fb923c"
          dim={prestiges === 0 && game.stats.totalPrestiges === 0}
        />
        <HudPill icon="ultra" label="Ultra" value={f.num(ultraPrestiges)} accent="#f43f5e" accent2="#e879f9" dim={ultraPrestiges === 0} />
        <HudPill icon="sparkle" label="Cash Multi" value={f.mult(m.cash.total)} accent="#a78bfa" accent2="#7dd3fc" />
      </div>
    </header>
  );
}
