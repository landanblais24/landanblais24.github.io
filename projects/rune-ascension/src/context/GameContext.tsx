import { createContext, type ReactNode } from 'react';
import type { GameStore } from './gameStore';

export const GameStoreContext = createContext<GameStore | null>(null);

export function GameProvider({ store, children }: { store: GameStore; children: ReactNode }) {
  return <GameStoreContext.Provider value={store}>{children}</GameStoreContext.Provider>;
}
