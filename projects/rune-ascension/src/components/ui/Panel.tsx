import type { CSSProperties, ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

interface PanelProps {
  title?: ReactNode;
  icon?: IconName;
  /** Gradient border colours. */
  accent?: string;
  accent2?: string;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
  style?: CSSProperties;
}

/** The game's signature container: dark glass with a glowing gradient border. */
export function Panel({ title, icon, accent = '#7dd3fc', accent2 = '#c084fc', actions, className = '', children, style }: PanelProps) {
  return (
    <section
      className={`panel ${className}`}
      style={{ '--accent': accent, '--accent-2': accent2, ...style } as CSSProperties}
    >
      {(title || actions) && (
        <header className="panel__header">
          {title && (
            <h2 className="panel__title">
              {icon && (
                <span className="panel__icon">
                  <Icon name={icon} size={18} />
                </span>
              )}
              {title}
            </h2>
          )}
          {actions && <div className="panel__actions">{actions}</div>}
        </header>
      )}
      <div className="panel__body">{children}</div>
    </section>
  );
}
