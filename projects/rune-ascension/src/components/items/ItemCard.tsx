import { RARITY_INFO } from '../../data/rarities';
import { Icon } from '../ui/Icon';
import { ItemPortrait, rarityStyle, StatLines, type ItemView } from './itemUi';

interface Props {
  item: ItemView;
  equipped?: boolean;
  locked?: boolean;
  power?: number;
  onClick?: () => void;
  /** Bumped to replay the "just obtained" flash. */
  flash?: number;
}

export function ItemCard({ item, equipped, locked, power = 0, onClick, flash }: Props) {
  const info = RARITY_INFO[item.rarity];
  return (
    <button
      type="button"
      className={`item-card item-card--${item.rarity} ${equipped ? 'item-card--equipped' : ''}`}
      style={rarityStyle(item.rarity)}
      onClick={onClick}
    >
      {flash ? <span key={flash} className="item-card__flash" /> : null}
      <span className="item-card__badges">
        {equipped && <span className="item-card__equipped">Equipped</span>}
        {locked && (
          <span className="item-card__lock" title="Locked">
            <Icon name="lock" size={13} />
          </span>
        )}
      </span>
      <ItemPortrait item={item} size={58} />
      <span className="item-card__name">{item.name}</span>
      <span className="item-card__rarity">{info.label}</span>
      <StatLines stats={item.stats} power={power} compact />
    </button>
  );
}
