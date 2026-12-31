import { useEffect, useState, type CSSProperties } from 'react';
import { ACHIEVEMENT_BY_ID, ACHIEVEMENT_CONFIG, achievementGems, TIER_COLORS } from '../../config/achievements';
import { useFormat, useGameEvent } from '../../hooks/useGame';
import { playAchievement } from '../../utils/audio';
import { Icon } from '../ui/Icon';

const SHOW_MS = 3600;

/**
 * Slides in a banner for each completed achievement, one after another.
 * Clicking it opens the Achievements page.
 */
export function AchievementPopup({ onOpen }: { onOpen: () => void }) {
  const f = useFormat();
  const [queue, setQueue] = useState<string[]>([]);

  useGameEvent((event) => {
    if (event.type !== 'achievement') return;
    playAchievement(Math.max(...event.ids.map((id) => ACHIEVEMENT_BY_ID[id]?.tier ?? 1)));
    setQueue((q) => [...q, ...event.ids]);
  });

  const current = queue[0];
  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(() => setQueue((q) => q.slice(1)), SHOW_MS);
    return () => clearTimeout(timer);
  }, [current]);

  const def = current ? ACHIEVEMENT_BY_ID[current] : null;
  if (!def) return null;
  return (
    <button
      type="button"
      key={def.id}
      className="ach-popup"
      style={{ '--tier': TIER_COLORS[def.tier - 1] } as CSSProperties}
      onClick={() => {
        setQueue([]);
        onOpen();
      }}
    >
      <span className="ach-popup__badge">
        <Icon name="trophy" size={26} />
      </span>
      <span className="ach-popup__text">
        <span className="ach-popup__kicker">Achievement unlocked{queue.length > 1 ? ` · ${queue.length - 1} more` : ''}</span>
        <strong>{def.name}</strong>
        <span className="ach-popup__reward">
          +{f.num(achievementGems(def))} Gems · +{Math.round(ACHIEVEMENT_CONFIG.cashPerAchievement * 100)}% Cash
        </span>
      </span>
    </button>
  );
}
