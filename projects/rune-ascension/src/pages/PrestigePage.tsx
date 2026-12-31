import { useState } from 'react';
import { NAV_BY_ID } from '../config/navigation';
import { PERKS, PRESTIGE_CONFIG, PRESTIGE_MILESTONES, ULTRA_CONFIG, ULTRA_MILESTONES, ULTRA_UPGRADES, type Milestone, type PerkDef, type UltraUpgradeDef } from '../config/prestige';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { Toggle } from '../components/ui/Controls';
import { Icon } from '../components/ui/Icon';
import { Modal } from '../components/ui/Modal';
import { Panel } from '../components/ui/Panel';
import { ProgressBar } from '../components/ui/ProgressBar';
import { useFormat, useGame, useMultipliers, useStore } from '../hooks/useGame';
import { STAT_INFO } from '../systems/multipliers';
import {
  canPrestige,
  canUltraPrestige,
  cashForNextPoint,
  getPerkStatus,
  getPrestigeMultipliers,
  getPrestigePointGain,
  getPrestigeTimeFactor,
  getPrestigeGain,
  getPrestigeRequirement,
  getAutoPrestigeRate,
  getUltraGain,
  getUltraRequirement,
  getUltraUpgradeStatus,
  rebirthsForPrestigeGain,
  getUnlockPrestiges,
  hasAutoPrestige,
  hasAutoRebirth,
  isAutoPrestiging,
} from '../systems/prestige';
import { getPrestigeBulkMultiplier, perkStatValue, ultraContribution, ultraUpgradeValue } from '../systems/prestigeEffects';
import { formatDuration } from '../utils/format';

type Fmt = ReturnType<typeof useFormat>;

/** What a Perk does at a level, e.g. "Gems x2.25". */
function perkEffectText(perk: PerkDef, level: number, f: Fmt): string {
  const e = perk.effect;
  switch (e.kind) {
    case 'stat':
      return e.stat === 'runeBulk' ? `+${e.perLevel * level} Rune Bulk` : `${STAT_INFO[e.stat].label} ${f.mult(perkStatValue(e, level))}`;
    case 'rebirthPower':
      return `+${Math.round(e.perLevel * level * 100)}% Cash per Rebirth`;
    case 'autoRebirth':
      return level > 0 ? 'Unlocked' : 'Locked';
    case 'offlineCap':
      return `+${formatDuration(e.perLevelMs * level)} offline time`;
    case 'startRebirths':
      return `Start Prestiges with ${e.perLevel * level} Rebirth${e.perLevel * level === 1 ? '' : 's'}`;
  }
}

function PerkCard({ perk }: { perk: PerkDef }) {
  const store = useStore();
  const game = useGame();
  const f = useFormat();
  const st = getPerkStatus(game, perk);
  const buy = () => {
    const failure = store.buyPerk(perk.id);
    if (failure === 'funds') store.toast('Not enough Prestige Points.', 'error');
    else if (failure === 'locked') store.toast(`Needs ${perk.minPrestiges} Prestige${perk.minPrestiges === 1 ? '' : 's'}.`, 'error');
  };
  return (
    <div className={`perk-card perk-card--${st.state}`}>
      <div className="perk-card__head">
        <span className="perk-card__icon">
          <Icon name={st.state === 'locked' ? 'lock' : perk.icon} size={22} />
        </span>
        <div>
          <h3>{perk.name}</h3>
          <span className="perk-card__level">{st.state === 'maxed' ? 'MAX' : `Lv ${st.level}/${perk.maxLevel}`}</span>
        </div>
      </div>
      <p className="muted small perk-card__desc">{perk.description}</p>
      <p className="perk-card__effect">
        {st.level > 0 ? perkEffectText(perk, st.level, f) : 'Not bought yet'}
        {st.state !== 'maxed' && st.state !== 'locked' && perk.maxLevel > 1 && (
          <span className="muted"> → {perkEffectText(perk, st.level + 1, f)}</span>
        )}
      </p>
      {perk.effect.kind === 'autoRebirth' && st.level > 0 ? (
        <label className="perk-card__toggle">
          <span>Auto Rebirth</span>
          <Toggle checked={game.progression.autoRebirth} onChange={(on) => store.setAutoRebirth(on)} label="Auto Rebirth" />
        </label>
      ) : st.state === 'locked' ? (
        <span className="perk-card__lock">
          <Icon name="lock" size={14} /> Needs {perk.minPrestiges} Prestige{perk.minPrestiges === 1 ? '' : 's'}
        </span>
      ) : st.state === 'maxed' ? (
        <span className="perk-card__lock perk-card__lock--done">
          <Icon name="check" size={14} /> Fully upgraded
        </span>
      ) : (
        <Button variant="primary" size="sm" disabled={!st.affordable} onClick={buy} sound={null}>
          Buy · {f.count(st.cost)} PP
        </Button>
      )}
    </div>
  );
}

