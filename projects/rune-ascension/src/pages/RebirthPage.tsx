import { canPrestige } from '../systems/prestige';
import { Toggle } from '../components/ui/Controls';
import { getUnlockRebirths, hasAutoRebirth } from '../systems/prestigeEffects';
import { useState } from 'react';
import { ECONOMY } from '../config/economy';
import { NAV_BY_ID } from '../config/navigation';
import { REBIRTH_CONFIG, REBIRTH_MILESTONES } from '../config/upgrades';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { Icon } from '../components/ui/Icon';
import { Modal } from '../components/ui/Modal';
import { Panel } from '../components/ui/Panel';
import { ProgressBar } from '../components/ui/ProgressBar';
import { useFormat, useGame, useMultipliers, useStore } from '../hooks/useGame';
import { canRebirth, cashForRebirthGain, getAutoRebirthRate, isAutoRebirthing, getRebirthBulkMultiplier, getRebirthCashMultiplier, getRebirthGain, getRebirthGemReward, getRebirthRequirement } from '../systems/rebirth';
import { getHeadStartFraction, getRebirthCostFactor } from '../systems/upgradeEffects';
import { getCashPerSecond } from '../systems/currency';
import { formatDuration } from '../utils/format';

export function RebirthPage() {
  const store = useStore();
  const game = useGame();
  const f = useFormat();
  const m = useMultipliers();
  const [confirming, setConfirming] = useState(false);

  const rebirths = game.progression.rebirths;
  const requirement = getRebirthRequirement(game);
  const cash = game.currencies.cash;
  const ready = canRebirth(game);
  // Rebirths gained by Rebirthing right now: more the further Cash is over the requirement.
  const gain = getRebirthGain(game);
  const after = rebirths + Math.max(1, gain);
  const nowMult = getRebirthCashMultiplier(game, rebirths);
  const nextMult = getRebirthCashMultiplier(game, after);
  const nowBulk = getRebirthBulkMultiplier(rebirths);
  const nextBulk = getRebirthBulkMultiplier(after);
  const gems = getRebirthGemReward(Math.max(1, gain));
  // Cash for twice the current gain, so the player sees what waiting longer is worth.
  const doubleAt = cashForRebirthGain(game, Math.max(2, gain * 2));
  const headStart = Math.max(ECONOMY.cash.starting, requirement * getHeadStartFraction(game));
  const discount = 1 - getRebirthCostFactor(game);
  const cps = getCashPerSecond(game);
  const eta = ready || cps <= 0 ? 0 : ((requirement - cash) / cps) * 1000;
  const runeCount = Object.keys(game.runes.owned).length;
  const auto = isAutoRebirthing(game);
  const autoRate = getAutoRebirthRate(game, m);
  const reached = REBIRTH_MILESTONES.filter((m) => m.at > rebirths && m.at <= after);

  const confirm = () => {
    setConfirming(false);
    if (!store.rebirth()) store.toast('Not enough Cash to Rebirth yet.', 'error');
  };

  return (
    <div className="page">
      <PageHeader item={NAV_BY_ID.rebirth} />

      <div className="rebirth-layout">
        <Panel className="rebirth-hero" title="Rebirth" icon="rebirth" accent="#fb923c" accent2="#f43f5e">
          <div className={`rebirth-orb ${ready ? 'rebirth-orb--ready' : ''}`}>
            <span className="rebirth-orb__ring" />
            <span className="rebirth-orb__ring rebirth-orb__ring--2" />
            <div className="rebirth-orb__core">
              <span className="rebirth-orb__label">Rebirths</span>
              <strong className="rebirth-orb__count">{f.num(rebirths)}</strong>
              <span className={`rebirth-orb__gain ${ready ? 'text-good' : 'muted'}`}>(+{f.num(gain)})</span>
            </div>
          </div>

          <div className="rebirth-mults">
            <div>
              <span className="muted small">Cash multiplier now</span>
              <strong>{f.mult(nowMult)}</strong>
            </div>
            <Icon name="chevron" size={22} className="rebirth-mults__arrow" />
            <div>
              <span className="muted small">After this Rebirth</span>
              <strong className="rebirth-mults__next">{f.mult(nextMult)}</strong>
            </div>
          </div>

          <div className="rebirth-req">
            <div className="rebirth-req__row">
              <span>Requirement</span>
              <strong className={ready ? 'text-good' : ''}>${f.num(requirement)} Cash</strong>
            </div>
            <ProgressBar value={Math.min(1, cash / requirement)} color="#fb923c" color2="#facc15" height={16} label={`$${f.num(cash)} / $${f.num(requirement)}`} />
            <span className="muted small">
              {ready
                ? `Rebirth now for +${f.num(gain)} Rebirths, or keep going: +${f.num(Math.max(2, gain * 2))} at $${f.num(doubleAt)}`
                : eta < 86_400_000
                  ? `About ${formatDuration(eta)} at your current income`
                  : 'Open and level Runes to raise your income'}
              {discount > 0 && ` · Rebirth Bargain saves ${Math.round(discount * 100)}%`}
            </span>
          </div>

          <div className="buy-panel">
            <dl className="buy-panel__stats">
              <div>
                <dt>Rebirths</dt>
                <dd>{f.num(rebirths)}</dd>
              </div>
              <div>
                <dt>Rebirths gained now</dt>
                <dd className={ready ? 'text-good' : ''}>+{f.num(gain)}</dd>
              </div>
              <div>
                <dt>Rebirth Gain</dt>
                <dd>{f.mult(m.rebirthGain.total)}</dd>
              </div>
              <div>
                <dt>Multiplier gained</dt>
                <dd>
                  Cash {f.mult(nowMult)} → {f.mult(nextMult)} · Bulk {f.mult(nowBulk)} → {f.mult(nextBulk)}
                </dd>
              </div>
            </dl>
            <div className="buy-panel__btns">
              {auto ? (
                <p className="auto-rebirth__flow">
                  <Icon name="repeat" size={16} /> Auto Rebirth: <strong>+{f.num(autoRate)} Rebirths/s</strong>, no reset. {ready ? '' : `Starts at ${f.num(requirement)} Cash.`}
                </p>
              ) : (
                <Button variant="cash" size="lg" icon="rebirth" disabled={!ready} onClick={() => setConfirming(true)} className="rebirth-btn">
                  Rebirth{ready ? ` (+${f.num(gain)})` : ''}
                </Button>
              )}
            </div>
          </div>
          {hasAutoRebirth(game) && (
            <label className="auto-rebirth">
              <span>
                <Icon name="repeat" size={16} /> Auto Rebirth
              </span>
              <Toggle checked={game.progression.autoRebirth} onChange={(on) => store.setAutoRebirth(on)} label="Auto Rebirth" />
              <small className="muted">When on, Rebirths stop resetting: every second you get {REBIRTH_CONFIG.autoPerSecond === 1 ? 'a full Rebirth' : `${REBIRTH_CONFIG.autoPerSecond}x a Rebirth`}, the same as pressing Rebirth each second, and your Cash stays.</small>
            </label>
          )}
          {canPrestige(game) && (
            <p className="rebirth-prestige-hint">
              <Icon name="prestige" size={16} /> You can Prestige now: open the <strong>Prestige</strong> page.
            </p>
          )}
        </Panel>

        <div className="rebirth-side">
          <Panel title="Rewards" icon="sparkle" accent="#facc15" accent2="#fb923c">
            <ul className="reward-list">
              <li>
                <Icon name="cash" size={20} />
                <span>
                  Permanent Cash <strong>{f.mult(nextMult)}</strong> (from {f.mult(nowMult)})
                </span>
              </li>
              <li>
                <Icon name="gem" size={20} />
                <span>
                  <strong>+{f.num(gems)} Gems</strong> to spend in the Upgrade Tree
                </span>
              </li>
              {reached.map((m) => (
                <li key={m.text}>
                  <Icon name="flag" size={20} />
                  <span>
                    Unlocks: <strong>{m.text}</strong>
                  </span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="What happens" icon="rebirth" accent="#f43f5e" accent2="#c084fc">
            <div className="reset-cols">
              <div>
                <h4 className="reset-cols__title reset-cols__title--lose">Resets</h4>
                <ul>
                  <li>Cash (you start with ${f.num(headStart)})</li>
                </ul>
              </div>
              <div>
                <h4 className="reset-cols__title reset-cols__title--keep">Keeps</h4>
                <ul>
                  <li>Your Runes: levels, XP and discoveries</li>
                  <li>Gems and the Upgrade Tree</li>
                  <li>Unlocked Rune altars and every milestone</li>
                  <li>Lifetime stats and settings</li>
                </ul>
              </div>
            </div>
          </Panel>

          <Panel title="Milestones" icon="flag" accent="#a78bfa" accent2="#38bdf8">
            <ul className="milestones">
              {REBIRTH_MILESTONES.map((m) => {
                const done = getUnlockRebirths(game) >= m.at;
                return (
                  <li key={m.text} className={done ? 'done' : ''}>
                    <span className="milestones__at">{f.count(m.at)}</span>
                    <span>{m.text}</span>
                    {done && <Icon name="check" size={16} />}
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>
      </div>

      <Modal
        open={confirming}
        title={`Rebirth for +${f.num(gain)} Rebirths?`}
        onClose={() => setConfirming(false)}
        accent="#fb923c"
        accent2="#f43f5e"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button variant="cash" icon="rebirth" onClick={confirm} sound={null}>
              Rebirth now
            </Button>
          </>
        }
      >
        <p>
          Your <strong>${f.num(cash)}</strong> Cash resets and your {runeCount} Runes keep their levels. You gain{' '}
          <strong>+{f.num(gain)} Rebirths</strong> ({f.num(rebirths)} → {f.num(after)}): Cash <strong>{f.mult(nextMult)}</strong>, Rune Bulk{' '}
          <strong>{f.mult(nextBulk)}</strong> and <strong>{f.num(gems)} Gems</strong>.
        </p>
        <p className="muted small">This can't be undone.</p>
      </Modal>
    </div>
  );
}
