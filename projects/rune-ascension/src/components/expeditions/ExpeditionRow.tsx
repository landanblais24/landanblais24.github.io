import { getUnlockRebirths } from '../../systems/prestigeEffects';
import type { CSSProperties } from 'react';
import { type DifficultyDef } from '../../config/expeditions';
import { TROOP_BY_ID } from '../../config/troops';
import { useFormat, useGame, useStore } from '../../hooks/useGame';
import { getCashPerSecond } from '../../systems/currency';
import {
  getLootMultiplier,
  getRewardInterval,
  getRewardOdds,
  getRunCapMs,
  getRunFullAt,
  isDifficultyUnlocked,
  lootIsEmpty,
} from '../../systems/expeditions';
import { getTroopSlots } from '../../systems/troops';
import { computeMultipliers } from '../../systems/multipliers';
import { formatClock, formatDuration } from '../../utils/format';
import { ItemPortrait, viewItem } from '../items/itemUi';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { ProgressBar } from '../ui/ProgressBar';
import { RewardChip, TroopPortrait } from './expeditionUi';

interface Props {
  difficulty: DifficultyDef;
  now: number;
  onPick: () => void;
}

export function ExpeditionRow({ difficulty: d, now, onPick }: Props) {
  const store = useStore();
  const game = useGame();
  const f = useFormat();
  const run = game.expeditions.runs[d.id];
  const unlocked = isDifficultyUnlocked(game, d.id);
  const troopId = run?.troopId ?? null;
  const odds = getRewardOdds(game, d.id, troopId);
  // Base loot for an empty row: what a troop without bonuses would get.
  const lootMult = troopId ? getLootMultiplier(game, d.id, troopId) : computeMultipliers(game).expeditionRewards.total;
  const slotsFull = Object.keys(game.expeditions.runs).length >= getTroopSlots(game);

  const style = { '--d1': d.color, '--d2': d.color2 } as CSSProperties;

  if (!unlocked) {
    return (
      <div className="exp-row exp-row--locked" style={style}>
        <div className="exp-row__difficulty">
          <h3>{d.name}</h3>
          <span className="exp-row__req">
            <Icon name="lock" size={14} /> Requires {f.count(d.rebirths)} Rebirth{d.rebirths === 1 ? '' : 's'}
          </span>
        </div>
        <p className="muted small exp-row__locked-text">
          {f.count(d.rebirths - getUnlockRebirths(game))} more Rebirth{d.rebirths - getUnlockRebirths(game) === 1 ? '' : 's'} to open. Rewards roll every{' '}
          {formatDuration(d.intervalMs)} and need {f.num(d.power)} Power.
        </p>
      </div>
    );
  }

  let body;
  if (run && troopId) {
    const fullAt = getRunFullAt(game, run);
    const cap = getRunCapMs(game);
    const full = now >= fullAt;
    const interval = getRewardInterval(game, d.id, troopId);
    const loot = run.loot;
    const cash = loot.cashMinutes * 60 * getCashPerSecond(game);
    const hasLoot = !lootIsEmpty(loot);
    body = (
      <>
        <div className="exp-row__troop">
          <TroopPortrait troopId={troopId} size={58} level={game.expeditions.troops[troopId]} />
          <span className="exp-row__troop-name">{TROOP_BY_ID[troopId].name}</span>
        </div>
        <div className="exp-row__timers">
          <div>
            <span className="muted small">{full ? 'Loot full' : 'Next reward in'}</span>
            <strong className={full ? 'exp-row__full' : ''}>{full ? 'Claim to continue' : formatClock(run.nextRewardAt - now)}</strong>
          </div>
          <div>
            <span className="muted small">Running for</span>
            <strong>{formatDuration(now - run.startedAt)}</strong>
          </div>
          <ProgressBar
            value={Math.min(1, (now - run.claimedAt) / cap)}
            color={d.color}
            color2={d.color2}
            height={10}
            instant
          />
          <span className="muted small">
            Loot space {formatDuration(Math.max(0, fullAt - now))} left · 1 reward / {formatDuration(interval)}
          </span>
        </div>
        <div className="exp-row__loot">
          <span className="muted small">Obtained ({f.count(run.rolls)})</span>
          <div className="exp-row__loot-items">
            {!hasLoot && <span className="muted small">Nothing yet</span>}
            {loot.cashMinutes > 0 && (
              <span className="loot-pill loot-pill--cash" title={`${f.num(loot.cashMinutes)} minutes of income`}>
                <Icon name="cash" size={14} /> ${f.num(cash)}
              </span>
            )}
            {loot.gems > 0 && (
              <span className="loot-pill loot-pill--gems">
                <Icon name="gem" size={14} /> {f.num(loot.gems)}
              </span>
            )}
            {loot.shards > 0 && (
              <span className="loot-pill loot-pill--shards">
                <Icon name="shard" size={14} /> {f.num(loot.shards)}
              </span>
            )}
            {loot.artifacts.slice(0, 6).map((id, i) => (
              <ItemPortrait key={`a${i}`} item={viewItem('artifact', id)!} size={28} />
            ))}
            {loot.passives.slice(0, 3).map((id, i) => (
              <ItemPortrait key={`p${i}`} item={viewItem('passive', id)!} size={28} />
            ))}
            {loot.artifacts.length + loot.passives.length > 9 && <span className="muted small">+{loot.artifacts.length + loot.passives.length - 9}</span>}
          </div>
          <div className="exp-row__loot-actions">
            <Button size="sm" variant="primary" disabled={!hasLoot && !full} onClick={() => store.claimExpedition(d.id, false)} sound={null}>
              Claim
            </Button>
            <Button size="sm" variant="ghost" onClick={() => store.claimExpedition(d.id, true)} sound={null} title="Collect the loot and bring the troop home">
              Retrieve
            </Button>
          </div>
        </div>
      </>
    );
  } else {
    body = (
      <>
        <div className="exp-row__troop">
          <button type="button" className="exp-row__add" onClick={onPick} aria-label={`Send a troop on ${d.name}`}>
            <Icon name="close" size={26} />
          </button>
          <span className="exp-row__troop-name muted">No troop</span>
        </div>
        <div className="exp-row__idle">
          <span className="muted small">
            1 reward every {formatDuration(d.intervalMs)} (before bonuses). Needs {f.num(d.power)} Power.
          </span>
          {slotsFull && <span className="exp-row__slots-full">All {getTroopSlots(game)} Expedition slots in use</span>}
          <Button size="sm" icon="compass" onClick={onPick}>
            Send
          </Button>
        </div>
      </>
    );
  }

  return (
    <div className={`exp-row ${run ? 'exp-row--running' : ''}`} style={style}>
      <div className="exp-row__difficulty">
        <h3>{d.name}</h3>
        <span className="exp-row__req">
          <Icon name="sword" size={14} /> {f.num(d.power)} Power
        </span>
      </div>
      {body}
      <div className="exp-row__possible">
        <span className="muted small">Possible rewards</span>
        <div className="exp-row__chips">
          {odds.map((o, i) => (
            <RewardChip key={i} entry={o.entry} chance={o.chance} lootMult={lootMult} />
          ))}
        </div>
      </div>
    </div>
  );
}