/** What an Ultra Upgrade does at a level, e.g. "Rune Bulk x4". */
function ultraUpgradeText(def: UltraUpgradeDef, level: number, f: Fmt): string {
  const e = def.effect;
  switch (e.kind) {
    case 'stat':
      return `${STAT_INFO[e.stat].label} ${f.mult(ultraUpgradeValue(e.perLevel, level))}`;
    case 'prestigeGain':
      return `Prestiges gained ${f.mult(ultraUpgradeValue(e.perLevel, level))}`;
    case 'autoPrestige':
      return level > 0 ? 'Unlocked' : 'Locked';
  }
}

function UltraUpgradeCard({ def }: { def: UltraUpgradeDef }) {
  const store = useStore();
  const game = useGame();
  const f = useFormat();
  const st = getUltraUpgradeStatus(game, def);
  const plural = def.minUltras === 1 ? '' : 's';
  const buy = () => {
    const failure = store.buyUltraUpgrade(def.id);
    if (failure === 'funds') store.toast('Not enough Ultra Points.', 'error');
    else if (failure === 'locked') store.toast(`Needs ${def.minUltras} Ultra Prestige${plural}.`, 'error');
  };
  return (
    <div className={`perk-card perk-card--ultra perk-card--${st.state}`}>
      <div className="perk-card__head">
        <span className="perk-card__icon">
          <Icon name={st.state === 'locked' ? 'lock' : def.icon} size={22} />
        </span>
        <div>
          <h3>{def.name}</h3>
          <span className="perk-card__level">{st.state === 'maxed' ? 'MAX' : `Lv ${st.level}/${def.maxLevel}`}</span>
        </div>
      </div>
      <p className="muted small perk-card__desc">{def.description}</p>
      <p className="perk-card__effect">
        {st.level > 0 ? ultraUpgradeText(def, st.level, f) : 'Not bought yet'}
        {st.state === 'available' && def.maxLevel > 1 && <span className="muted"> → {ultraUpgradeText(def, st.level + 1, f)}</span>}
      </p>
      {def.effect.kind === 'autoPrestige' && st.level > 0 ? (
        <label className="perk-card__toggle">
          <span>Auto Prestige</span>
          <Toggle checked={game.progression.autoPrestige} onChange={(on) => store.setAutoPrestige(on)} label="Auto Prestige" />
        </label>
      ) : st.state === 'locked' ? (
        <span className="perk-card__lock">
          <Icon name="lock" size={14} /> Needs {def.minUltras} Ultra Prestige{plural}
        </span>
      ) : st.state === 'maxed' ? (
        <span className="perk-card__lock perk-card__lock--done">
          <Icon name="check" size={14} /> Fully upgraded
        </span>
      ) : (
        <Button variant="danger" size="sm" disabled={!st.affordable} onClick={buy} sound={null}>
          Buy · {f.num(st.cost)} UP
        </Button>
      )}
    </div>
  );
}

function MilestoneList({ milestones, reached, layer }: { milestones: Milestone[]; reached: number; layer: 'prestige' | 'ultra' }) {
  return (
    <ul className={`milestones milestones--${layer}`}>
      {milestones.map((m) => {
        const done = reached >= m.at;
        return (
          <li key={m.text} className={done ? 'done' : ''}>
            <span className="milestones__at">{m.at}</span>
            <span>{m.text}</span>
            {done && <Icon name="check" size={16} />}
          </li>
        );
      })}
    </ul>
  );
}


