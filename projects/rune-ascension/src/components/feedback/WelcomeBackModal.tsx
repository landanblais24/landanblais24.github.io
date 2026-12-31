import type { CSSProperties } from 'react';
import { useFormat, useSnapshot, useStore } from '../../hooks/useGame';
import { formatDuration } from '../../utils/format';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Modal } from '../ui/Modal';

/** Shows what was earned while the player was away. Rewards are already applied. */
export function WelcomeBackModal() {
  const store = useStore();
  const { away } = useSnapshot();
  const f = useFormat();
  if (!away) return null;

  const close = () => store.dismissAway();

  return (
    <Modal
      open
      onClose={close}
      title={
        <>
          <Icon name="moon" size={22} /> Welcome back!
        </>
      }
      accent="#818cf8"
      accent2="#22d3ee"
      footer={
        <Button variant="primary" size="lg" sound="reward" onClick={close}>
          Continue
        </Button>
      }
    >
      <p className="muted">
        You were away for <strong>{formatDuration(away.awayMs)}</strong>.
        {away.capped && (
          <>
            {' '}
            Offline progress is capped at <strong>{formatDuration(away.capMs)}</strong>, so{' '}
            {formatDuration(away.simulatedMs)} was credited.
          </>
        )}
      </p>
      <div className="reward-grid">
        <div className="reward-card" style={{ '--accent': '#4ade80' } as CSSProperties}>
          <Icon name="cash" size={30} />
          <span className="reward-card__value">${f.num(away.gains.cash)}</span>
          <span className="reward-card__label">Cash earned</span>
        </div>
        <div className="reward-card" style={{ '--accent': '#38bdf8' } as CSSProperties}>
          <Icon name="gem" size={30} />
          <span className="reward-card__value">{f.num(away.gains.gems)}</span>
          <span className="reward-card__label">
            Gems from {f.count(away.gains.gemPayouts)} payout{away.gains.gemPayouts === 1 ? '' : 's'}
          </span>
        </div>
        {away.expeditionRolls > 0 && (
          <div className="reward-card" style={{ '--accent': '#22d3ee' } as CSSProperties}>
            <Icon name="compass" size={30} />
            <span className="reward-card__value">{f.count(away.expeditionRolls)}</span>
            <span className="reward-card__label">Expedition rewards waiting to be claimed</span>
          </div>
        )}
      </div>
    </Modal>
  );
}
