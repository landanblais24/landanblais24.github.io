import type { CSSProperties } from 'react';
import type { NavItem } from '../config/navigation';
import { PageHeader } from '../components/layout/PageHeader';
import { Icon } from '../components/ui/Icon';
import { Panel } from '../components/ui/Panel';

/** Preview of a system that is not built yet. Contains no fake controls. */
export function LockedPage({ item }: { item: NavItem }) {
  return (
    <div className="page">
      <PageHeader item={item} />
      <Panel accent={item.accent} accent2={item.accent2} className="locked">
        <div className="locked__seal" style={{ '--accent': item.accent, '--accent-2': item.accent2 } as CSSProperties}>
          <Icon name={item.icon} size={56} />
          <span className="locked__badge">
            <Icon name="lock" size={16} strokeWidth={2.5} />
          </span>
        </div>
        <h2 className="locked__title">Sealed until Phase {item.phase}</h2>
        <p className="muted">This system is still being forged. When it arrives it will include:</p>
        <ul className="locked__features">
          {item.features.map((feature) => (
            <li key={feature}>
              <Icon name="sparkle" size={14} />
              {feature}
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
