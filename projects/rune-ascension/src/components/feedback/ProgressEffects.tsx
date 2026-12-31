import { useEffect, useState } from 'react';
import { PERK_BY_ID } from '../../config/prestige';
import { UPGRADE_BY_ID } from '../../config/upgrades';
import { useFormat, useGameEvent, useStore } from '../../hooks/useGame';
import { getRebirthCashMultiplier } from '../../systems/rebirth';
import { computeMultipliers } from '../../systems/multipliers';
import { playPrestige, playRebirth, playUltra, playUpgrade } from '../../utils/audio';

type Layer = 'rebirth' | 'prestige' | 'ultra';

interface Celebration {
  layer: Layer;
  kicker: string;
  title: string;
  sub: string;
  key: number;
}

const DURATION: Record<Layer, number> = { rebirth: 3200, prestige: 4000, ultra: 5000 };

/**
 * Sounds for upgrades and Perks, and the full-screen celebrations for
 * Rebirths, Prestiges and Ultra Prestiges, wherever the player is.
 * Auto Rebirths only get a toast so they never interrupt play.
 */
export function ProgressEffects() {
  const store = useStore();
  const f = useFormat();
  const [celebration, setCelebration] = useState<Celebration | null>(null);

  useGameEvent((event) => {
    const key = Date.now();
    if (event.type === 'upgrade') {
      const node = UPGRADE_BY_ID[event.id];
      playUpgrade(event.level, node ? event.level >= node.maxLevel : false);
    } else if (event.type === 'perk') {
      const perk = PERK_BY_ID[event.id];
      playUpgrade(event.level, perk ? event.level >= perk.maxLevel : false);
    } else if (event.type === 'rebirth') {
      const mult = f.mult(getRebirthCashMultiplier(store.state, event.rebirths));
      if (event.auto) {
        store.toast(`Auto Rebirth: +${f.num(event.gained)} Rebirths (now ${f.num(event.rebirths)}) · Cash ${mult} · +${f.num(event.gems)} Gems`, 'success');
        return;
      }
      playRebirth();
      setCelebration({ layer: 'rebirth', kicker: `+${f.num(event.gained)} Rebirth${event.gained === 1 ? '' : 's'}`, title: `${f.num(event.rebirths)} Rebirths`, sub: `Cash ${mult} · +${f.num(event.gems)} Gems`, key });
    } else if (event.type === 'prestige') {
      playPrestige();
      setCelebration({
        layer: 'prestige',
        kicker: `+${f.num(event.gained)} Prestige${event.gained === 1 ? '' : 's'}`,
        title: `${f.num(event.prestiges)} Prestiges`,
        sub: `+${f.count(event.points)} Prestige Point${event.points === 1 ? '' : 's'} · Prestige Cash ${f.mult(computeMultipliers(store.state).cash.bySource.prestiges)}`,
        key,
      });
    } else if (event.type === 'ultra') {
      playUltra();
      setCelebration({ layer: 'ultra', kicker: `+${f.num(event.gained)} Ultra Prestige${event.gained === 1 ? '' : 's'}`, title: `Ascension ${f.num(event.ultras)}`, sub: `Runes can level higher · +${f.num(event.gems)} Gems`, key });
    }
  });

  useEffect(() => {
    if (!celebration) return;
    const timer = window.setTimeout(() => setCelebration(null), DURATION[celebration.layer]);
    return () => window.clearTimeout(timer);
  }, [celebration]);

  if (!celebration) return null;
  return (
    <div key={celebration.key} className={`rebirth-flash rebirth-flash--${celebration.layer}`} onClick={() => setCelebration(null)} role="status">
      <div className="rebirth-flash__wave" />
      <div className="rebirth-flash__wave rebirth-flash__wave--2" />
      {celebration.layer !== 'rebirth' && <div className="rebirth-flash__wave rebirth-flash__wave--3" />}
      <div className="rebirth-flash__banner">
        <span className="rebirth-flash__kicker">{celebration.kicker}</span>
        <strong className="rebirth-flash__title">{celebration.title}</strong>
        <span className="rebirth-flash__sub">{celebration.sub}</span>
      </div>
    </div>
  );
}
