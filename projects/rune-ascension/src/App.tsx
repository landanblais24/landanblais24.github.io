import { useEffect, useRef } from 'react';
import { NAV_BY_ID } from './config/navigation';
import { Background } from './components/layout/Background';
import { Hud } from './components/layout/Hud';
import { NavBar } from './components/layout/NavBar';
import { FloatingText } from './components/feedback/FloatingText';
import { RuneEffects } from './components/feedback/RuneEffects';
import { ProgressEffects } from './components/feedback/ProgressEffects';
import { RewardReveal } from './components/feedback/RewardReveal';
import { Toasts } from './components/feedback/Toasts';
import { WelcomeBackModal } from './components/feedback/WelcomeBackModal';
import { useGame, useStore } from './hooks/useGame';
import { useGameLoop } from './hooks/useGameLoop';
import { usePage } from './hooks/usePage';
import { HomePage } from './pages/HomePage';
import { LockedPage } from './pages/LockedPage';
import { RunesPage } from './pages/RunesPage';
import { RebirthPage } from './pages/RebirthPage';
import { PrestigePage } from './pages/PrestigePage';
import { AchievementsPage } from './pages/AchievementsPage';
import { AchievementPopup } from './components/feedback/AchievementPopup';
import { UpgradesPage } from './pages/UpgradesPage';
import { ArtifactsPage } from './pages/ArtifactsPage';
import { PetsPage } from './pages/PetsPage';
import { ShopPage } from './pages/ShopPage';
import { ExpeditionsPage } from './pages/ExpeditionsPage';
import { PassivesPage } from './pages/PassivesPage';
import { SettingsPage } from './pages/SettingsPage';
import { StatsPage } from './pages/StatsPage';
import { configureAudio, unlockAudio } from './utils/audio';

export function App() {
  const store = useStore();
  const settings = useGame().settings;
  const [page, navigate] = usePage();
  useGameLoop(store);

  // Keep the sound engine and motion preference in sync with the save's settings.
  const { muted, masterVolume, sfxVolume, musicVolume, uiSounds, reducedMotion } = settings;
  useEffect(() => configureAudio({ muted, masterVolume, sfxVolume, musicVolume, uiSounds }), [muted, masterVolume, sfxVolume, musicVolume, uiSounds]);
  useEffect(() => {
    document.documentElement.dataset.reducedMotion = String(reducedMotion);
  }, [reducedMotion]);

  // Browsers only start audio after a user gesture.
  useEffect(() => {
    window.addEventListener('pointerdown', unlockAudio);
    window.addEventListener('keydown', unlockAudio);
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  // A greeting for brand-new players (the ref stops StrictMode's double effect run from repeating it).
  const greeted = useRef(false);
  useEffect(() => {
    if (store.isNewGame && !greeted.current) {
      greeted.current = true;
      store.toast('Welcome to Rune Ascension! Your Cash and Gems grow automatically.', 'info');
    }
  }, [store]);

  const item = NAV_BY_ID[page];
  let content;
  if (!item.available) content = <LockedPage item={item} />;
  else if (page === 'runes') content = <RunesPage />;
  else if (page === 'upgrades') content = <UpgradesPage />;
  else if (page === 'rebirth') content = <RebirthPage />;
  else if (page === 'prestige') content = <PrestigePage />;
  else if (page === 'achievements') content = <AchievementsPage />;
  else if (page === 'pets') content = <PetsPage />;
  else if (page === 'artifacts') content = <ArtifactsPage />;
  else if (page === 'shop') content = <ShopPage />;
  else if (page === 'passives') content = <PassivesPage />;
  else if (page === 'expeditions') content = <ExpeditionsPage />;
  else if (page === 'stats') content = <StatsPage />;
  else if (page === 'settings') content = <SettingsPage />;
  else content = <HomePage onNavigate={navigate} />;

  return (
    <div className="app">
      <Background />
      <NavBar page={page} onNavigate={navigate} />
      <div className="app__main">
        <Hud />
        <main className="app__content" key={page}>
          {content}
        </main>
      </div>
      <FloatingText />
      <RuneEffects />
      <ProgressEffects />
      <AchievementPopup onOpen={() => navigate('achievements')} />
      <RewardReveal />
      <Toasts />
      <WelcomeBackModal />
    </div>
  );
}
