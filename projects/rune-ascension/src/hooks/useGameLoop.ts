import { useEffect } from 'react';
import { GAME_LOOP } from '../config/economy';
import type { GameStore } from '../context/gameStore';

/**
 * Drives the simulation while the page is visible and saves at the right
 * moments. While the tab is hidden the loop stops completely; when the player
 * comes back, one catch-up tick credits the time away (capped), exactly like
 * reopening the game. Nothing depends on timers running in the background.
 */
export function useGameLoop(store: GameStore) {
  useEffect(() => {
    let loop: number | undefined;

    const start = () => {
      if (loop === undefined) loop = window.setInterval(() => store.tick(Date.now()), GAME_LOOP.tickMs);
    };
    const stop = () => {
      if (loop !== undefined) window.clearInterval(loop);
      loop = undefined;
    };

    const onVisibility = () => {
      store.tick(Date.now());
      if (document.hidden) {
        store.save();
        stop();
      } else {
        start();
      }
    };
    const onLeave = () => {
      if (!document.hidden) store.tick(Date.now());
      store.save();
    };

    const autosave = window.setInterval(() => store.save(), GAME_LOOP.autosaveIntervalMs);
    if (!document.hidden) start();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onLeave);
    window.addEventListener('beforeunload', onLeave);

    return () => {
      stop();
      window.clearInterval(autosave);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onLeave);
      window.removeEventListener('beforeunload', onLeave);
    };
  }, [store]);
}
