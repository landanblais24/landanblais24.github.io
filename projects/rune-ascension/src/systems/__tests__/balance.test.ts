import { PERKS, ULTRA_UPGRADES } from '../../config/prestige';
import { checkAchievements } from '../achievements';
import { UPGRADE_NODES } from '../../config/upgrades';
import { describe, expect, it } from 'vitest';
import { CATEGORY_BY_ID, RUNE_CATEGORIES, type RuneCategoryId } from '../../config/runes';
import { seededRng } from '../../utils/rng';
import { getCashPerSecond } from '../currency';
import { getBulkAmount, getCategoryStatus, getCollectionProgress, openDueRunes } from '../runes';
import { isAutoRebirthing, isRebirthWorthIt, rebirth } from '../rebirth';
import { buyUpgrade, getNodeStatus } from '../upgrades';
import { CAPSULES } from "../../config/pets";
import { computeMultipliers } from "../multipliers";
import { cleanUpCandidates, deletePets, equipBestPets, hatchCapsule, isCapsuleUnlocked } from "../pets";
import { advanceTime } from '../simulation';
import { DIFFICULTIES } from "../../config/expeditions";
import { PASSIVE_CONFIG } from "../../config/passives";
import { TROOPS } from "../../config/troops";
import { advanceExpeditions, canSendTroop, claimAllExpeditions, isDifficultyUnlocked, sendTroop } from "../expeditions";
import { equipBestPassives, rollPassives } from "../passives";
import { getTroopCost, getTroopLevel, getTroopPower, upgradeTroop } from "../troops";
import { createInitialState } from '../state';
import {
  buyPerk,
  buyUltraUpgrade,
  canPrestige,
  canUltraPrestige,
  getPerkStatus,
  getPrestigePointGain,
  getUltraUpgradeStatus,
  hasAutoPrestige,
  hasAutoRebirth,
  isAutoPrestiging,
  prestige,
  setAutoPrestige,
  setAutoRebirth,
  ultraPrestige,
} from '../prestige';

/**
 * Progression smoke test: a bot that always opens the best category it can
 * afford. It prints when each category unlocks so balance changes can be
 * judged at a glance, and fails if the early game is broken or far too fast.
 */
describe('balance simulation', () => {
  it('early categories unlock at a reasonable pace', () => {
    const reachable: RuneCategoryId[] = ['advanced', 'cosmic', 'hacker'];
    const limit = 8 * 3600_000;
    /** One run of the bot; returns when each category unlocked. */
    const run = (seed: number) => {
      const rng = seededRng(seed);
      let s = createInitialState(0);
      const step = 250;
      const at: Partial<Record<RuneCategoryId, number>> = {};
      for (let t = 0; t <= limit; t += step) {
        s = advanceTime(s, step, 'online').state;
        const open = RUNE_CATEGORIES.filter((c) => getCategoryStatus(s, c).unlocked);
        for (const c of open) if (at[c.id] === undefined) at[c.id] = t;
        const target = [...open].reverse().find((c) => s.currencies.cash >= c.cost);
        if (target) {
          const r = openDueRunes(s, target.id, t, rng, step);
          if (r.ok) s = r.state;
        }
        if (reachable.every((id) => at[id] !== undefined)) break;
      }
      return { s, at };
    };
    // A lucky rare drop moves a single run by half an hour either way, so judge the median of several seeds.
    const runs = [42, 1, 2, 3, 4, 5, 6].map(run);
    const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
    const unlockedAt: Partial<Record<RuneCategoryId, number>> = {};
    for (const id of reachable) {
      const mid = median(runs.map((r) => r.at[id] ?? Infinity));
      if (Number.isFinite(mid)) unlockedAt[id] = mid;
    }
    // Gaps are measured within each run, then the median is taken.
    const hackerGap = median(runs.map((r) => (r.at.hacker ?? Infinity) - (r.at.cosmic ?? 0)));
    const s = runs[0].s;

    const minutes = (ms?: number) => (ms === undefined ? 'not within 8h' : `${(ms / 60_000).toFixed(1)} min`);
    console.log(
      [
        'Balance sim (greedy bot, no upgrades yet; median of 7 seeds):',
        ...reachable.map((id) => `  ${CATEGORY_BY_ID[id].name.padEnd(13)} unlocked at ${minutes(unlockedAt[id])}`),
        `  Runes opened: ${s.runes.totalOpened}, discovered ${getCollectionProgress(s).discovered}`,
        `  Cash/s at end: ${getCashPerSecond(s).toExponential(2)}`,
      ].join('\n'),
    );

    // Advanced should come within the first session, but not instantly.
    expect(unlockedAt.advanced).toBeGreaterThan(2 * 60_000);
    expect(unlockedAt.advanced).toBeLessThan(30 * 60_000);
    // Cosmic Prism is a mid-game goal.
    expect(unlockedAt.cosmic).toBeDefined();
    expect(unlockedAt.cosmic!).toBeGreaterThan(unlockedAt.advanced! + 10 * 60_000);
    // Hacker should be a longer haul than Cosmic Prism.
    expect(hackerGap).toBeGreaterThan(15 * 60_000);
  }, 60_000);
});

