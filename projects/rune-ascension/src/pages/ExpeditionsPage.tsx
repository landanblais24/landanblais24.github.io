import { useState, type CSSProperties } from 'react';
import { DIFFICULTIES, type DifficultyId } from '../config/expeditions';
import { NAV_BY_ID } from '../config/navigation';
import { TROOP_CONFIG, TROOPS } from '../config/troops';
import { ExpeditionRow } from '../components/expeditions/ExpeditionRow';
import { TroopCard } from '../components/expeditions/expeditionUi';
import { TroopPickerModal } from '../components/expeditions/TroopPickerModal';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { Icon } from '../components/ui/Icon';
import { Panel } from '../components/ui/Panel';
import { useFormat, useGame, useMultipliers, useStore } from '../hooks/useGame';
import { getPendingRolls, getRunCapMs } from '../systems/expeditions';
import { getTroopCost, getTroopLevel, getTroopSlots, troopPowerAt, type TroopFailure } from '../systems/troops';
import { playSfx } from '../utils/audio';
import { formatDuration } from '../utils/format';

const TROOP_FAILURES: Record<TroopFailure, string> = {
  unknown: 'Unknown troop.',
  maxed: 'That troop is fully trained.',
  funds: 'Not enough Cash.',
};

export function ExpeditionsPage() {
  const store = useStore();
  const game = useGame();
  const m = useMultipliers();
  const f = useFormat();
  const [picking, setPicking] = useState<DifficultyId | null>(null);
  const now = Date.now();

  const running = Object.keys(game.expeditions.runs).length;
  const slots = getTroopSlots(game);
  const pending = getPendingRolls(game);
  // Show recruited troops plus the next two to aim for.
  const nextIndex = TROOPS.findIndex((t) => !getTroopLevel(game, t.id));
  const visible = TROOPS.filter((t, i) => getTroopLevel(game, t.id) > 0 || (nextIndex >= 0 && i >= nextIndex && i < nextIndex + 2));

  const train = (id: string) => {
    const failure = store.upgradeTroop(id);
    if (failure) {
      playSfx('error');
      store.toast(TROOP_FAILURES[failure], 'error');
    } else {
      playSfx('reward');
    }
  };

  return (
    <div className="page">
      <PageHeader item={NAV_BY_ID.expeditions} />

      <div className="collection-bar">
        <span className="chip" style={{ '--accent': '#22d3ee' } as CSSProperties}>
          Deployed {running}/{slots}
        </span>
        <span className="chip" style={{ '--accent': '#e879f9' } as CSSProperties}>
          <Icon name="shard" size={14} /> {f.num(game.currencies.passiveShards)} Shards
        </span>
        <span className="chip" style={{ '--accent': '#818cf8' } as CSSProperties}>
          <Icon name="clock" size={14} /> Max loot time {formatDuration(getRunCapMs(game))}
        </span>
        <span className="chip" style={{ '--accent': '#f472b6' } as CSSProperties}>
          Loot {f.mult(m.expeditionRewards.total)} · Speed {f.mult(m.expeditionSpeed.total)}
        </span>
      </div>

      <div className="exp-list">
        {DIFFICULTIES.map((d) => (
          <ExpeditionRow key={d.id} difficulty={d} now={now} onPick={() => setPicking(d.id)} />
        ))}
      </div>

      <div className="exp-claim-bar">
        <span className="muted small">
          Expeditions keep going while the game is closed. Loot piles up for at most {formatDuration(getRunCapMs(game))} after each
          claim (the max offline time); after that a troop waits until you claim.
        </span>
        <Button
          size="lg"
          icon="check"
          disabled={running === 0}
          sound={null}
          onClick={() => {
            const summary = store.claimAllExpeditions();
            if (summary.rolls === 0) store.toast('Nothing to claim yet.', 'info');
          }}
        >
          Claim All{pending > 0 ? ` (${f.count(pending)})` : ''}
        </Button>
      </div>

      <Panel
        title="Barracks"
        icon="shield"
        accent="#fb923c"
        accent2="#facc15"
        actions={<span className="muted small">Troops are recruited and trained with Cash and kept through Rebirths.</span>}
      >
        <div className="troop-grid troop-grid--barracks">
          {visible.map((t) => {
            const level = getTroopLevel(game, t.id);
            const maxed = level >= TROOP_CONFIG.maxLevel;
            const cost = getTroopCost(t.id, level);
            return (
              <TroopCard key={t.id} troopId={t.id} note={level === 0 ? 'Not recruited' : undefined}>
                {level > 0 && !maxed && (
                  <span className="muted small">
                    Next level: {f.num(troopPowerAt(t.id, level + 1))} Power
                  </span>
                )}
                <Button variant="cash" size="sm" disabled={maxed || game.currencies.cash < cost} onClick={() => train(t.id)} sound={null}>
                  {maxed ? 'Fully trained' : `${level === 0 ? 'Recruit' : 'Train'} $${f.num(cost)}`}
                </Button>
              </TroopCard>
            );
          })}
        </div>
        {nextIndex >= 0 && TROOPS.length - nextIndex > 2 && (
          <p className="muted small barracks-more">{TROOPS.length - nextIndex - 2} more troops appear as you recruit.</p>
        )}
      </Panel>

      <TroopPickerModal difficulty={picking} onClose={() => setPicking(null)} />
    </div>
  );
}