/** Extra Rune levels from Ultra Prestiges (whole Ultra Prestiges only). */
function getUltraLevels(ultras: number): number {
  return Math.floor(ultras) * ULTRA_CONFIG.runeLevelsPer;
}

export function PrestigePage() {
  const store = useStore();
  const game = useGame();
  const m = useMultipliers();
  const f = useFormat();
  const [confirm, setConfirm] = useState<'prestige' | 'ultra' | null>(null);

  const p = game.progression;
  // Prestige: Rebirth requirement + Prestiges gained.
  const requirement = getPrestigeRequirement(game);
  const prestigeGain = getPrestigeGain(game);
  const ready = canPrestige(game);
  const doubleAt = rebirthsForPrestigeGain(game, Math.max(2, prestigeGain * 2));
  const points = getPrestigePointGain(game);
  const preview = getPrestigePointGain(game, true);
  const now = getPrestigeMultipliers(p.prestigeEarned);
  const next = getPrestigeMultipliers(p.prestigeEarned + points);
  const nextPointAt = cashForNextPoint(game);
  const timeFactor = getPrestigeTimeFactor(p.prestigeTimeMs);
  const bulkNow = getPrestigeBulkMultiplier(p.prestiges);
  const bulkNext = getPrestigeBulkMultiplier(p.prestiges + Math.max(1, prestigeGain));
  const autoPrestige = isAutoPrestiging(game);
  const autoPrestigeRate = getAutoPrestigeRate(game);

  // Ultra Prestige: Prestige requirement + Ultra Prestiges gained.
  const ultraNeed = getUltraRequirement(game);
  const ultraGain = getUltraGain(game);
  const ultraReady = canUltraPrestige(game);
  const ultraNow = ultraContribution(game);
  const ultraNext = ultraContribution({ ...game, progression: { ...p, ultraPrestiges: p.ultraPrestiges + Math.max(1, ultraGain) } });
  const nextUltraMilestone = ULTRA_MILESTONES.find((ms) => ms.at > p.ultraPrestiges && ms.at <= p.ultraPrestiges + Math.max(1, ultraGain));

  const doPrestige = () => {
    setConfirm(null);
    if (!store.prestige()) store.toast('Prestige is not available yet.', 'error');
  };
  const doUltra = () => {
    setConfirm(null);
    if (!store.ultraPrestige()) store.toast('Ultra Prestige is not available yet.', 'error');
  };

  return (
    <div className="page">
      <PageHeader item={NAV_BY_ID.prestige} />

      <div className="collection-bar prestige-chips">
        <span className="chip chip--prestige">
          <Icon name="prestige" size={14} /> {f.count(p.prestigePoints)} Prestige Points
        </span>
        <span className="chip">
          {f.count(p.prestigeEarned)} earned this Ultra cycle · {f.count(game.stats.totalPrestigePoints)} all time
        </span>
        <span className="chip">
          Prestige: Cash {f.mult(m.cash.bySource.prestiges)} · Bulk {f.mult(m.runeBulk.bySource.prestiges)} · Gems {f.mult(m.gems.bySource.prestiges)}
        </span>
        {p.ultraPrestiges > 0 && (
          <span className="chip chip--ultra">
            Ultra: Cash {f.mult(m.cash.bySource.ultraPrestiges)} · Bulk {f.mult(m.runeBulk.bySource.ultraPrestiges)} · +{getUltraLevels(p.ultraPrestiges)} Rune levels
          </span>
        )}
      </div>

      <div className="prestige-layout">
        <Panel className="rebirth-hero prestige-hero" title="Prestige" icon="prestige" accent="#facc15" accent2="#fb923c">
          <div className={`rebirth-orb rebirth-orb--prestige ${ready ? 'rebirth-orb--ready' : ''}`}>
            <span className="rebirth-orb__ring" />
            <span className="rebirth-orb__ring rebirth-orb__ring--2" />
            <div className="rebirth-orb__core">
              <span className="rebirth-orb__label">Prestiges</span>
              <strong className="rebirth-orb__count">{f.num(p.prestiges)}</strong>
              {ready && <span className="rebirth-orb__gain">(+{f.num(prestigeGain)})</span>}
            </div>
          </div>

          <div className="rebirth-req">
            <div className="rebirth-req__row">
              <span>Rebirths</span>
              <strong className={ready ? 'text-good' : ''}>
                {f.num(p.rebirths)} / {f.num(requirement)}
              </strong>
            </div>
            <ProgressBar value={Math.min(1, p.rebirths / requirement)} color="#facc15" color2="#fb923c" height={14} />
            <span className="muted small">
              {ready
                ? `Prestige now for +${f.num(prestigeGain)} Prestiges, or keep going: +${f.num(Math.max(2, prestigeGain * 2))} at ${f.num(doubleAt)} Rebirths.`
                : `Reach ${f.num(requirement)} Rebirths. Going further over it gives more Prestiges. The requirement only rises with Ultra Prestiges.`}
            </span>
          </div>

          <div className="prestige-gain">
            <span className="muted small">Prestige Points this run</span>
            <strong className={points > 0 ? 'prestige-gain__value' : 'prestige-gain__value prestige-gain__value--none'}>+{f.count(points)} PP</strong>
            <span className="muted small">
              {ready
                ? `Next point at $${f.num(nextPointAt)} earned · time bonus ${f.mult(timeFactor)}`
                : preview > 0
                  ? `+${f.count(preview)} PP waiting for the Rebirth requirement`
                  : 'Points grow with the Cash you earn this Prestige'}
            </span>
            <span className="muted small">
              ${f.num(p.prestigeCash)} earned in {formatDuration(p.prestigeTimeMs)} so far. Going deeper pays more.
            </span>
          </div>

          <div className="rebirth-mults">
            <div>
              <span className="muted small">Now</span>
              <strong>
                Bulk {f.mult(bulkNow)} · Cash {f.mult(now.cash)}
              </strong>
            </div>
            <Icon name="chevron" size={22} className="rebirth-mults__arrow" />
            <div>
              <span className="muted small">After this Prestige</span>
              <strong className="rebirth-mults__next prestige-next">
                Bulk {f.mult(bulkNext)} · Cash {f.mult(next.cash)}
              </strong>
            </div>
          </div>

          {autoPrestige ? (
            <p className="auto-rebirth__flow">
              <Icon name="repeat" size={16} /> Auto Prestige: <strong>+{f.num(autoPrestigeRate)} Prestiges/s</strong>, no reset.{' '}
              {ready ? '' : `Starts at ${f.num(requirement)} Rebirths.`}
            </p>
          ) : (
            <Button variant="cash" size="lg" icon="prestige" disabled={!ready} onClick={() => setConfirm('prestige')} className="rebirth-btn prestige-btn">
              Prestige{ready ? ` (+${f.num(prestigeGain)})` : ''}
            </Button>
          )}
          {hasAutoPrestige(game) && (
            <label className="auto-rebirth">
              <span>
                <Icon name="repeat" size={16} /> Auto Prestige
              </span>
              <Toggle checked={p.autoPrestige} onChange={(on) => store.setAutoPrestige(on)} label="Auto Prestige" />
              <small className="muted">
                When on, Prestiges stop resetting: every second you get {PRESTIGE_CONFIG.autoPerSecond === 1 ? 'a full Prestige' : `${PRESTIGE_CONFIG.autoPerSecond}x a Prestige`}, the
                same as pressing Prestige each second, and your Rebirths stay. Prestige Points still need a manual Prestige.
              </small>
            </label>
          )}
        </Panel>

        <Panel className="rebirth-hero ultra-hero" title="Ultra Prestige" icon="ultra" accent="#f43f5e" accent2="#e879f9">
          <div className={`rebirth-orb rebirth-orb--ultra ${ultraReady ? 'rebirth-orb--ready' : ''}`}>
            <span className="rebirth-orb__ring" />
            <span className="rebirth-orb__ring rebirth-orb__ring--2" />
            <div className="rebirth-orb__core">
              <span className="rebirth-orb__label">Ultra</span>
              <strong className="rebirth-orb__count">{f.num(p.ultraPrestiges)}</strong>
              {ultraReady && <span className="rebirth-orb__gain">(+{f.num(ultraGain)})</span>}
            </div>
          </div>

          <div className="rebirth-req">
            <div className="rebirth-req__row">
              <span>Prestiges this cycle</span>
              <strong className={ultraReady ? 'text-good' : ''}>
                {f.num(p.prestiges)} / {f.num(ultraNeed)}
              </strong>
            </div>
            <ProgressBar value={Math.min(1, p.prestiges / ultraNeed)} color="#f43f5e" color2="#e879f9" height={14} />
            <span className="muted small">
              {ultraReady ? `Ultra Prestige now for +${f.num(ultraGain)}. More Prestiges give more.` : `Reach ${f.num(ultraNeed)} Prestiges. Going further over it gives more Ultra Prestiges.`}
            </span>
          </div>

          <ul className="reward-list reward-list--ultra">
            <li>
              <Icon name="cash" size={20} />
              <span>
                Cash <strong>{f.mult(ultraNow.cash ?? 1)}</strong> → <strong>{f.mult(ultraNext.cash ?? 1)}</strong>, Rune Bulk <strong>{f.mult(ultraNow.runeBulk ?? 1)}</strong> →{' '}
                <strong>{f.mult(ultraNext.runeBulk ?? 1)}</strong>
              </span>
            </li>
            <li>
              <Icon name="gem" size={20} />
              <span>
                Gems <strong>{f.mult(ultraNext.gems ?? 1)}</strong>, Rebirth Gain <strong>{f.mult(ultraNext.rebirthGain ?? 1)}</strong>, Rune Luck <strong>+{Math.round(ULTRA_CONFIG.runeLuckPer * 100)}%</strong> per Ultra
              </span>
            </li>
            <li>
              <Icon name="rune" size={20} />
              <span>
                Every Rune can level <strong>{ULTRA_CONFIG.runeLevelsPer} levels</strong> higher per whole Ultra Prestige
              </span>
            </li>
            <li>
              <Icon name="prestige" size={20} />
              <span>
                Prestige Points <strong>+{Math.round(ULTRA_CONFIG.pointsPer * 100)}%</strong> · <strong>+{f.num(ULTRA_CONFIG.gemsReward * Math.max(1, ultraGain))} Gems</strong> to restart
              </span>
            </li>
            <li>
              <Icon name="ultra" size={20} />
              <span>
                <strong>+{f.num(ULTRA_CONFIG.pointsReward * Math.max(1, ultraGain))} Ultra Points</strong> for Ultra Upgrades (Auto Prestige and more)
              </span>
            </li>
            {nextUltraMilestone && (
              <li>
                <Icon name="flag" size={20} />
                <span>
                  Unlocks: <strong>{nextUltraMilestone.text}</strong>
                </span>
              </li>
            )}
          </ul>

          <Button variant="danger" size="lg" icon="ultra" disabled={!ultraReady} onClick={() => setConfirm('ultra')} className="rebirth-btn ultra-btn">
            Ultra Prestige{ultraReady ? ` (+${f.num(ultraGain)})` : ''}
          </Button>
        </Panel>
      </div>

      <Panel
        className="perk-panel"
        title="Prestige Perks"
        icon="sparkle"
        accent="#facc15"
        accent2="#e879f9"
        actions={<span className="chip chip--prestige">{f.count(p.prestigePoints)} PP to spend</span>}
      >
        <p className="muted small">Perks are permanent: they survive Rebirths, Prestiges and Ultra Prestiges.</p>
        <div className="perk-grid">
          {PERKS.map((perk) => (
            <PerkCard key={perk.id} perk={perk} />
          ))}
        </div>
        {hasAutoRebirth(game) && (
          <p className="muted small perk-panel__note">Auto Rebirth never resets you: Rebirths keep flowing in from your Cash, offline too.</p>
        )}
      </Panel>

      <Panel
        className="perk-panel"
        title="Ultra Upgrades"
        icon="ultra"
        accent="#f43f5e"
        accent2="#e879f9"
        actions={<span className="chip chip--ultra">{f.num(p.ultraPoints)} Ultra Points</span>}
      >
        <p className="muted small">Bought with Ultra Points from Ultra Prestiges. Permanent: no reset takes them away.</p>
        <div className="perk-grid">
          {ULTRA_UPGRADES.map((def) => (
            <UltraUpgradeCard key={def.id} def={def} />
          ))}
        </div>
      </Panel>

      <div className="prestige-layout">
        <Panel title="What resets" icon="rebirth" accent="#fb923c" accent2="#c084fc">
          <div className="reset-cols reset-cols--three">
            <div>
              <h4 className="reset-cols__title">Prestige resets</h4>
              <ul>
                <li>Cash</li>
                <li>Rebirths</li>
              </ul>
            </div>
            <div>
              <h4 className="reset-cols__title reset-cols__title--lose">Ultra also resets</h4>
              <ul>
                <li>Prestiges and their multipliers</li>
                <li>Gems (you get {f.num(ULTRA_CONFIG.gemsReward)} back)</li>
              </ul>
            </div>
            <div>
              <h4 className="reset-cols__title reset-cols__title--keep">Always kept</h4>
              <ul>
                <li>Upgrade Tree, Perks, Prestige Points</li>
                <li>Ultra Upgrades and Ultra Points</li>
                <li>Pets, Artifacts, Passives, troops</li>
                <li>Runes: every level, XP and discovery</li>
                <li>Every unlock</li>
              </ul>
            </div>
          </div>
        </Panel>

        <div className="prestige-milestones">
          <Panel title="Prestige milestones" icon="flag" accent="#facc15" accent2="#fb923c">
            <MilestoneList milestones={PRESTIGE_MILESTONES} reached={getUnlockPrestiges(game)} layer="prestige" />
          </Panel>
          <Panel title="Ultra milestones" icon="flag" accent="#f43f5e" accent2="#e879f9">
            <MilestoneList milestones={ULTRA_MILESTONES} reached={p.ultraPrestiges} layer="ultra" />
          </Panel>
        </div>
      </div>

      <Modal
        open={confirm === 'prestige'}
        title="Prestige?"
        onClose={() => setConfirm(null)}
        accent="#facc15"
        accent2="#fb923c"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button variant="cash" icon="prestige" onClick={doPrestige} sound={null}>
              Prestige now
            </Button>
          </>
        }
      >
        <p>
          Your Cash and your {f.num(p.rebirths)} Rebirths reset (your Runes stay). You get <strong>+{f.num(prestigeGain)} Prestiges</strong> (Rune Bulk{' '}
          <strong>{f.mult(bulkNext)}</strong>) and <strong>{f.count(points)} Prestige Points</strong>; the Prestige Cash bonus grows to{' '}
          <strong>{f.mult(next.cash)}</strong>.
        </p>
        <p className="muted small">This can't be undone.</p>
      </Modal>

      <Modal
        open={confirm === 'ultra'}
        title="Ultra Prestige?"
        onClose={() => setConfirm(null)}
        accent="#f43f5e"
        accent2="#e879f9"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button variant="danger" icon="ultra" onClick={doUltra} sound={null}>
              Ultra Prestige now
            </Button>
          </>
        }
      >
        <p>
          Cash, Gems, Rebirths, your {f.num(p.prestiges)} Prestiges and their {f.mult(now.cash)} Cash bonus reset. In return: <strong>+{f.num(ultraGain)} Ultra Prestiges</strong>, Cash{' '}
          <strong>{f.mult(ultraNext.cash ?? 1)}</strong>, Rune Bulk <strong>{f.mult(ultraNext.runeBulk ?? 1)}</strong> and{' '}
          <strong>{f.num(ULTRA_CONFIG.gemsReward * ultraGain)} Gems</strong> to restart, plus <strong>{f.num(ULTRA_CONFIG.pointsReward * ultraGain)} Ultra Points</strong>.
          Perks, Prestige Points and Ultra Upgrades stay.
        </p>
        <p className="muted small">This can't be undone.</p>
      </Modal>
    </div>
  );
}
