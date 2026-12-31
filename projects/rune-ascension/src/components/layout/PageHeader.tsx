import type { CSSProperties } from 'react';
import type { NavItem } from '../../config/navigation';
import { Icon } from '../ui/Icon';

export function PageHeader({ item }: { item: NavItem }) {
  return (
    <div className="page-header" style={{ '--accent': item.accent, '--accent-2': item.accent2 } as CSSProperties}>
      <span className="page-header__icon">
        <Icon name={item.icon} size={30} />
      </span>
      <div>
        <h1 className="page-header__title">{item.label}</h1>
        <p className="page-header__tagline">{item.tagline}</p>
      </div>
    </div>
  );
}
