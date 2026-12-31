import type { CSSProperties } from 'react';
import { CATEGORY_BY_ID, RUNE_BY_ID, isRuneCategoryId } from '../../config/runes';
import { RARITY_INFO } from '../../data/rarities';
import { useFormat, useGame, useMultipliers } from '../../hooks/useGame';
import { STAT_INFO } from '../../systems/multipliers';
import { getRuneChances, getRuneLevelBonus, missingExpansions, runeMaxLevel, statValueAt, xpRequired } from '../../systems/runes';
import { UPGRADE_BY_ID } from '../../config/upgrades';
import { Modal } from '../ui/Modal';
import { ProgressBar } from '../ui/ProgressBar';
import { RuneBadge } from './RuneBadge';
import { formatLineValue, STAT_COLORS } from './runeUi';

export function RuneDetailModal({ runeId, onClose }: { runeId: string | null; onClose: () => void }) {
  const game = useGame();
  const m = useMultipliers();
  const f = useFormat();
  if (!runeId || !RUNE_BY_ID[runeId]) return null;

  const rune = RUNE_BY_ID[runeId];
  const category = CATEGORY_BY_ID[rune.category];
  const info = RARITY_INFO[rune.rarity];
  const owned = game.runes.owned[runeId];
  const bonus = getRuneLevelBonus(game);
  const max = runeMaxLevel(rune, bonus);
  const level = owned?.level ?? 1;
  const isMax = !!owned && level >= max;
  const need = owned && !isMax ? xpRequired(runeId, level) : 0;
  const missing = missingExpansions(game, rune);
  const chance = isRuneCategoryId(rune.category) ? getRuneChances(game, rune.category, m).find((c) => c.rune.id === runeId)?.chance ?? 0 : 0;

  return (
    <Modal open onClose={onClose} title={rune.name} accent={info.color} accent2={category.color} width={560}>
      <div className="rune-detail" style={{ '--r': info.color, '--rg': info.glow } as CSSProperties}>
        <div className="rune-detail__hero">
          <RuneBadge glyph={rune.glyph} rarity={rune.rarity} size={96} hidden={!owned} className="rune-detail__badge" />
          <div className="rune-detail__meta">
            <span className="rune-detail__rarity">{info.label}</span>
            <span className="muted">
              {category.name} rune · {missing.length ? 'not in the drop pool yet' : `1/${f.num(1 / chance)} chance`}
            </span>
            <span className="muted">{owned ? `Found ${f.count(owned.found)} time${owned.found === 1n ? '' : 's'}` : 'Not discovered yet'}</span>
          </div>
        </div>

        {owned ? (
          <div className="rune-detail__level">
            <div className="rune-detail__level-row">
              <strong>
                Level {level} / {max}
              </strong>
              {isMax && <span className="rune-detail__maxed">MAX LEVEL</span>}
            </div>
            <ProgressBar
              value={isMax ? 1 : owned.xp / need}
              color="#22d3ee"
              color2={info.color}
              height={18}
              label={isMax ? 'MAX' : `${f.num(owned.xp)} / ${f.num(need)} XP`}
            />
            {!isMax && <span className="muted small">Each duplicate gives {f.num(m.runeXp.total)} XP.</span>}
          </div>
        ) : (
          <p className="muted">
            {missing.length
              ? `Locked: buy ${missing.map((id) => UPGRADE_BY_ID[id]?.name ?? id).join(' and ')} in the Upgrade Tree (Rune Expansion branch) to add it to the ${category.name} altar.`
              : `Open ${category.name} runes to discover it.`}{' '}
            Values below are what it gives at level 1.
          </p>
        )}

        <table className="rune-detail__table">
          <thead>
            <tr>
              <th>Bonus</th>
              <th>Now</th>
              <th>Next level</th>
              <th>Maxes at</th>
            </tr>
          </thead>
          <tbody>
            {rune.stats.map((line) => {
              const lineMax = !!owned && level >= line.maxLevel + bonus;
              return (
                <tr key={line.stat}>
                  <th scope="row" style={{ color: STAT_COLORS[line.stat] }}>
                    {STAT_INFO[line.stat].label}
                    <small>{STAT_INFO[line.stat].affects}</small>
                  </th>
                  <td>{owned ? formatLineValue(f, line, statValueAt(line, level, bonus)) : '—'}</td>
                  <td>{lineMax ? <span className="rune-card__max-tag">MAX</span> : formatLineValue(f, line, statValueAt(line, owned ? level + 1 : 1, bonus))}</td>
                  <td>
                    Lv {line.maxLevel + bonus} · {formatLineValue(f, line, statValueAt(line, line.maxLevel + bonus, bonus))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
