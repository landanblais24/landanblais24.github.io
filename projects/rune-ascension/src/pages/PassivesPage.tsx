import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { NAV_BY_ID } from '../config/navigation';
import { PASSIVE_BY_ID, PASSIVE_CONFIG, PASSIVES, type PassiveDef } from '../config/passives';
import { PageHeader } from '../components/layout/PageHeader';
import { BonusSummary } from '../components/items/itemUi';
import { STAT_COLORS } from '../components/runes/runeUi';
import { Button } from '../components/ui/Button';
import { Icon } from '../components/ui/Icon';
import { Panel } from '../components/ui/Panel';
import { ProgressBar } from '../components/ui/ProgressBar';
import { RARITY_INFO } from '../data/rarities';
import { useFormat, useGame, useGameEvent, useMultipliers, useStore } from '../hooks/useGame';
import { boostValue } from '../systems/equipment';
import { STAT_INFO } from '../systems/multipliers';
import {
  canAutoRoll,
  canBulkRoll,
  equipBestPassives,
  equipPassive,
  getPassiveIndexProgress,
  getPassivePower,
  getPassiveLuck,
  getPassiveRates,
  getPassiveUpgradeStatus,
  getRollAnimMs,
  getPassiveSlots,
  passiveContribution,
  passiveLineValue,
  passiveToReplace,
  unequipAllPassives,
  unequipPassive,
  type PassiveRollResult,
} from '../systems/passives';
import { playRarity } from '../utils/audio';

function rarityVars(def: PassiveDef): CSSProperties {
  const info = RARITY_INFO[def.rarity];
  return { '--rarity': info.color, '--rarity-glow': info.glow } as CSSProperties;
}

/** The big centre card: name, level, every stat line and the equip button. */
function PassiveDisplay({ def, rolling, flash }: { def: PassiveDef; rolling: boolean; flash: number }) {
  const store = useStore();
  const game = useGame();
  const f = useFormat();
  const owned = game.passives.owned[def.id];
  const equipped = game.passives.equipped.includes(def.id);
  const power = getPassivePower(game);
  const level = owned?.level ?? 1;
  const up = getPassiveUpgradeStatus(game, def.id);
  const maxLevel = up.maxLevel;
  const maxed = up.maxed;
  const replaces = owned && !equipped ? passiveToReplace(game, def.id) : null;
  const upgrade = (max: boolean) => {
    if (store.upgradePassive(def.id, max) === 0) store.toast('Not enough Passive Shards for the next level.', 'error');
  };

  return (
    <div
      key={flash}
      className={`pas-altar-display ${rolling ? 'pas-altar-display--rolling' : 'pas-altar-display--landed'} ${owned || rolling ? '' : 'pas-altar-display--unknown'}`}
      style={rarityVars(def)}
    >
      <span className="pas-altar-display__rarity">{RARITY_INFO[def.rarity].label}</span>
      <h2 className="pas-altar-display__name">
        <span className="pas-altar-display__art">{def.art}</span> {def.name}
      </h2>
      {rolling ? (
        <p className="pas-altar-display__status">Rolling...</p>
      ) : (
        <>
          <p className="pas-altar-display__status">
            {owned ? (
              <>
                {equipped && <span className="pas-altar-display__equipped">EQUIPPED | </span>}
                LEVEL {owned.level}/{maxLevel}
              </>
            ) : def.exclusive ? (
              'Only found on the Secret Expedition'
            ) : (
              'Not unlocked yet: roll to find it'
            )}
          </p>
          <p className="pas-altar-display__stats">
            {def.stats.map((line, i) => (
              <span key={line.stat} style={{ '--stat': STAT_COLORS[line.stat] } as CSSProperties}>
                {i > 0 && ', '}
                <strong>{f.mult(boostValue(passiveLineValue(line, level, maxLevel), power))}</strong> <em>{STAT_INFO[line.stat].label}</em>
              </span>
            ))}
          </p>
          {owned && !maxed && (
            <p className="muted small pas-altar-display__next">
              Next level:{' '}
              {def.stats.map((line, i) => (
                <span key={line.stat}>
                  {i > 0 && ', '}
                  {f.mult(boostValue(passiveLineValue(line, level + 1, maxLevel), power))}
                </span>
              ))}
            </p>
          )}
          <div className="pas-altar-display__level">
            {maxed ? (
              <span className="pas-altar-display__max">MAX LEVEL</span>
            ) : owned ? (
              <ProgressBar
                value={up.cost > 0 ? up.progress / up.cost : 0}
                height={16}
                color={RARITY_INFO[def.rarity].color}
                color2={RARITY_INFO[def.rarity].glow}
                label={`${f.num(Math.floor(up.progress))} / ${f.num(up.cost)} Shards to level ${level + 1}`}
              />
            ) : (
              <ProgressBar value={0} height={10} color={RARITY_INFO[def.rarity].color} color2={RARITY_INFO[def.rarity].glow} />
            )}
          </div>
          {owned && !maxed && (
            <div className="pas-altar-display__upgrade">
              <Button variant="gem" size="sm" icon="sparkle" disabled={!up.affordable} onClick={() => upgrade(false)} sound={null}>
                Upgrade · {f.num(up.remaining)} Shards
              </Button>
              <Button variant="ghost" size="sm" disabled={!up.affordable} onClick={() => upgrade(true)} sound={null}>
                Max
              </Button>
            </div>
          )}
          {owned && (
            <Button
              variant={equipped ? 'ghost' : 'primary'}
              size="sm"
              onClick={() => store.update((s) => (equipped ? unequipPassive(s, def.id) : equipPassive(s, def.id)))}
            >
              {equipped ? 'Unequip' : replaces ? `Equip (replaces ${PASSIVE_BY_ID[replaces].name})` : 'Equip'}
            </Button>
          )}
        </>
      )}
    </div>
  );
}

