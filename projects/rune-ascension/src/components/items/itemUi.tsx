import { passiveStats } from '../../systems/passives';
import type { CSSProperties } from 'react';
import { ARTIFACT_BY_ID, type ArtifactDef } from '../../config/artifacts';
import { PASSIVE_BY_ID, type PassiveDef } from '../../config/passives';
import { PET_BY_ID, type PetDef, type StatBonus } from '../../config/pets';
import { RARITY_INFO, type Rarity } from '../../data/rarities';
import { useFormat } from '../../hooks/useGame';
import { boostValue } from '../../systems/equipment';
import { STAT_INFO, type MultiplierStat } from '../../systems/multipliers';
import { STAT_COLORS } from '../runes/runeUi';

export type ItemKind = 'pet' | 'artifact' | 'passive';

export interface ItemView {
  kind: ItemKind;
  id: string;
  name: string;
  rarity: Rarity;
  stats: StatBonus;
  pet?: PetDef;
  artifact?: ArtifactDef;
  passive?: PassiveDef;
}

export function viewItem(kind: ItemKind, id: string): ItemView | null {
  if (kind === 'pet') {
    const pet = PET_BY_ID[id];
    return pet ? { kind, id, name: pet.name, rarity: pet.rarity, stats: pet.stats, pet } : null;
  }
  if (kind === 'passive') {
    const passive = PASSIVE_BY_ID[id];
    return passive ? { kind, id, name: passive.name, rarity: passive.rarity, stats: passiveStats(id, 1), passive } : null;
  }
  const artifact = ARTIFACT_BY_ID[id];
  return artifact ? { kind, id, name: artifact.name, rarity: artifact.rarity, stats: artifact.stats, artifact } : null;
}

export function rarityStyle(rarity: Rarity): CSSProperties {
  const info = RARITY_INFO[rarity];
  return { '--r': info.color, '--rg': info.glow } as CSSProperties;
}

/** SVG ring or necklace with its gem colour. */
function ArtifactArt({ def, size }: { def: ArtifactDef; size: number }) {
  const gradId = `art-${def.id}`;
  return (
    <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <radialGradient id={gradId} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.9" />
          <stop offset="45%" stopColor={def.gem} />
          <stop offset="100%" stopColor={def.gem} stopOpacity="0.55" />
        </radialGradient>
      </defs>
      {def.kind === 'ring' ? (
        <>
          <ellipse cx="24" cy="30" rx="14" ry="12" fill="none" stroke="#fde68a" strokeWidth="4" />
          <ellipse cx="24" cy="30" rx="14" ry="12" fill="none" stroke="#b45309" strokeWidth="1" opacity="0.5" />
          <path d="M17 17 24 9l7 8-7 6z" fill={`url(#${gradId})`} stroke="#fff" strokeWidth="1" />
        </>
      ) : (
        <>
          <path d="M8 8c2 14 8 20 16 22 8-2 14-8 16-22" fill="none" stroke="#e2e8f0" strokeWidth="2.5" strokeDasharray="2 2.5" />
          <path d="M24 28l7 7-7 9-7-9z" fill={`url(#${gradId})`} stroke="#fff" strokeWidth="1" />
        </>
      )}
    </svg>
  );
}

export function ItemPortrait({ item, size = 64, hidden = false }: { item: ItemView; size?: number; hidden?: boolean }) {
  return (
    <span className={`item-portrait item-portrait--${item.kind} ${hidden ? 'item-portrait--hidden' : ''}`} style={{ ...rarityStyle(item.rarity), width: size, height: size }}>
      {hidden ? (
        <span className="item-portrait__q" style={{ fontSize: size * 0.42 }}>
          ?
        </span>
      ) : item.pet || item.passive ? (
        <span className="item-portrait__emoji" style={{ fontSize: size * (item.passive ? 0.46 : 0.52) }}>
          {item.pet?.art ?? item.passive?.art}
        </span>
      ) : (
        item.artifact && <ArtifactArt def={item.artifact} size={size} />
      )}
    </span>
  );
}

/** Stat lines as "Cash x1.80", with the Attunement boost applied. */
export function StatLines({ stats, power = 0, compact = false }: { stats: StatBonus; power?: number; compact?: boolean }) {
  const f = useFormat();
  return (
    <ul className={`stat-lines ${compact ? 'stat-lines--compact' : ''}`}>
      {(Object.entries(stats) as [MultiplierStat, number][]).map(([stat, value]) => (
        <li key={stat} style={{ color: STAT_COLORS[stat] }}>
          <span>{STAT_INFO[stat].label}</span>
          <strong>{f.mult(boostValue(value, power))}</strong>
        </li>
      ))}
    </ul>
  );
}

/** "Cash x1.80 · Gem Speed x1.12" for everything an equipped set gives, or "No bonus yet". */
export function BonusSummary({ label, bonus }: { label: string; bonus: Partial<Record<MultiplierStat, number>> }) {
  const f = useFormat();
  const entries = (Object.entries(bonus) as [MultiplierStat, number][]).filter(([, v]) => v !== 1);
  return (
    <span className="chip bonus-chip" style={{ '--accent': '#4ade80' } as CSSProperties}>
      {label}:{' '}
      {entries.length === 0
        ? 'no bonus yet'
        : entries.map(([stat, value], i) => (
            <span key={stat} style={{ color: STAT_COLORS[stat] }}>
              {i > 0 && ' · '}
              {STAT_INFO[stat].label} {f.mult(value)}
            </span>
          ))}
    </span>
  );
}
