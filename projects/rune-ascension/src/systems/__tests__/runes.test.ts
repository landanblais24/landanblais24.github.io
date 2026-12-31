import { describe, expect, it } from 'vitest';
import { json } from './testJson';
import { CATEGORY_BY_ID, RUNE_BY_ID, RUNE_CATEGORIES, RUNE_CONFIG } from '../../config/runes';
import { seededRng } from '../../utils/rng';
import { grant } from '../currency';
import { computeMultipliers } from '../multipliers';
import { runeMaxLevel, statValueAt, xpRequired } from '../runeBonuses';
import { autoOpenRunes, getBulkAmount, getCategoryStatus, getRuneChances, openRunes, setAutoOpen } from '../runes';
import { decodeSave, encodeSave } from '../save';
import { createInitialState, type GameState } from '../state';

const T0 = 1_700_000_000_000;
const rich = (cash = 1e30): GameState => ({ ...createInitialState(T0), currencies: { cash, gems: 0, passiveShards: 0 } });

describe('rune config', () => {
  it('has 9 categories with unique rune ids', () => {
    expect(RUNE_CATEGORIES).toHaveLength(9);
    const ids = RUNE_CATEGORIES.flatMap((c) => c.runes.map((r) => r.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of RUNE_CATEGORIES) expect(c.runes.length).toBeGreaterThanOrEqual(5);
  });

  it('stat lines grow until their own cap', () => {
    const line = RUNE_BY_ID.pebble.stats[1]; // gems 1.05 + 0.02/level, cap 15
    expect(statValueAt(line, 1)).toBeCloseTo(1.05);
    expect(statValueAt(line, 15)).toBeCloseTo(1.33);
    expect(statValueAt(line, 25)).toBeCloseTo(1.33);
    expect(runeMaxLevel(RUNE_BY_ID.pebble)).toBe(25);
  });
});

describe('odds', () => {
  it('chances sum to 1 and luck makes rare runes likelier', () => {
    const s = createInitialState(T0);
    const base = getRuneChances(s, 'basic');
    expect(base.reduce((a, c) => a + c.chance, 0)).toBeCloseTo(1);
    const g = base.findIndex((c) => c.rune.id === 'glimmer');
    expect(base[g].chance).toBeCloseTo(1 / RUNE_BY_ID.glimmer.oneIn);

    const lucky = { ...s, runes: { ...s.runes, owned: { thorn: { level: 20, xp: 0, found: 1n } } } };
    const boosted = getRuneChances(lucky, 'basic');
    const luck = statValueAt(RUNE_BY_ID.thorn.stats.find((l) => l.stat === 'runeLuck')!, 20);
    expect(luck).toBeGreaterThan(1);
    expect(computeMultipliers(lucky).runeLuck.total).toBeCloseTo(luck);
    expect(boosted[g].chance).toBeCloseTo(luck / RUNE_BY_ID.glimmer.oneIn);
    expect(boosted[0].chance).toBeLessThan(base[0].chance);
  });

  it('extreme luck never removes the base rune', () => {
    const s = createInitialState(T0);
    const owned = Object.fromEntries(['thorn', 'paragon', 'quasar', 'zeroday'].map((id) => [id, { level: 999, xp: 0, found: 1n }]));
    const chances = getRuneChances({ ...s, runes: { ...s.runes, owned } }, 'secret');
    expect(chances[0].chance).toBeGreaterThanOrEqual(RUNE_CONFIG.minBaseChance - 1e-9);
    expect(chances.reduce((a, c) => a + c.chance, 0)).toBeCloseTo(1);
  });
});

describe('opening', () => {
  it('spends cash, grants a rune and starts the cooldown', () => {
    const s = createInitialState(T0);
    const r = openRunes(s, 'basic', T0, seededRng(1));
    if (!r.ok) throw new Error(r.reason);
    expect(r.state.currencies.cash).toBe(s.currencies.cash - CATEGORY_BY_ID.basic.cost);
    expect(r.summary.opened).toBe(1n);
    expect(r.summary.drops).toHaveLength(1);
    expect(r.summary.drops[0].isNew).toBe(true);
    expect(r.state.runes.totalOpened).toBe(1n);
    expect(r.state.runes.nextOpenAt).toBe(T0 + RUNE_CONFIG.baseOpenCooldownMs);
  });

  it('refuses when on cooldown, broke or locked', () => {
    const s = createInitialState(T0);
    const first = openRunes(s, 'basic', T0, seededRng(1));
    if (!first.ok) throw new Error();
    expect(openRunes(first.state, 'basic', T0 + 10, seededRng(1))).toEqual({ ok: false, reason: 'cooldown' });
    expect(openRunes({ ...s, currencies: { ...s.currencies, cash: 5 } }, 'basic', T0, seededRng(1))).toEqual({ ok: false, reason: 'funds' });
    expect(openRunes(rich(), 'advanced', T0, seededRng(1))).toEqual({ ok: false, reason: 'locked' });
  });

  it('unlocks categories from lifetime cash', () => {
    const s = grant(createInitialState(T0), 'cash', 5_000);
    expect(getCategoryStatus(s, CATEGORY_BY_ID.advanced).unlocked).toBe(true);
    expect(getCategoryStatus(s, CATEGORY_BY_ID.cosmic).progress).toBeCloseTo(5_000 / 2_500_000);
    expect(getCategoryStatus(s, CATEGORY_BY_ID.secret).unlocked).toBe(false);
    expect(getCategoryStatus({ ...s, unlocks: ['secretRunes'] }, CATEGORY_BY_ID.secret).unlocked).toBe(true);
  });

  it('duplicates give XP, level the rune and stop at max level', () => {
    let s = rich();
    let now = T0;
    const rng = () => 0; // always the base rune (Ember)
    const max = runeMaxLevel(RUNE_BY_ID.ember);
    // Start one level below max: high levels cost far more XP, so levelling from 1 would take millions of openings.
    s = { ...s, runes: { ...s.runes, owned: { ember: { level: max - 1, xp: 0, found: 1n } }, totalOpened: 1n } };
    const open = () => {
      const r = openRunes(s, 'basic', now, rng);
      if (!r.ok) throw new Error(r.reason);
      s = r.state;
      now = s.runes.nextOpenAt;
    };
    for (let i = 0; i < 200_000 && s.runes.owned.ember?.level !== max; i++) open();
    open(); // copies past the max level give nothing more
    const ember = s.runes.owned.ember;
    expect(ember.found).toBe(s.runes.totalOpened);
    expect(ember.level).toBe(max);
    expect(ember.xp).toBe(0);
    expect(computeMultipliers(s).cash.bySource.runes).toBeCloseTo(statValueAt(RUNE_BY_ID.ember.stats[0], max));
    // Ember's "+N Rune Bulk" line is maxed too: +5.
    expect(getBulkAmount(s)).toBe(6n);
  });

  it('levels by XP requirement exactly', () => {
    // Ember at level 1 already gives +1 Rune Bulk: 2 copies per opening.
    let s: GameState = { ...rich(), runes: { ...rich().runes, owned: { ember: { level: 1, xp: 0, found: 1n } } } };
    expect(getBulkAmount(s)).toBe(2n);
    const need = xpRequired('ember', 1);
    expect(need % 2).toBe(0);
    let now = T0;
    for (let i = 0; i < need / 2; i++) {
      const r = openRunes(s, 'basic', now, () => 0);
      if (!r.ok) throw new Error();
      s = r.state;
      now = s.runes.nextOpenAt;
    }
    expect(s.runes.owned.ember.level).toBe(2);
    expect(s.runes.owned.ember.xp).toBe(0);
  });

  it('bulk opens several runes and charges for each', () => {
    const s = rich(1e6);
    const owned = { ward: { level: 1, xp: 0, found: 1n } }; // Ward's flat "+N Rune Bulk" line at level 1
    const withBulk = { ...s, runes: { ...s.runes, owned } };
    const bulk = BigInt(Math.floor(1 + statValueAt(RUNE_BY_ID.ward.stats.find((l) => l.stat === 'runeBulk')!, 1)));
    expect(bulk).toBeGreaterThan(1n);
    expect(getBulkAmount(withBulk)).toBe(bulk);
    const r = openRunes(withBulk, 'basic', T0, seededRng(3));
    if (!r.ok) throw new Error();
    expect(r.summary.opened).toBe(bulk);
    expect(r.summary.cost).toBe(10 * Number(bulk));
    expect(r.summary.drops.reduce((a, x) => a + x.count, 0n)).toBe(bulk);
  });

  it('auto open needs its unlock and respects the cooldown', () => {
    const s = rich();
    expect(setAutoOpen(s, true).runes.autoOpen).toBe(false);
    const ready = setAutoOpen({ ...s, upgrades: { auto_open: 1 } }, true);
    expect(ready.runes.autoOpen).toBe(true);
    const r = autoOpenRunes(ready, T0, seededRng(2));
    expect(r?.ok).toBe(true);
    if (r?.ok) expect(autoOpenRunes(r.state, T0 + 1, seededRng(2))).toBeNull();
  });
});

describe('rune saves', () => {
  it('keeps owned runes and drops unknown ones', () => {
    const s = createInitialState(T0);
    const withRunes = { ...s, runes: { ...s.runes, owned: { ember: { level: 7, xp: 2, found: 30n } }, selectedCategory: 'advanced' } };
    const loaded = decodeSave(encodeSave(withRunes), T0);
    expect(loaded.runes.owned.ember).toEqual({ level: 7, xp: 2, found: 30n });
    expect(loaded.runes.selectedCategory).toBe('advanced');

    const tampered = JSON.parse(json(withRunes));
    tampered.runes.owned.fake = { level: 5, xp: 0, found: 1n };
    tampered.runes.owned.ember.level = 9999;
    tampered.runes.selectedCategory = 'nope';
    const cleaned = decodeSave(json(tampered), T0);
    expect(cleaned.runes.owned.fake).toBeUndefined();
    expect(cleaned.runes.owned.ember.level).toBe(runeMaxLevel(RUNE_BY_ID.ember));
    expect(cleaned.runes.selectedCategory).toBe('basic');
  });

  it('loads a Phase 1 save that has no rune data', () => {
    const old = JSON.parse(json(createInitialState(T0)));
    delete old.runes;
    delete old.unlocks;
    const loaded = decodeSave(json(old), T0);
    expect(loaded.runes.owned).toEqual({});
    expect(loaded.unlocks).toEqual([]);
  });
});