const tierOf = (r: PassiveRollResult) => RARITY_INFO[PASSIVE_BY_ID[r.passiveId].rarity].tier;

export function PassivesPage() {
  const store = useStore();
  const game = useGame();
  const f = useFormat();
  const m = useMultipliers();
  const rates = getPassiveRates(getPassiveLuck(game, m));
  const rollAnimMs = getRollAnimMs(game, m);
  const [selected, setSelected] = useState<string>(() => game.passives.equipped[0] ?? rates[0].passive.id);
  const [rolling, setRolling] = useState<string | null>(null);
  const [flash, setFlash] = useState(0);
  const [lastRoll, setLastRoll] = useState<PassiveRollResult[]>([]);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((t) => clearTimeout(t)), []);

  const land = (results: PassiveRollResult[], playSound: boolean) => {
    // Show the rarest result of the batch.
    const best = [...results].sort((a, b) => tierOf(b) - tierOf(a))[0];
    setRolling(null);
    setSelected(best.passiveId);
    setLastRoll(results);
    setFlash((n) => n + 1);
    if (playSound) playRarity(tierOf(best));
  };

  useGameEvent((event) => {
    if (event.type !== 'passiveRoll') return;
    timers.current.forEach((t) => clearTimeout(t));
    timers.current = [];
    const { results } = event;
    if (event.auto || game.settings.reducedMotion) {
      // Auto rolls land at once; only rare finds make a sound so it never gets noisy.
      land(results, !event.auto || Math.max(...results.map(tierOf)) >= 2);
      return;
    }
    // Manual rolls flick through the pool before landing, like a slot reel.
    const ids = rates.map((r) => r.passive.id);
    for (let t = 0; t < rollAnimMs; t += 70) {
      timers.current.push(window.setTimeout(() => setRolling(ids[Math.floor(Math.random() * ids.length)]), t));
    }
    timers.current.push(window.setTimeout(() => land(results, true), rollAnimMs));
  });

  const roll = (count: number) => {
    const failure = store.rollPassives(count);
    if (failure === 'funds') store.toast(`Not enough Passive Shards (${f.num(PASSIVE_CONFIG.rollCost * count)} needed).`, 'error');
    else if (failure === 'locked') store.toast(`Rolling ${count} at once unlocks at Rebirth ${PASSIVE_CONFIG.bulkRollRebirths}.`, 'error');
  };

  const shards = game.currencies.passiveShards;
  const slots = getPassiveSlots(game);
  const index = getPassiveIndexProgress(game);
  const autoUnlocked = canAutoRoll(game);
  const bulkUnlocked = canBulkRoll(game);
  const bulk = PASSIVE_CONFIG.bulkRollCount;
  const shown = PASSIVE_BY_ID[rolling ?? selected] ?? rates[0].passive;
  const exclusives = PASSIVES.filter((p) => p.exclusive);
  const percent = (chance: number) => `${(chance * 100).toFixed(chance < 0.1 ? 1 : 0)}%`;

  return (
    <div className="page">
      <PageHeader item={NAV_BY_ID.passives} />

      <div className="collection-bar">
        <span className="chip" style={{ '--accent': '#e879f9' } as CSSProperties}>
          <Icon name="shard" size={14} /> {f.num(shards)} Shards
        </span>
        <span className="chip" style={{ '--accent': '#818cf8' } as CSSProperties}>
          Collection {index.discovered}/{index.total}
        </span>
        <span className="chip" style={{ '--accent': '#38bdf8' } as CSSProperties}>
          Equipped {game.passives.equipped.length}/{slots}
        </span>
        <span className="chip" style={{ '--accent': '#a78bfa' } as CSSProperties}>
          {f.count(game.passives.totalRolls)} rolls
        </span>
        <span className="chip" style={{ '--accent': '#e879f9' } as CSSProperties}>
          Passive Luck {f.mult(m.passiveLuck.total)}
        </span>
        <span className="chip" style={{ '--accent': '#a3e635' } as CSSProperties}>
          Passive Speed {f.mult(m.passiveSpeed.total)}
        </span>
        <BonusSummary label="Passives" bonus={passiveContribution(game)} />
      </div>

      <div className="pas-altar-layout">
        <Panel className="pas-altar" title="Passive Altar" icon="passive" accent="#e879f9" accent2="#818cf8">
          <div className="pas-altar__body">
            <aside className="pas-altar__rates" aria-label="Roll rates">
              <h3>Rates</h3>
              <ul>
                {rates.map(({ passive, chance }) => (
                  <li key={passive.id}>
                    <button
                      type="button"
                      className={`pas-altar-rate ${passive.id === shown.id ? 'pas-altar-rate--active' : ''} ${game.passives.owned[passive.id] ? '' : 'pas-altar-rate--unknown'}`}
                      style={rarityVars(passive)}
                      onClick={() => setSelected(passive.id)}
                    >
                      <span className="pas-altar-rate__name">{passive.name}</span>
                      <span className="pas-altar-rate__chance">{percent(chance)}</span>
                    </button>
                  </li>
                ))}
                {exclusives.map((passive) => (
                  <li key={passive.id}>
                    <button
                      type="button"
                      className={`pas-altar-rate pas-altar-rate--exclusive ${passive.id === shown.id ? 'pas-altar-rate--active' : ''}`}
                      style={rarityVars(passive)}
                      onClick={() => setSelected(passive.id)}
                    >
                      <span className="pas-altar-rate__name">{game.passives.owned[passive.id] ? passive.name : '???'}</span>
                      <span className="pas-altar-rate__chance">Expedition</span>
                    </button>
                  </li>
                ))}
              </ul>
            </aside>

            <div className="pas-altar__main">
              <PassiveDisplay def={shown} rolling={rolling !== null} flash={flash} />

              {lastRoll.length > 1 && !rolling && (
                <div className="pas-altar__last" aria-label="Last roll">
                  {lastRoll.map((r, i) => {
                    const def = PASSIVE_BY_ID[r.passiveId];
                    return (
                      <button key={i} type="button" className="pas-altar__last-chip" style={rarityVars(def)} onClick={() => setSelected(def.id)}>
                        {def.art} {def.name}
                        <small>{r.isNew ? 'NEW' : r.refund ? `+${r.refund} Shards` : `Lv ${r.level}`}</small>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="pas-altar__buttons">
                <button type="button" className="pas-altar-btn" disabled={shards < PASSIVE_CONFIG.rollCost || rolling !== null} onClick={() => roll(1)}>
                  <span className="pas-altar-btn__cost">
                    <Icon name="shard" size={13} /> {PASSIVE_CONFIG.rollCost} Shards
                  </span>
                  Roll
                </button>
                <button
                  type="button"
                  className="pas-altar-btn"
                  disabled={!bulkUnlocked || shards < PASSIVE_CONFIG.rollCost * bulk || rolling !== null}
                  onClick={() => roll(bulk)}
                  title={bulkUnlocked ? undefined : `Unlocks at Rebirth ${PASSIVE_CONFIG.bulkRollRebirths}`}
                >
                  <span className="pas-altar-btn__cost">
                    {bulkUnlocked ? (
                      <>
                        <Icon name="shard" size={13} /> {PASSIVE_CONFIG.rollCost * bulk} Shards
                      </>
                    ) : (
                      <>
                        <Icon name="lock" size={13} /> Rebirth {PASSIVE_CONFIG.bulkRollRebirths}
                      </>
                    )}
                  </span>
                  Roll x{bulk}
                </button>
                <button
                  type="button"
                  className={`pas-altar-btn pas-altar-btn--auto ${game.passives.autoRoll ? 'pas-altar-btn--on' : ''}`}
                  disabled={!autoUnlocked}
                  aria-pressed={game.passives.autoRoll}
                  aria-label="Auto Roll"
                  onClick={() => store.setAutoRollPassives(!game.passives.autoRoll)}
                  title={autoUnlocked ? 'Rolls by itself while the game is open' : `Unlocks at Rebirth ${PASSIVE_CONFIG.autoRollRebirths}`}
                >
                  <span className="pas-altar-btn__cost">
                    {autoUnlocked ? (
                      game.passives.autoRoll ? 'ON' : 'OFF'
                    ) : (
                      <>
                        <Icon name="lock" size={13} /> Rebirth {PASSIVE_CONFIG.autoRollRebirths}
                      </>
                    )}
                  </span>
                  Auto
                </button>
              </div>
              <p className="muted small pas-altar__hint">
                Spend Shards to level a Passive up; duplicates fill part of the next level for free, and a maxed Passive's duplicates give back{' '}
                {PASSIVE_CONFIG.maxedRefund} Shards. Rarer Passives start stronger, carry more stats and reach higher levels. Earn Shards on Expeditions.
                Passive Luck and Passive Speed come from the Upgrade Tree.
              </p>
            </div>
          </div>
        </Panel>

        <Panel
          className="pas-altar-collection"
          title="Collection"
          icon="layers"
          accent="#818cf8"
          accent2="#e879f9"
          actions={
            <div className="pas-altar-collection__actions">
              <Button variant="primary" size="sm" disabled={index.discovered === 0} onClick={() => store.update(equipBestPassives)}>
                Equip Best
              </Button>
              <Button variant="ghost" size="sm" disabled={game.passives.equipped.length === 0} onClick={() => store.update(unequipAllPassives)}>
                Unequip All
              </Button>
            </div>
          }
        >
          <div className="passive-grid">
            {PASSIVES.map((def) => {
              const owned = game.passives.owned[def.id];
              const equipped = game.passives.equipped.includes(def.id);
              return (
                <button
                  key={def.id}
                  type="button"
                  className={`passive-tile ${owned ? '' : 'passive-tile--unknown'} ${def.id === shown.id ? 'passive-tile--active' : ''}`}
                  style={rarityVars(def)}
                  onClick={() => setSelected(def.id)}
                  aria-label={owned ? `${def.name}, level ${owned.level}${equipped ? ', equipped' : ''}` : 'Unknown Passive'}
                >
                  <span className="passive-tile__art">{owned ? def.art : '?'}</span>
                  <span className="passive-tile__name">{owned ? def.name : '???'}</span>
                  {owned && <span className="passive-tile__level">{owned.level >= PASSIVE_CONFIG.maxLevels[def.rarity] ? 'MAX' : `Lv ${owned.level}`}</span>}
                  {equipped && (
                    <span className="passive-tile__check">
                      <Icon name="check" size={16} strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="muted small">
            {slots} slot{slots === 1 ? '' : 's'}, one copy of each Passive. Soul Socket in the Upgrade Tree and Ultra Prestige 3 add more.
          </p>
        </Panel>
      </div>
    </div>
  );
}
