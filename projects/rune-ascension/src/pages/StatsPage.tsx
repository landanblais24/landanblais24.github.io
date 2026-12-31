import { Leaderboards } from '../components/stats/Leaderboards';
import { getRuneLevelBonus } from '../systems/prestigeEffects';
import { NAV_BY_ID } from '../config/navigation';
import { PageHeader } from '../components/layout/PageHeader';
import { Panel } from '../components/ui/Panel';
import { useFormat, useGame, useMultipliers } from '../hooks/useGame';
import { getCashPerSecond, getGemIntervalMs, getGemsPerPayout } from '../systems/currency';
import { MULTIPLIER_SOURCES, MULTIPLIER_STATS, SOURCE_INFO, STAT_INFO, type MultiplierStat } from '../systems/multipliers';
import { formatDuration } from '../utils/format';
import { RUNE_BY_ID } from '../config/runes';
import { RARITY_INFO } from '../data/rarities';
import { getCollectionProgress } from '../systems/runes';

export function StatsPage() {
  const game = useGame();
  const m = useMultipliers();
  const f = useFormat();
  // Rune Clone only has "+N" lines: show the copies it adds, not a multiplier.
  const showStat = (stat: MultiplierStat, v: number) => (stat === 'runeClone' ? `+${f.num(v - 1)}` : f.mult(v));
  const s = game.stats;
  const runes = getCollectionProgress(game);
  const rarest = Object.keys(game.runes.owned)
    .map((id) => RUNE_BY_ID[id])
    .filter(Boolean)
    .sort((a, b) => RARITY_INFO[b.rarity].tier - RARITY_INFO[a.rarity].tier || b.oneIn - a.oneIn)[0];

  return (
    <div className="page">
      <PageHeader item={NAV_BY_ID.stats} />

      <div className="stats-grid">
        <Panel title="Currencies" icon="cash" accent="#4ade80" accent2="#22d3ee">
          <dl className="kv kv--rows">
            <div>
              <dt>Cash</dt>
              <dd>${f.num(game.currencies.cash)}</dd>
            </div>
            <div>
              <dt>Cash per second</dt>
              <dd>${f.num(getCashPerSecond(game, m))}</dd>
            </div>
            <div>
              <dt>Gems</dt>
              <dd>{f.num(game.currencies.gems)}</dd>
            </div>
            <div>
              <dt>Gems per payout</dt>
              <dd>{f.num(getGemsPerPayout(game, m))}</dd>
            </div>
            <div>
              <dt>Gem timer</dt>
              <dd>{formatDuration(getGemIntervalMs(game, m))}</dd>
            </div>
            <div>
              <dt>Passive Shards</dt>
              <dd>{f.num(game.currencies.passiveShards)}</dd>
            </div>
          </dl>
        </Panel>

        <Panel title="Lifetime" icon="clock" accent="#818cf8" accent2="#c084fc">
          <dl className="kv kv--rows">
            <div>
              <dt>Total Cash earned</dt>
              <dd>${f.num(s.totalCashEarned)}</dd>
            </div>
            <div>
              <dt>Total Cash spent</dt>
              <dd>${f.num(s.totalCashSpent)}</dd>
            </div>
            <div>
              <dt>Highest Cash held</dt>
              <dd>${f.num(s.highestCash)}</dd>
            </div>
            <div>
              <dt>Total Gems earned</dt>
              <dd>{f.num(s.totalGemsEarned)}</dd>
            </div>
            <div>
              <dt>Gem payouts</dt>
              <dd>{f.count(s.gemPayouts)}</dd>
            </div>
            <div>
              <dt>Time played</dt>
              <dd>{formatDuration(s.playTimeMs)}</dd>
            </div>
            <div>
              <dt>Offline time credited</dt>
              <dd>{formatDuration(s.offlineTimeMs)}</dd>
            </div>
            <div>
              <dt>Save started</dt>
              <dd>{new Date(s.createdAt).toLocaleDateString()}</dd>
            </div>
          </dl>
        </Panel>

        <Panel title="Runes" icon="rune" accent="#a78bfa" accent2="#38bdf8">
          <dl className="kv kv--rows">
            <div>
              <dt>Runes opened</dt>
              <dd>{f.count(game.runes.totalOpened)}</dd>
            </div>
            <div>
              <dt>Discovered</dt>
              <dd>
                {runes.discovered} / {runes.total}
              </dd>
            </div>
            <div>
              <dt>Max level</dt>
              <dd>{runes.maxed}</dd>
            </div>
            <div>
              <dt>Rarest found</dt>
              <dd>{rarest ? `${rarest.name} (${RARITY_INFO[rarest.rarity].label})` : 'None yet'}</dd>
            </div>
          </dl>
        </Panel>

        <Panel title="Collections" icon="layers" accent="#f472b6" accent2="#22d3ee">
          <dl className="kv kv--rows">
            <div>
              <dt>Pets owned / hatched</dt>
              <dd>
                {f.count(game.pets.owned.length)} / {f.count(game.pets.totalHatched)}
              </dd>
            </div>
            <div>
              <dt>Artifacts owned</dt>
              <dd>{f.count(game.artifacts.owned.length)}</dd>
            </div>
            <div>
              <dt>Passives unlocked / rolls</dt>
              <dd>
                {f.count(Object.keys(game.passives.owned).length)} / {f.count(game.passives.totalRolls)}
              </dd>
            </div>
            <div>
              <dt>Troops recruited</dt>
              <dd>{Object.keys(game.expeditions.troops).length}</dd>
            </div>
            <div>
              <dt>Expedition rewards / claims</dt>
              <dd>
                {f.count(game.expeditions.totalRolls)} / {f.count(game.expeditions.totalClaims)}
              </dd>
            </div>
            <div>
              <dt>Shards earned</dt>
              <dd>{f.num(game.stats.totalShardsEarned)}</dd>
            </div>
          </dl>
        </Panel>

        <Panel title="Ascension" icon="ultra" accent="#fb923c" accent2="#e879f9">
          <dl className="kv kv--rows">
            <div>
              <dt>Rebirths (best / all time)</dt>
              <dd>
                {f.num(game.progression.rebirths)} ({f.num(game.progression.bestRebirths)} / {f.num(game.stats.totalRebirths)})
              </dd>
            </div>
            <div>
              <dt>Prestiges (best / all time)</dt>
              <dd>
                {f.count(game.progression.prestiges)} ({f.count(game.progression.bestPrestiges)} / {f.count(game.stats.totalPrestiges)})
              </dd>
            </div>
            <div>
              <dt>Ultra Prestiges</dt>
              <dd>{f.count(game.progression.ultraPrestiges)}</dd>
            </div>
            <div>
              <dt>Prestige Points (now / all time)</dt>
              <dd>
                {f.count(game.progression.prestigePoints)} / {f.count(game.stats.totalPrestigePoints)}
              </dd>
            </div>
            <div>
              <dt>Rune level bonus</dt>
              <dd>+{getRuneLevelBonus(game)}</dd>
            </div>
          </dl>
        </Panel>

        <Leaderboards />

        <Panel className="stats-grid__wide" title="Multipliers" icon="sparkle" accent="#a78bfa" accent2="#38bdf8">
          <p className="muted small">
            Every bonus in the game is multiplied together here. Each column is a source; the total is what the game
            actually uses. Sources light up as their systems unlock.
          </p>
          <div className="table-wrap">
            <table className="mult-table">
              <thead>
                <tr>
                  <th>Stat</th>
                  <th className="mult-table__total">Total</th>
                  {MULTIPLIER_SOURCES.map((source) => (
                    <th key={source}>{SOURCE_INFO[source].label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {MULTIPLIER_STATS.map((stat) => (
                  <tr key={stat}>
                    <th scope="row">
                      <span className="mult-table__stat">{STAT_INFO[stat].label}</span>
                      <span className="mult-table__affects">{STAT_INFO[stat].affects}</span>
                    </th>
                    <td className="mult-table__total">{showStat(stat, m[stat].total)}</td>
                    {MULTIPLIER_SOURCES.map((source) => {
                      const value = m[stat].bySource[source];
                      return (
                        <td key={source} className={value === 1 ? 'mult-table__neutral' : 'mult-table__active'}>
                          {showStat(stat, value)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
}
