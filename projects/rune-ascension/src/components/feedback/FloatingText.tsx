import { useState } from 'react';
import { useFormat, useGame, useGameEvent } from '../../hooks/useGame';
import { playSfx } from '../../utils/audio';
import { Icon } from '../ui/Icon';

interface Floater {
  id: number;
  x: number;
  y: number;
  text: string;
}

let nextId = 1;

/** "+5 Gems" style pop-ups that rise from the HUD when rewards arrive. */
export function FloatingText() {
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const enabled = useGame().settings.floatingText;
  const f = useFormat();

  useGameEvent((event) => {
    if (event.type !== 'gems') return;
    playSfx('gem');
    if (!enabled) return;
    const anchor = document.getElementById('hud-gems')?.getBoundingClientRect();
    const x = anchor ? anchor.left + anchor.width / 2 : window.innerWidth / 2;
    const y = anchor ? anchor.bottom : 80;
    const floater = { id: nextId++, x, y, text: `+${f.num(event.amount)}` };
    setFloaters((list) => [...list, floater]);
    window.setTimeout(() => setFloaters((list) => list.filter((fl) => fl.id !== floater.id)), 1600);
  });

  return (
    <div className="floaters" aria-hidden="true">
      {floaters.map((fl) => (
        <div key={fl.id} className="floater" style={{ left: fl.x, top: fl.y }}>
          <Icon name="gem" size={20} />
          {fl.text}
        </div>
      ))}
    </div>
  );
}
