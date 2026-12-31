import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/fredoka';
import './styles/theme.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/pages.css';
import './styles/runes.css';
import './styles/progression.css';
import './styles/items.css';
import './styles/expeditions.css';
import './styles/prestige.css';
import './styles/achievements.css';
import { App } from './App';
import { ErrorBoundary } from './components/feedback/ErrorBoundary';
import { GameProvider } from './context/GameContext';
import { GameStore } from './context/gameStore';

const store = GameStore.load();

// Dev-only handle for debugging in the browser console (stripped from production builds).
if (import.meta.env.DEV) (window as unknown as { __runeStore: GameStore }).__runeStore = store;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <GameProvider store={store}>
        <App />
      </GameProvider>
    </ErrorBoundary>
  </StrictMode>,
);
