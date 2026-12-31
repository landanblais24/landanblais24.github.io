import { BULK_RESULTS_MODES, NUMBER_FORMATS, type GameState, type Settings } from './state';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function updateSettings(state: GameState, patch: Partial<Settings>): GameState {
  const next: Settings = { ...state.settings, ...patch };
  next.masterVolume = clamp01(next.masterVolume);
  next.sfxVolume = clamp01(next.sfxVolume);
  next.musicVolume = clamp01(next.musicVolume);
  if (!NUMBER_FORMATS.includes(next.numberFormat)) next.numberFormat = state.settings.numberFormat;
  if (!BULK_RESULTS_MODES.includes(next.bulkResults)) next.bulkResults = state.settings.bulkResults;
  next.runePopups = next.runePopups !== false;
  return { ...state, settings: next };
}
