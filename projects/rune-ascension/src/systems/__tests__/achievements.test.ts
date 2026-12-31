import { describe, expect, it } from 'vitest';
import { json } from './testJson';
import { ACHIEVEMENT_BY_ID, ACHIEVEMENT_CONFIG, ACHIEVEMENTS, achievementGems } from '../../config/achievements';
import {
  checkAchievements,
  getAchievementMetrics,
  getAchievementProgress,
  getUnseenAchievements,
  markAchievementsSeen,
  recordPrestige,
  RECORD_LIMIT,
  sanitizeAchievements,
  sanitizeRecords,
} from '../achievements';
import { computeMultipliers } from '../multipliers';
import { getNavBadges } from '../navBadges';
import { normalizeState } from '../save';
import { createInitialState, type GameState, type PrestigeRecord } from '../state';

const T0 = 1_000_000;

function earned(cash: number): GameState {
  const s = createInitialState(T0);
  return { ...s, stats: { ...s.stats, totalCashEarned: cash } };
}

describe('achievement config', () => {
  it('has unique ids, positive goals and a Gem reward for every tier', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    const metrics = getAchievementMetrics(createInitialState(T0));
    for (const a of ACHIEVEMENTS) {
      expect(a.goal).toBeGreaterThan(0);
      expect(a.metric in metrics).toBe(true);
      expect(achievementGems(a)).toBeGreaterThan(0);
    }
  });
});

describe('achievements', () => {
  it('completes reached goals once, pays Gems and adds Cash', () => {
    const s = earned(1e9);
    const r = checkAchievements(s, T0 + 5);
    const ids = r.unlocked.map((a) => a.id);
    expect(ids).toEqual(expect.arrayContaining(['cash_1', 'cash_2', 'cash_3']));
    expect(ids).not.toContain('cash_4');
    const gems = r.unlocked.reduce((a, d) => a + achievementGems(d), 0);
    expect(r.gems).toBe(gems);
    expect(r.state.currencies.gems).toBe(s.currencies.gems + gems);
    expect(r.state.achievements.done.cash_3).toBe(T0 + 5);
    expect(computeMultipliers(r.state).cash.bySource.achievements).toBeCloseTo(1 + ACHIEVEMENT_CONFIG.cashPerAchievement * ids.length);
    // Checking again finds nothing new.
    const again = checkAchievements(r.state, T0 + 10);
    expect(again.unlocked).toEqual([]);
    expect(again.state).toBe(r.state);
  });

  it('shows progress on a log scale for huge goals', () => {
    const s = earned(1e9);
    const p = getAchievementProgress(s, ACHIEVEMENT_BY_ID.cash_4, getAchievementMetrics(s));
    expect(p.done).toBe(false);
    expect(p.ratio).toBeCloseTo(9 / 12);
  });

  it('counts unseen completions until the page is opened', () => {
    const r = checkAchievements(earned(1e6), T0).state;
    expect(getUnseenAchievements(r)).toBe(2);
    expect(getNavBadges(r, T0).achievements).toBe(2);
    const seen = markAchievementsSeen(r);
    expect(getUnseenAchievements(seen)).toBe(0);
    expect(getNavBadges(seen, T0).achievements).toBeUndefined();
  });

  it('validates saved achievements', () => {
    expect(sanitizeAchievements({ done: { cash_1: 5, fake: 5, cash_2: -1, cash_3: 'x' }, seen: 99 })).toEqual({ done: { cash_1: 5 }, seen: 1 });
    expect(sanitizeAchievements(null)).toEqual({ done: {}, seen: 0 });
    const n = normalizeState(JSON.parse(json({ ...createInitialState(T0), achievements: { done: { rebirth_1: 7 }, seen: 0 } })), T0);
    expect(n.achievements.done).toEqual({ rebirth_1: 7 });
  });
});

describe('nav badges', () => {
  it('points at a ready Rebirth unless Auto Rebirth handles it', () => {
    const s = createInitialState(T0);
    expect(getNavBadges(s, T0).rebirth).toBeUndefined();
    const rich = { ...s, currencies: { ...s.currencies, cash: 1e30 } };
    expect(getNavBadges(rich, T0).rebirth).toBe('dot');
    expect(getNavBadges({ ...rich, perks: { auto_rebirth: 1 }, progression: { ...rich.progression, autoRebirth: true } }, T0).rebirth).toBeUndefined();
  });
});

describe('personal leaderboards', () => {
  const entry = (number: number, points: number, durationMs: number): PrestigeRecord => ({ number, ultras: 0, points, durationMs, at: number * 1000 });

  it('keeps the biggest and fastest Prestiges', () => {
    let records = { biggestPrestiges: [] as PrestigeRecord[], fastestPrestiges: [] as PrestigeRecord[] };
    for (let i = 1; i <= 8; i++) records = recordPrestige(records, entry(i, i * 10, 100_000 - i * 1000));
    records = recordPrestige(records, entry(9, 5, 1_000));
    expect(records.biggestPrestiges).toHaveLength(RECORD_LIMIT);
    expect(records.biggestPrestiges.map((r) => r.points)).toEqual([80, 70, 60, 50, 40]);
    expect(records.fastestPrestiges[0].number).toBe(9);
    expect(records.fastestPrestiges).toHaveLength(RECORD_LIMIT);
  });

  it('validates saved records', () => {
    const good = entry(1, 10, 5000);
    expect(sanitizeRecords({ biggestPrestiges: [good, { ...good, points: -1 }, 'x'], fastestPrestiges: 'nope' })).toEqual({ biggestPrestiges: [good], fastestPrestiges: [] });
  });
});
