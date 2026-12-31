import { useEffect, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { playSfx } from '../../utils/audio';
import { Icon } from './Icon';

interface ModalProps {
  open: boolean;
  title: ReactNode;
  onClose: () => void;
  accent?: string;
  accent2?: string;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}

export function Modal({ open, title, onClose, accent = '#7dd3fc', accent2 = '#c084fc', children, footer, width = 480 }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const close = () => {
    playSfx('close');
    onClose();
  };

  // Rendered at the document root so it always covers the sidebar and HUD.
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div
        className="modal panel"
        role="dialog"
        aria-modal="true"
        style={{ '--accent': accent, '--accent-2': accent2, maxWidth: width } as CSSProperties}
      >
        <header className="modal__header">
          <h2 className="modal__title">{title}</h2>
          <button type="button" className="icon-btn" onClick={close} aria-label="Close">
            <Icon name="close" size={18} />
          </button>
        </header>
        <div className="modal__body">{children}</div>
        {footer && <footer className="modal__footer">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}