/** Set BOT_DEBUG=1 to print each Prestige and the Rebirths after it. */
const BOT_ENV = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
const BOT_DEBUG = Boolean(BOT_ENV.BOT_DEBUG);

interface BotLog {
  rebirthAt: number[];
  /** Rebirth count after each Rebirth (one Rebirth can give many). */
  rebirthCount: number[];
  prestigeAt: number[];
  ultraAt: number[];
  bought: number;
  hatched: number;
  crates: number;
  perks: number;
  expeditionCash: number;
}

/**
 * The progression bot: every step it buys the cheapest upgrades, runs Expeditions, rolls Passives, hatches Pets,
 * Rebirths when a Rebirth adds at least half its Rebirths (like Auto Rebirth) and opens the best Rune altar it can comfortably afford. With `prestige` it also
 * Prestiges and Ultra Prestiges as soon as allowed and buys the cheapest Prestige Perks.
 */
function runBot(opts: { seed: number; step: number; limitMs: number; prestige: boolean; until: (log: BotLog) => boolean }) {
  const rng = seededRng(opts.seed);
  let s = createInitialState(0);
  const step = opts.step;
  const log: BotLog = { rebirthAt: [], rebirthCount: [], prestigeAt: [], ultraAt: [], bought: 0, hatched: 0, crates: 0, perks: 0, expeditionCash: 0 };

  for (let t = 0; t <= opts.limitMs && !opts.until(log); t += step) {
    s = advanceTime(s, step, 'online').state;
    if (BOT_DEBUG && t % (Number(BOT_ENV.BOT_TRACE_MS) || 900_000) === 0) {
      const mm = computeMultipliers(s);
      console.log(`  t=${(t / 60000).toFixed(0)}m R=${s.progression.rebirths} P=${s.progression.prestiges} cash=${s.currencies.cash.toExponential(1)} cps=${getCashPerSecond(s).toExponential(1)} gems=${s.currencies.gems.toExponential(1)} bulk=${getBulkAmount(s)} luck=${mm.runeLuck.total.toExponential(1)} runes=${mm.cash.bySource.runes.toExponential(1)} pets=${mm.cash.bySource.pets.toExponential(1)} pas=${mm.cash.bySource.passives.toExponential(1)} upg=${mm.cash.bySource.upgrades.toExponential(1)} ms=${mm.cash.bySource.milestones.toFixed(1)} rb=${s.upgrades.rune_bulk ?? 0} rl=${s.upgrades.rune_luck ?? 0} disc=${getCollectionProgress(s).discovered} rg=${mm.rebirthGain.total.toExponential(1)}${BOT_ENV.BOT_SRC ? " bulkSrc=" + JSON.stringify(Object.fromEntries(Object.entries(mm.runeBulk.bySource).filter(([, v]) => v !== 1).map(([k, v]) => [k, +v.toPrecision(3)]))) + " lv=" + JSON.stringify(Object.fromEntries(Object.entries(s.runes.owned).filter(([, o]) => o.level > 1).map(([k, o]) => [k, o.level]))) : ""}`);
    }
    // Upgrades: cheapest affordable node first.
    for (let i = 0; i < 5; i++) {
      const options = UPGRADE_NODES.map((n) => ({ n, st: getNodeStatus(s, n) }))
        .filter((o) => o.st.affordable)
        .sort((a, b) => a.st.cost - b.st.cost);
      if (!options.length) break;
      const r = buyUpgrade(s, options[0].n.id);
      if (!r.ok) break;
      s = r.state;
      log.bought += 1;
    }
    // Expeditions (every 10 s of game time): recruit with spare Cash, send the strongest free troop to the hardest
    // Expedition it can join, claim every 30 min, roll Passives and equip the best ones.
    if (t % 10_000 === 0) {
      for (const troop of TROOPS) {
        const cost = getTroopCost(troop.id, getTroopLevel(s, troop.id));
        if (s.currencies.cash >= cost * 20) {
          const r = upgradeTroop(s, troop.id);
          if (r.ok) s = r.state;
        }
      }
      for (const d of [...DIFFICULTIES].reverse()) {
        if (!isDifficultyUnlocked(s, d.id) || s.expeditions.runs[d.id]) continue;
        const troop = [...TROOPS].sort((a, b) => getTroopPower(s, b.id) - getTroopPower(s, a.id)).find((tr) => canSendTroop(s, d.id, tr.id) === null);
        if (troop) s = (sendTroop(s, d.id, troop.id, t) as { state: typeof s }).state;
      }
      s = advanceExpeditions(s, t, rng).state;
      // Achievements are checked by the store every 0.5 s while playing; every 10 s is close enough here.
      s = checkAchievements(s, t).state;
      if (t % 1_800_000 === 0) {
        const before = s.currencies.cash;
        s = claimAllExpeditions(s, t).state;
        log.expeditionCash += s.currencies.cash - before;
      }
      // Spend Shards at the Passive Altar at the Auto Roll pace (this block runs every 10 s of game time).
      const rolls = Math.min(Math.floor(s.currencies.passiveShards / PASSIVE_CONFIG.rollCost), Math.floor(10_000 / PASSIVE_CONFIG.autoRollMs));
      let rolled = false;
      for (let i = 0; i < rolls; i++) {
        const r = rollPassives(s, 1, rng);
        if (!r.ok) break;
        s = r.state;
        rolled = true;
        log.crates += 1;
      }
      if (rolled) s = equipBestPassives(s);
      if (opts.prestige) {
        // Perks: cheapest available first.
        for (;;) {
          const perk = PERKS.map((p) => ({ p, st: getPerkStatus(s, p) }))
            .filter((o) => o.st.affordable)
            .sort((a, b) => a.st.cost - b.st.cost)[0];
          if (!perk) break;
          const r = buyPerk(s, perk.p.id);
          if (!r.ok) break;
          s = r.state;
          log.perks += 1;
        }
        // Auto Rebirth on as soon as it is owned: Rebirths then flow in without resets.
        if (hasAutoRebirth(s) && !s.progression.autoRebirth) s = setAutoRebirth(s, true);
        // Ultra Upgrades: Auto Prestige first, then the cheapest.
        for (;;) {
          const up = ULTRA_UPGRADES.map((u) => ({ u, st: getUltraUpgradeStatus(s, u) }))
            .filter((o) => o.st.affordable)
            .sort((a, b) => Number(b.u.id === 'auto_prestige') - Number(a.u.id === 'auto_prestige') || a.st.cost - b.st.cost)[0];
          if (!up) break;
          const r = buyUltraUpgrade(s, up.u.id);
          if (!r.ok) break;
          s = r.state;
        }
        if (hasAutoPrestige(s) && !s.progression.autoPrestige) s = setAutoPrestige(s, true);
      }
    }
    // Pets: hatch the best unlocked Capsule when Gems are plentiful, keep storage tidy, equip the best.
    const capsule = [...CAPSULES].reverse().find((c) => isCapsuleUnlocked(s, c.id));
    if (capsule && s.currencies.gems >= capsule.cost * 2) {
      s = deletePets(s, cleanUpCandidates(s, 'epic').map((p) => p.uid));
      const h = hatchCapsule(s, capsule.id, 1, rng);
      if (h.ok) {
        s = equipBestPets(h.state);
        log.hatched += 1;
      }
    }
    if (opts.prestige && canUltraPrestige(s)) {
      s = ultraPrestige(s)!.state;
      log.ultraAt.push(t);
      if (BOT_DEBUG) console.log(`U${s.progression.ultraPrestiges.toFixed(2)} t=${(t / 60000).toFixed(1)}`);
      continue;
    }
    if (opts.prestige && !isAutoPrestiging(s) && canPrestige(s) && getPrestigePointGain(s) >= Math.max(1, s.progression.prestigeEarned / 2)) {
      if (BOT_DEBUG) {
        const mm = computeMultipliers(s);
        console.log(`P${s.progression.prestiges + 1} t=${(t / 60000).toFixed(1)} R=${s.progression.rebirths} gain=${getPrestigePointGain(s)} earned=${s.progression.prestigeEarned} cps=${getCashPerSecond(s).toExponential(1)} runes=${mm.cash.bySource.runes.toExponential(1)} pets=${mm.cash.bySource.pets.toExponential(1)} upg=${mm.cash.bySource.upgrades.toExponential(1)} pas=${mm.cash.bySource.passives.toExponential(1)} art=${(mm.cash.bySource.rings * mm.cash.bySource.necklaces).toExponential(1)} reb=${mm.cash.bySource.rebirths.toFixed(0)} xp=${mm.runeXp.total.toExponential(1)} bulk=${mm.runeBulk.total.toFixed(1)} luck=${mm.runeLuck.total.toExponential(1)}`);
      }
      s = prestige(s)!.state;
      log.prestigeAt.push(t);
      continue;
    }
    if (!isAutoRebirthing(s) && isRebirthWorthIt(s)) {
      s = rebirth(s)!.state;
      log.rebirthAt.push(t);
      log.rebirthCount.push(s.progression.rebirths);
      if (BOT_DEBUG && s.progression.prestiges > 0 && s.progression.prestiges < 4) console.log(`  rebirth ${s.progression.rebirths} at ${(t / 60000).toFixed(2)} cps=${getCashPerSecond(s).toExponential(1)}`);
      continue;
    }
    const open = RUNE_CATEGORIES.filter((c) => getCategoryStatus(s, c).unlocked);
    const target = [...open].reverse().find((c) => s.currencies.cash >= c.cost * 3) ?? open[0];
    // Opens like the live Auto Open: every opening that came due during this step, batched.
    if (s.currencies.cash >= target.cost) {
      const r = openDueRunes(s, target.id, t, rng, step);
      if (r.ok) s = r.state;
    }
  }
  return { s, log };
}

