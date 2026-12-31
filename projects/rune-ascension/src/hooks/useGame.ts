import { useContext, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { GameStoreContext } from '../context/GameContext';
import type { GameEvent, GameStore, StoreSnapshot } from '../context/gameStore';
import { computeMultipliers, type MultiplierTable } from '../systems/multipliers';
import type { GameState } from '../systems/state';
import { formatCount, formatMultiplier, formatNumber } from '../utils/format';

export function useStore(): GameStore {
  const store = useContext(GameStoreContext);
  if (!store) throw new Error('useStore must be used inside <GameProvider>.');
  return store;
}

export function useSnapshot(): StoreSnapshot {
  const store = useStore();
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}

export function useGame(): GameState {
  return useSnapshot().game;
}

export function useMultipliers(): MultiplierTable {
  return computeMultipliers(useGame());
}

/** Number formatters bound to the player's chosen number format. */
export function useFormat() {
  const format = useGame().settings.numberFormat;
  return useMemo(
    () => ({
      num: (n: number | bigint) => formatNumber(n, format),
      count: (n: number | bigint) => formatCount(n, format),
      mult: (n: number) => formatMultiplier(n, format),
    }),
    [format],
  );
}

/** Subscribes to one-off game events (gem payouts, toasts ...). */
export function useGameEvent(handler: (event: GameEvent) => void) {
  const store = useStore();
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => store.onEvent((event) => ref.current(event)), [store]);
}
