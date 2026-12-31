import { useState } from 'react';
import type { ToastTone } from '../../context/gameStore';
import { useGameEvent } from '../../hooks/useGame';
import { playSfx } from '../../utils/audio';
import { Icon } from '../ui/Icon';

interface Toast {
  id: number;
  tone: ToastTone;
  message: string;
}

let nextId = 1;

export function Toasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  useGameEvent((event) => {
    if (event.type !== 'toast') return;
    const toast = { id: nextId++, tone: event.tone, message: event.message };
    playSfx(event.tone === 'error' ? 'error' : event.tone === 'success' ? 'success' : 'click');
    setToasts((list) => [...list.slice(-3), toast]);
    window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== toast.id)), 3800);
  });

  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast--${t.tone}`}>
          <Icon name={t.tone === 'error' ? 'close' : t.tone === 'success' ? 'check' : 'sparkle'} size={16} />
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}
