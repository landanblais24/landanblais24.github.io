import type { CSSProperties, ReactNode } from 'react';
import { ACHIEVEMENT_BY_ID } from '../../config/achievements';
import { RUNE_BY_ID } from '../../config/runes';
import { RARITY_INFO } from '../../data/rarities';
import { useFormat, useGame } from '../../hooks/useGame';
import type { PrestigeRecord } from '../../systems/state';
import { formatDuration } from '../../utils/format';
import { Icon, type IconName } from '../ui/Icon';
import { Panel } from '../ui/Panel';

const MEDALS = ['#facc15', '#cbd5e1', '#cd7f32'];

interface Row {
  key: string;
  main: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
}

function Board({ title, icon, rows, empty }: { title: string; icon: IconName; rows: Row[]; empty: string }) {
  return (
    <div className="board">
      <h4 className="board__title">
        <Icon name={icon} size={16} /> {title}
      </h4>
      {rows.length === 0 ? (
        <p className="muted small board__empty">{empty}</p>
      ) : (
        <ol className="board__list">
          {rows.map((row, i) => (
            <li key={row.key} style={{ '--medal': MEDALS[i] ?? 'rgba(255,255,255,0.25)' } as CSSProperties}>
              <span className="board__rank">{i + 1}</span>
              <span className="board__main">
                {row.main}
                {row.sub && <span className="muted small">{row.sub}</span>}
              </span>
              <strong className="board__value">{row.value}</strong>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** Milestones shown in "Your splits": the achievement that marks each one. */
const SPLITS: { id: string; label: string }[] = [
  { id: 'rebirth_1', label: 'First Rebirth' },
  { id: 'cash_4', label: '$1T earned' },
  { id: 'prestige_1', label: 'First Prestige' },
  { id: 'secret_1', label: 'First Secret Rune' },
  { id: 'ultra_1', label: 'First Ultra Prestige' },
  { id: 'disc_4', label: 'All Runes discovered' },
];

/**
 * Personal leaderboards: the player's own best runs, ranked. Everything comes
 * from the save (Prestige records, discovered Runes, achievement dates).
 */
export function Leaderboards() {
  const game = useGame();
  const f = useFormat();
  const prestigeRow = (r: PrestigeRecord, value: ReactNode): Row => ({
    key: `${r.at}-${r.number}`,
    main: (
      <span>
        Prestige {f.count(r.number)}
        {r.ultras > 0 ? ` · Ultra ${r.ultras}` : ''}
      </span>
    ),
    sub: new Date(r.at).toLocaleDateString(),
    value,
  });

  const rarest = Object.entries(game.runes.owned)
    .filter(([id]) => id in RUNE_BY_ID)
    .map(([id, owned]) => ({ def: RUNE_BY_ID[id], owned }))
    .sort((a, b) => b.def.oneIn - a.def.oneIn)
    .slice(0, 5);

  const created = game.stats.createdAt;
  const splits = SPLITS.filter((s) => game.achievements.done[s.id] && ACHIEVEMENT_BY_ID[s.id]);

  return (
    <Panel className="stats-grid__wide" title="Personal Leaderboards" icon="trophy" accent="#facc15" accent2="#fb923c">
      <p className="muted small">Your best runs, ranked. Beat your own records to climb these boards.</p>
      <div className="boards">
        <Board
          title="Biggest Prestiges"
          icon="prestige"
          empty="Prestige to set your first record."
          rows={game.records.biggestPrestiges.map((r) => prestigeRow(r, `${f.count(r.points)} PP`))}
        />
        <Board
          title="Fastest Prestiges"
          icon="clock"
          empty="Prestige to set your first record."
          rows={game.records.fastestPrestiges.map((r) => prestigeRow(r, formatDuration(r.durationMs)))}
        />
        <Board
          title="Rarest Runes found"
          icon="rune"
          empty="Open Runes to fill this board."
          rows={rarest.map(({ def, owned }) => ({
            key: def.id,
            main: <span style={{ color: RARITY_INFO[def.rarity].color }}>{def.name}</span>,
            sub: `x${f.count(owned.found)} found · Lv ${owned.level}`,
            value: def.oneIn > 1 ? `1 in ${f.num(def.oneIn)}` : 'Base',
          }))}
        />
        <Board
          title="Your splits"
          icon="flag"
          empty="Your first Rebirth will show up here."
          rows={splits.map((s) => ({
            key: s.id,
            main: s.label,
            sub: new Date(game.achievements.done[s.id]).toLocaleDateString(),
            value: formatDuration(Math.max(0, game.achievements.done[s.id] - created)),
          }))}
        />
      </div>
    </Panel>
  );
}