const minutes = (ms?: number) => (ms === undefined ? 'not reached' : `${(ms / 60_000).toFixed(1)} min`);

/**
 * Phase 3 loop: the bot Rebirths whenever a Rebirth adds at least half its Rebirths (no Prestiges).
 * Prints when each Rebirth count on the unlock ladder is reached.
 */
describe('rebirth loop simulation', () => {
  it('first Rebirths arrive at a reasonable pace', () => {
    const { s, log } = runBot({ seed: 7, step: 500, limitMs: 8 * 3600_000, prestige: false, until: () => false });
    const done = Object.entries(s.achievements.done).sort((a, b) => a[1] - b[1]);
    console.log(`  Achievements: ${done.length}, Cash bonus x${computeMultipliers(s).cash.bySource.achievements.toFixed(2)}`);
    if (BOT_DEBUG) console.log(done.map(([id, at]) => `${id}@${(at / 60000).toFixed(0)}m`).join(' '));
    const rebirthAt = log.rebirthAt;
    console.log(
      [
        'Rebirth sim (greedy bot with upgrades):',
        ...rebirthAt.map((ms, i) => `  Rebirth #${i + 1} at ${minutes(ms)}: ${log.rebirthCount[i].toExponential(2)} Rebirths`),
        `  Upgrade levels bought: ${log.bought}, Gems left ${Math.floor(s.currencies.gems)}`,
        `  Capsules hatched: ${log.hatched}, Pet Cash bonus x${computeMultipliers(s).cash.bySource.pets.toFixed(1)}`,
        `  Passive rolls: ${log.crates}, Passive Cash bonus x${computeMultipliers(s).cash.bySource.passives.toFixed(1)}, troops ${Object.keys(s.expeditions.troops).length}, Expedition Cash ${log.expeditionCash.toExponential(2)}`,
      ].join('\n'),
    );

    // When the Rebirth count first reached n (one Rebirth can give many).
    const reachAt = (n: number) => rebirthAt[log.rebirthCount.findIndex((c) => c >= n)];
    console.log([1, 10, 100, 1_000, 5_000, 10_000].map((n) => `  ${n} Rebirths at ${minutes(reachAt(n))}`).join('\n'));

    // The first Rebirth ($1M) comes early in the first session, but not in the first minutes.
    expect(rebirthAt[0]).toBeGreaterThan(3 * 60_000);
    expect(rebirthAt[0]).toBeLessThan(30 * 60_000);
    // The unlock ladder (10 / 100 / 1K / 5K / 10K / 25K Rebirths) is climbed over hours, not in one burst ...
    expect(reachAt(100)).toBeGreaterThan(20 * 60_000);
    expect(reachAt(10_000)).toBeGreaterThan(50 * 60_000);
    expect(reachAt(10_000)).toBeLessThan(5 * 3600_000);
    // ... and the count levels off without Prestiges: no runaway loop between Rebirths and Cash.
    expect(s.progression.rebirths).toBeLessThan(1e7);
  }, 60_000);
});

