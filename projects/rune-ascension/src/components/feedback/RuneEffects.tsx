import { useState, type CSSProperties } from 'react';
import { RUNE_BY_ID } from '../../config/runes';
import { RARITY_INFO } from '../../data/rarities';
import { useGame, useGameEvent } from '../../hooks/useGame';
import { rarityTier } from '../../systems/runes';
import { playLevelUp, playRarity, playSfx } from '../../utils/audio';

interface Flash {
  key: number;
  runeId: string;
}

let flashKey = 1;
/** Legendary and above get the full-screen celebration. */
const FLASH_TIER = 4;

/**
 * Global rune feedback that works on every page (Auto Open keeps running
 * while you browse other menus): reveal sounds and the rare-drop banner.
 */
export function RuneEffects() {
  const [flash, setFlash] = useState<Flash | null>(null);
  const popups = useGame().settings.runePopups;

  useGameEvent((event) => {
    if (event.type !== 'runes') return;
    const { drops, bestTier: tier } = event.summary;
    const leveled = drops.some((d) => d.levelsGained > 0);

    // Manual opens always get feedback; auto opens stay quiet unless something good drops.
    if (tier >= 2 || (!event.auto && tier >= 1)) playRarity(tier);
    else if (leveled && !event.auto) playLevelUp();
    else if (!event.auto) playSfx('click');

    // The banner is a reward pop-up: "Show Rune Reward Popups" off hides it (the rewards are already applied).
    if (popups && tier >= FLASH_TIER) {
      const best = drops.reduce((a, b) => (rarityTier(b.runeId) > rarityTier(a.runeId) ? b : a));
      const key = flashKey++;
      setFlash({ key, runeId: best.runeId });
      window.setTimeout(() => setFlash((current) => (current?.key === key ? null : current)), 2600);
    }
  });

  if (!flash) return null;
  const rune = RUNE_BY_ID[flash.runeId];
  const info = RARITY_INFO[rune.rarity];
  return (
    <div
      key={flash.key}
      className={`rare-flash rare-flash--tier-${info.tier}`}
      style={{ '--r': info.color, '--rg': info.glow } as CSSProperties}
      aria-live="assertive"
    >
      <div className="rare-flash__rays" />
      <div className="rare-flash__banner">
        <span className="rare-flash__rarity">{info.label}!</span>
        <span className="rare-flash__name">{rune.name}</span>
      </div>
    </div>
  );
}
