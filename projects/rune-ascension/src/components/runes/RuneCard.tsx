import type { CSSProperties } from 'react';
import type { RuneDef } from '../../config/runes';
import { RARITY_INFO } from '../../data/rarities';
import { useFormat } from '../../hooks/useGame';
import { STAT_INFO } from '../../systems/multipliers';
import { runeMaxLevel, statValueAt, xpRequired } from '../../systems/runes';
import type { OwnedRune } from '../../systems/state';
import { playSfx } from '../../utils/audio';
import { RuneBadge } from './RuneBadge';
import { Icon } from '../ui/Icon';
import { UPGRADE_BY_ID } from '../../config/upgrades';
import { formatLineValue, STAT_COLORS } from './runeUi';

interface RuneCardProps {
  rune: RuneDef;
  owned?: OwnedRune;
  chance: number;
  /** Rune Expansions still needed: the Rune is locked out of the drop pool until they are bought. */
  missing?: string[];
  /** Briefly highlight the card (it was just rolled). */
  flash?: number;
  onSelect: (id: string) => void;
  /** Extra max levels from Ultra Prestiges and Ascendant Carving. */
  levelBonus: number;
}

export function RuneCard({ rune, owned, chance, missing = [], flash, onSelect, levelBonus: bonus }: RuneCardProps) {
  const locked = missing.length > 0;
  const f = useFormat();
  const info = RARITY_INFO[rune.rarity];
  const max = runeMaxLevel(rune, bonus);
  const level = owned?.level ?? 1;
  const isMax = !!owned && level >= max;
  const need = owned && !isMax ? xpRequired(rune.id, level) : 1;

  return (
    <button
      type="button"
      className={`rune-card rune-card--${rune.rarity} ${owned ? '' : 'rune-card--unknown'} ${isMax ? 'rune-card--max' : ''} ${locked ? 'rune-card--locked' : ''}`}
      style={{ '--r': info.color, '--rg': info.glow } as CSSProperties}
      onClick={() => {
        playSfx('open');
        onSelect(rune.id);
      }}
    >
      {flash ? <span key={flash} className="rune-card__flash" /> : null}
      <div className="rune-card__head">
        <RuneBadge glyph={rune.glyph} rarity={rune.rarity} size={52} hidden={!owned} />
        <div className="rune-card__title">
          <span className="rune-card__name">{rune.name}</span>
          <span className="rune-card__rarity">{info.label}</span>
          <span className="rune-card__odds">{locked ? 'Locked' : `1/${f.num(1 / chance)}`}</span>
        </div>
      </div>

      <div className="rune-card__level">
        {owned ? (
          <>
            <span className="rune-card__lvl">
              LVL {level}
              <small>/{max}</small>
            </span>
            <div className="rune-card__xp">
              <div className="rune-card__xp-fill" style={{ width: isMax ? '100%' : `${Math.min(100, (owned.xp / need) * 100)}%` }} />
              <span>{isMax ? 'MAX' : `${f.num(owned.xp)}/${f.num(need)}`}</span>
            </div>
          </>
        ) : locked ? (
          <span className="rune-card__locked">
            <Icon name="lock" size={12} /> Needs {missing.map((id) => UPGRADE_BY_ID[id]?.name ?? id).join(' + ')}
          </span>
        ) : (
          <span className="rune-card__undiscovered">Undiscovered</span>
        )}
      </div>

      <ul className="rune-card__stats">
        {rune.stats.map((line) => {
          const lineMax = owned && level >= line.maxLevel + bonus;
          return (
            <li key={line.stat}>
              <span className="rune-card__value">{formatLineValue(f, line, statValueAt(line, level, bonus))}</span>
              <span style={{ color: STAT_COLORS[line.stat] }}>{STAT_INFO[line.stat].label}</span>
              {lineMax && <span className="rune-card__max-tag">MAX</span>}
            </li>
          );
        })}
      </ul>
    </button>
  );
}
