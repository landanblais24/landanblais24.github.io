import type { CSSProperties, ReactNode } from 'react';
import { ARTIFACT_BY_ID } from '../../config/artifacts';
import type { RewardEntry } from '../../config/expeditions';
import { TROOP_BY_ID, TROOP_CONFIG } from '../../config/troops';
import { RARITY_INFO } from '../../data/rarities';
import { useFormat, useGame } from '../../hooks/useGame';
import { getTroopBonuses, getTroopLevel, getTroopPower } from '../../systems/troops';
import { ItemPortrait, rarityStyle, viewItem } from '../items/itemUi';
import { Icon } from '../ui/Icon';

export function TroopPortrait({ troopId, size = 56, level }: { troopId: string; size?: number; level?: number }) {
  const def = TROOP_BY_ID[troopId];
  if (!def) return null;
  return (
    <span className="troop-portrait" style={{ ...rarityStyle(def.rarity), width: size, height: size }}>
      <span style={{ fontSize: size * 0.5 }}>{def.art}</span>
      {level !== undefined && level > 0 && <span className="troop-portrait__level">{level}</span>}
    </span>
  );
}

/** "+25% Loot · +10% Speed" with Drill Sergeant applied. */
export function TroopBonusText({ troopId }: { troopId: string }) {
  const game = useGame();
  const b = getTroopBonuses(game, troopId);
  const parts: ReactNode[] = [];
  if (b.loot) parts.push(<span key="l" className="bonus-loot">+{Math.round(b.loot * 100)}% Loot</span>);
  if (b.speed) parts.push(<span key="s" className="bonus-speed">+{Math.round(b.speed * 100)}% Speed</span>);
  if (b.rare) parts.push(<span key="r" className="bonus-rare">+{Math.round(b.rare * 100)}% Rare finds</span>);
  if (!parts.length) return <span className="muted">No bonus</span>;
  return <span className="troop-bonuses">{parts}</span>;
}

/** Card used by the troop picker and the Barracks. */
export function TroopCard({
  troopId,
  selected,
  disabled,
  note,
  onClick,
  children,
}: {
  troopId: string;
  selected?: boolean;
  disabled?: boolean;
  note?: string;
  onClick?: () => void;
  children?: ReactNode;
}) {
  const game = useGame();
  const f = useFormat();
  const def = TROOP_BY_ID[troopId];
  const level = getTroopLevel(game, troopId);
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      className={`troop-card ${selected ? 'troop-card--selected' : ''} ${disabled ? 'troop-card--disabled' : ''}`}
      style={rarityStyle(def.rarity)}
      onClick={disabled ? undefined : onClick}
      aria-pressed={onClick ? selected : undefined}
    >
      {note && <span className="troop-card__note">{note}</span>}
      <TroopPortrait troopId={troopId} size={60} level={level || undefined} />
      <strong className="troop-card__name">{def.name}</strong>
      <span className="troop-card__rarity">{RARITY_INFO[def.rarity].label}</span>
      <span className="troop-card__power">
        <Icon name="sword" size={14} /> {f.num(getTroopPower(game, troopId) || def.power)} Power
        {level > 0 && <small className="muted"> · Lv {level}/{TROOP_CONFIG.maxLevel}</small>}
      </span>
      <TroopBonusText troopId={troopId} />
      {children}
    </Tag>
  );
}

/** One possible reward with its chance. */
export function RewardChip({ entry, chance, lootMult }: { entry: RewardEntry; chance: number; lootMult: number }) {
  const game = useGame();
  const f = useFormat();
  let icon: ReactNode;
  let label: string;
  let style: CSSProperties | undefined;
  switch (entry.kind) {
    case 'cash':
      icon = <Icon name="cash" size={20} />;
      label = `${f.num(entry.minutes * lootMult)} min of Cash`;
      style = { '--r': '#4ade80' } as CSSProperties;
      break;
    case 'gems':
      icon = <Icon name="gem" size={20} />;
      label = `${f.count(Math.round(entry.min * lootMult))}-${f.count(Math.round(entry.max * lootMult))} Gems`;
      style = { '--r': '#38bdf8' } as CSSProperties;
      break;
    case 'shards':
      icon = <Icon name="shard" size={20} />;
      label = `${f.count(Math.round(entry.min * lootMult))}-${f.count(Math.round(entry.max * lootMult))} Shards`;
      style = { '--r': '#e879f9' } as CSSProperties;
      break;
    case 'artifact':
      icon = <Icon name="ring" size={20} />;
      label = `${RARITY_INFO[entry.rarity].label} Shop Artifact`;
      style = { '--r': RARITY_INFO[entry.rarity].color } as CSSProperties;
      break;
    case 'exclusive': {
      const found = !!game.artifacts.found[entry.artifactId];
      icon = <ItemPortrait item={viewItem('artifact', entry.artifactId)!} size={26} hidden={!found} />;
      label = found ? `${ARTIFACT_BY_ID[entry.artifactId].name} (exclusive)` : 'Exclusive Artifact';
      style = rarityStyle(ARTIFACT_BY_ID[entry.artifactId].rarity);
      break;
    }
    case 'passive': {
      const view = viewItem('passive', entry.passiveId)!;
      const found = !!game.passives.owned[entry.passiveId];
      icon = <ItemPortrait item={view} size={26} hidden={!found} />;
      label = found ? `${view.name} (exclusive Passive)` : 'Exclusive Passive';
      style = rarityStyle(view.rarity);
      break;
    }
  }
  const pct = chance * 100;
  return (
    <span className={`reward-chip reward-chip--${entry.kind}`} style={style} title={`${label}: ${pct.toFixed(2)}%`}>
      <span className="reward-chip__icon">{icon}</span>
      <span className="reward-chip__pct">{pct >= 10 ? pct.toFixed(0) : pct >= 1 ? pct.toFixed(1) : pct.toFixed(2)}%</span>
    </span>
  );
}
