import type { ButtonHTMLAttributes, MouseEvent, ReactNode } from 'react';
import { playSfx, type SfxName } from '../../utils/audio';
import { Icon, type IconName } from './Icon';

type Variant = 'primary' | 'gem' | 'cash' | 'danger' | 'ghost';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg';
  icon?: IconName;
  sound?: SfxName | null;
  children?: ReactNode;
}

export function Button({ variant = 'primary', size = 'md', icon, sound = 'click', className = '', onClick, children, ...rest }: ButtonProps) {
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (sound) playSfx(sound);
    onClick?.(event);
  };
  return (
    <button type="button" className={`btn btn--${variant} btn--${size} ${className}`} onClick={handleClick} {...rest}>
      {icon && <Icon name={icon} size={size === 'lg' ? 22 : 18} />}
      {children && <span>{children}</span>}
    </button>
  );
}
