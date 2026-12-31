import type { PageId } from '../config/navigation';
import { getUnseenAchievements } from './achievements';
import { getRunFullAt } from './expeditions';
import { canPrestige, canUltraPrestige, isAutoPrestiging } from './prestige';
import { isAutoRebirthing, isRebirthWorthIt } from './rebirth';
import type { GameState } from './state';

/** A number badge, or a glowing dot for "something is ready here". */
export type NavBadge = number | 'dot';

/**
 * What the navigation should point out: resets that are ready, new
 * achievements and Expeditions whose loot space is full.
 */
export function getNavBadges(state: GameState, now: number): Partial<Record<PageId, NavBadge>> {
  const badges: Partial<Record<PageId, NavBadge>> = {};
  // Auto Rebirth handles Rebirths by itself: no need to nag.
  if (isRebirthWorthIt(state) && !isAutoRebirthing(state)) badges.rebirth = 'dot';
  if (canUltraPrestige(state) || (canPrestige(state) && !isAutoPrestiging(state))) badges.prestige = 'dot';
  const unseen = getUnseenAchievements(state);
  if (unseen > 0) badges.achievements = unseen;
  const full = Object.values(state.expeditions.runs).filter((run) => now >= getRunFullAt(state, run)).length;
  if (full > 0) badges.expeditions = full;
  return badges;
}
