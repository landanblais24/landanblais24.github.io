import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ACHIEVEMENT_CATEGORIES, ACHIEVEMENT_CONFIG, ACHIEVEMENTS, achievementGems, TIER_COLORS, TIER_NAMES, type AchievementCategory, type AchievementDef } from '../config/achievements';
import { NAV_BY_ID } from '../config/navigation';
import { PageHeader } from '../components/layout/PageHeader';
import { Segmented, Toggle } from '../components/ui/Controls';
import { Icon } from '../components/ui/Icon';
import { Panel } from '../components/ui/Panel';
import { ProgressBar } from '../components/ui/ProgressBar';
import { useFormat, useGame, useMultipliers, useStore } from '../hooks/useGame';
import { getAchievementMetrics, getAchievementProgress, getCompletedCount, type AchievementProgress } from '../systems/achievements';
import { formatDuration } from '../utils/format';

type Fmt = ReturnType<typeof useFormat>;


/** Formats a metric value the way its goal reads ("$1.2M", "3h 20m", "1,204"). */
function formatMetric(def: AchievementDef, value: number, f: Fmt): string {
  if (def.metric === 'playTime') return formatDuration(value);
  if (def.metric === 'cashEarned') return `$${f.num(value)}`;
  return value >= 1e5 ? f.num(value) : f.count(Math.floor(value));
}

function AchievementCard({ def, progress }: { def: AchievementDef; progress: AchievementProgress }) {
  const f = useFormat();
  const secret = def.hidden && !progress.done;
  const color = TIER_COLORS[def.tier - 1];
  const category = ACHIEVEMENT_CATEGORIES.find((c) => c.id === def.category)!;
  return (
    <div className={`ach-card ${progress.done ? 'ach-card--done' : ''} ${secret ? 'ach-card--secret' : ''}`} style={{ '--tier': color } as CSSProperties}>
      <span className="ach-card__badge" title={`${TIER_NAMES[def.tier - 1]} tier`}>
        <Icon name={secret ? 'lock' : progress.done ? 'trophy' : category.icon} size={22} />
      </span>
      <div className="ach-card__body">
        <div className="ach-card__top">
          <h3>{secret ? '???' : def.name}</h3>
          <span className="ach-card__tier">{TIER_NAMES[def.tier - 1]}</span>
        </div>
        <p className="muted small">{secret ? 'A hidden achievement. Keep exploring.' : def.description}</p>
        {progress.done ? (
          <span className="ach-card__done">
            <Icon name="check" size={14} /> Completed {new Date(progress.doneAt!).toLocaleDateString()}
          </span>
        ) : (
          <>
            <ProgressBar value={progress.ratio} color={color} height={8} />
            {!secret && (
              <span className="ach-card__progress small muted">
                {formatMetric(def, progress.value, f)} / {formatMetric(def, def.goal, f)}
              </span>
            )}
          </>
        )}
      </div>
      <span className="ach-card__reward">
        <Icon name="gem" size={14} /> {f.num(achievementGems(def))}
      </span>
    </div>
  );
}

type Filter = 'all' | AchievementCategory;

export function AchievementsPage() {
  const store = useStore();
  const game = useGame();
  const m = useMultipliers();
  const f = useFormat();
  const [filter, setFilter] = useState<Filter>('all');
  const [hideDone, setHideDone] = useState(false);

  // Opening the page (and every new completion while it is open) clears the nav badge.
  const completed = getCompletedCount(game);
  useEffect(() => store.markAchievementsSeen(), [store, completed]);

  const metrics = useMemo(() => getAchievementMetrics(game), [game]);
  const list = ACHIEVEMENTS.map((def) => ({ def, progress: getAchievementProgress(game, def, metrics) }));
  const shown = list
    .filter(({ def, progress }) => (filter === 'all' || def.category === filter) && !(hideDone && progress.done))
    // Closest to done first, completed ones last.
    .sort((a, b) => Number(a.progress.done) - Number(b.progress.done) || b.progress.ratio - a.progress.ratio);
  const gemsEarned = list.filter((x) => x.progress.done).reduce((a, x) => a + achievementGems(x.def), 0);

  const options = [
    { value: 'all' as Filter, label: 'All' },
    ...ACHIEVEMENT_CATEGORIES.map((c) => {
      const inCat = list.filter((x) => x.def.category === c.id);
      return { value: c.id as Filter, label: `${c.label} ${inCat.filter((x) => x.progress.done).length}/${inCat.length}` };
    }),
  ];

  return (
    <div className="page">
      <PageHeader item={NAV_BY_ID.achievements} />

      <div className="ach-summary">
        <div className="ach-summary__ring" style={{ '--p': completed / ACHIEVEMENTS.length } as CSSProperties}>
          <strong>{completed}</strong>
          <span>of {ACHIEVEMENTS.length}</span>
        </div>
        <dl className="ach-summary__stats">
          <div>
            <dt>Achievement Cash bonus</dt>
            <dd className="text-good">{f.mult(m.cash.bySource.achievements)}</dd>
            <span className="muted small">+{Math.round(ACHIEVEMENT_CONFIG.cashPerAchievement * 100)}% per achievement</span>
          </div>
          <div>
            <dt>Gems from achievements</dt>
            <dd className="ach-summary__gems">{f.num(gemsEarned)}</dd>
            <span className="muted small">paid once when each one completes</span>
          </div>
        </dl>
      </div>

      <Panel
        title="Achievements"
        icon="trophy"
        accent="#facc15"
        accent2="#4ade80"
        actions={
          <label className="ach-hide">
            <span className="small">Hide completed</span>
            <Toggle checked={hideDone} onChange={setHideDone} label="Hide completed" />
          </label>
        }
      >
        <div className="ach-filter">
          <Segmented label="Category" value={filter} options={options} onChange={setFilter} />
        </div>
        {shown.length === 0 ? (
          <p className="muted ach-empty">Everything here is completed. Nice work!</p>
        ) : (
          <div className="ach-grid">
            {shown.map(({ def, progress }) => (
              <AchievementCard key={def.id} def={def} progress={progress} />
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