/**
 * Phase 6 loop: the bot also Prestiges, buys Perks and Ultra Prestiges. Prints when each layer is reached.
 */
describe('prestige loop simulation', () => {
  it('Prestiges and the first Ultra Prestige arrive at a reasonable pace', () => {
    const { s, log } = runBot({ seed: 11, step: 1000, limitMs: 30 * 3600_000, prestige: true, until: (l) => l.ultraAt.length >= 3 });
    const m = computeMultipliers(s);
    console.log(
      [
        'Prestige sim (greedy bot, Prestiges as soon as allowed):',
        ...log.prestigeAt.map((ms, i) => `  Prestige ${i + 1} at ${minutes(ms)}`),
        ...log.ultraAt.map((ms, i) => `  Ultra Prestige ${i + 1} at ${minutes(ms)}`),
        `  Rebirths done: ${log.rebirthAt.length}, now ${s.progression.rebirths}; Perk levels ${log.perks}, Points left ${s.progression.prestigePoints}`,
        `  Runes discovered ${getCollectionProgress(s).discovered}, Secret Runes ${CATEGORY_BY_ID.secret.runes.filter((r) => s.runes.owned[r.id]).length}/6`,
        `  Cash x: runes ${m.cash.bySource.runes.toExponential(1)}, prestiges ${m.cash.bySource.prestiges.toExponential(1)}, perks ${m.cash.bySource.perks.toExponential(1)}`,
      ].join('\n'),
    );

    // Prestige 1 needs 10K Rebirths: a long first goal, but well within a few sessions.
    expect(log.prestigeAt[0]).toBeGreaterThan(2 * 3600_000);
    expect(log.prestigeAt[0]).toBeLessThan(6 * 3600_000);
    // Prestiges do not come back to back within a cycle.
    expect(log.prestigeAt[1] - log.prestigeAt[0]).toBeGreaterThan(2 * 60_000);
    // The first Ultra Prestige takes a real stretch of Prestiges, but comes within the same day.
    const [u1, u2, u3] = log.ultraAt;
    expect(u1 - log.prestigeAt[0]).toBeGreaterThan(30 * 60_000);
    expect(u1 - log.prestigeAt[0]).toBeLessThan(6 * 3600_000);
    // Every Ultra Prestige takes longer than the one before: no runaway loop ...
    expect(u2 - u1).toBeGreaterThan(45 * 60_000);
    expect(u3 - u2).toBeGreaterThan(u2 - u1);
    // ... and no dead end: the third one still arrives within the simulated 30 hours.
    expect(u3).toBeDefined();
  }, 60_000);
});
