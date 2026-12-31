import { ACHIEVEMENT_CONFIG } from '../config/achievements';
import { checkAchievements as runAchievementCheck, markAchievementsSeen as markSeen } from '../systems/achievements';
import { PRESTIGE_MILESTONES, ULTRA_MILESTONES, type Milestone } from '../config/prestige';
import { ECONOMY } from '../config/economy';
import { RUNE_BY_ID, isRuneCategoryId } from '../config/runes';
import { rebirth as doRebirth } from '../systems/rebirth';
import {
  buyPerk as purchasePerk,
  buyUltraUpgrade as purchaseUltraUpgrade,
  prestige as doPrestige,
  setAutoPrestige as toggleAutoPrestige,
  setAutoRebirth as toggleAutoRebirth,
  ultraPrestige as doUltra,
  type PerkFailure,
} from '../systems/prestige';
import { ARTIFACT_BY_ID } from '../config/artifacts';
import type { CapsuleId } from '../config/pets';
import type { StorageKind } from '../config/shop';
import { hatchCapsule, type HatchFailure, type HatchResult } from '../systems/pets';
import type { DifficultyId } from '../config/expeditions';
import {
  advanceExpeditions,
  claimAllExpeditions,
  claimExpedition as claimRun,
  sendTroop as sendRun,
  type ClaimSummary,
  type SendFailure,
} from '../systems/expeditions';
import {
  autoRollPassives,
  rollPassives as rollPassiveAltar,
  setAutoRoll as setPassiveAutoRoll,
  upgradePassive as levelPassive,
  upgradePassiveMax,
  type PassiveRollResult,
  type RollFailure,
} from '../systems/passives';
import { upgradeTroop as trainTroop, type TroopFailure } from '../systems/troops';
import { buyArtifact, buyStorage, openArtifactCache, type ShopFailure } from '../systems/shop';
import { buyUpgrade, type BuyFailure } from '../systems/upgrades';
import { autoOpenRunes, openRunes, recordCurrentBulk, type OpenFailure, type OpenResult, type OpenSummary } from '../systems/runes';
import type { BulkMilestone } from '../config/bulk';
import { formatNumber } from '../utils/format';
import { clearStorage, decodeSave, readFromStorage, writeToStorage } from '../systems/save';
import { catchUp, mergeAwayReports, type AwayReport } from '../systems/simulation';
import { createInitialState, type GameState } from '../systems/state';

export type ToastTone = 'info' | 'success' | 'error';

/** One-off happenings the UI may want to animate or play a sound for. */
export type GameEvent =
  | { type: 'gems'; amount: number }
  | { type: 'toast'; tone: ToastTone; message: string }
  | { type: 'runes'; summary: OpenSummary; auto: boolean }
  | { type: 'bulkMilestone'; milestones: BulkMilestone[] }
  | { type: 'upgrade'; id: string; level: number }
  | { type: 'rebirth'; rebirths: number; gained: number; gems: number; auto: boolean }
  | { type: 'prestige'; prestiges: number; gained: number; points: number }
  | { type: 'ultra'; ultras: number; gained: number; gems: number }
  | { type: 'perk'; id: string; level: number }
  | { type: 'hatch'; capsuleId: CapsuleId; results: HatchResult[] }
  | { type: 'artifact'; artifactId: string; source: 'shop' | 'cache' | 'milestone'; artifactIds?: string[] }
  | { type: 'passiveRoll'; results: PassiveRollResult[]; auto: boolean }
  | { type: 'loot'; summary: ClaimSummary; retrieved: boolean }
  | { type: 'troop'; troopId: string; level: number }
  | { type: 'achievement'; ids: string[]; gems: number };

export interface StoreSnapshot {
  game: GameState;
  /** Pending "welcome back" report, shown until the player closes it. */
  away: AwayReport | null;
}

/**
 * Holds the live GameState and is the only place that replaces it.
 * React subscribes through useSyncExternalStore; gameplay changes go through
 * update() with a pure system function, so no logic lives in components.
 */
export class GameStore {
  private snapshot: StoreSnapshot;
  private listeners = new Set<() => void>();
  private eventListeners = new Set<(event: GameEvent) => void>();
  private lastAchievementCheck = 0;
  readonly isNewGame: boolean;

  constructor(initial: GameState, isNewGame = false) {
    this.snapshot = { game: initial, away: null };
    this.isNewGame = isNewGame;
  }

  /** Loads from localStorage (or starts fresh) and applies offline progress. */
  static load(now: number = Date.now()): GameStore {
    const saved = readFromStorage(now);
    const store = new GameStore(saved ?? createInitialState(now), !saved);
    store.tick(now);
    return store;
  }

  get state(): GameState {
    return this.snapshot.game;
  }

  getSnapshot = (): StoreSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  onEvent(listener: (event: GameEvent) => void): () => void {
    this.eventListeners.add(listener);
    return () => this.eventListeners.delete(listener);
  }

  emit(event: GameEvent) {
    for (const listener of this.eventListeners) listener(event);
  }

  toast(message: string, tone: ToastTone = 'info') {
    this.emit({ type: 'toast', tone, message });
  }

  private commit(game: GameState, away: AwayReport | null = this.snapshot.away) {
    if (game === this.snapshot.game && away === this.snapshot.away) return;
    this.snapshot = { game, away };
    for (const listener of this.listeners) listener();
  }

  /** Advances the game to `now`, crediting capped offline time for long gaps. */
  tick(now: number = Date.now()) {
    const result = catchUp(this.state, now);
    // Expeditions run on their own timestamps, online or offline alike.
    const expeditions = advanceExpeditions(result.state, now, Math.random);
    let state = expeditions.state;
    let away = this.snapshot.away;
    let opened: OpenResult | null = null;
    let rolled: { state: GameState; results: PassiveRollResult[] } | null = null;
    let reachedBulk: BulkMilestone[] = [];
    if (result.away) {
      if (away || result.away.awayMs >= ECONOMY.offline.reportThresholdMs) {
        away = mergeAwayReports(away, { ...result.away, expeditionRolls: expeditions.rolls });
      }
    } else {
      // Auto Open only runs while the player is here, never during offline catch-up.
      opened = autoOpenRunes(state, now, Math.random);
      if (opened?.ok) state = opened.state;
      // Bulk can also rise without opening (upgrades, equipment): record it for the Bulk Milestones.
      const bulk = recordCurrentBulk(state);
      state = bulk.state;
      reachedBulk = bulk.reached;
      rolled = autoRollPassives(state, now, Math.random);
      if (rolled) state = rolled.state;
    }
    this.commit(state, away);
    // Rolled rewards are saved at once, so a refresh cannot re-roll them.
    if (expeditions.rolls > 0) this.save();
    if (!result.away && result.gains.gemPayouts > 0) this.emit({ type: 'gems', amount: result.gains.gems });
    if (opened?.ok) this.announceRunes(opened, true);
    if (reachedBulk.length) this.announceBulk(reachedBulk);
    if (rolled) this.emit({ type: 'passiveRoll', results: rolled.results, auto: true });
    if (now - this.lastAchievementCheck >= ACHIEVEMENT_CONFIG.checkEveryMs) this.checkAchievements(now);
  }

  /** Completes reached achievements, pays their Gems and announces them. */
  checkAchievements(now: number = Date.now()) {
    this.lastAchievementCheck = now;
    const result = runAchievementCheck(this.state, now);
    if (result.unlocked.length === 0) return;
    this.commit(result.state);
    this.emit({ type: 'achievement', ids: result.unlocked.map((a) => a.id), gems: result.gems });
    this.save();
  }

  /** Clears the Achievements nav badge. */
  markAchievementsSeen() {
    this.commit(markSeen(this.state));
  }

  /** Opens runes from the selected category. Returns why it failed, or null on success. */
  openSelectedRunes(now: number = Date.now()): OpenFailure | null {
    const id = this.state.runes.selectedCategory;
    if (!isRuneCategoryId(id)) return 'locked';
    const result = openRunes(this.state, id, now, Math.random);
    if (!result.ok) return result.reason;
    this.commit(result.state);
    this.announceRunes(result, false);
    return null;
  }

  /** Buys one level of an Upgrade Tree node. Returns why it failed, or null on success. */
  buyUpgrade(id: string): BuyFailure | null {
    const result = buyUpgrade(this.state, id);
    if (!result.ok) return result.reason;
    this.commit(result.state);
    this.emit({ type: 'upgrade', id, level: result.level });
    return null;
  }

  /** Buys as many levels of a node as the player can afford, in one step. Returns levels bought. */
  buyUpgradeMax(id: string): number {
    let state = this.state;
    let level = 0;
    let bought = 0;
    for (;;) {
      const result = buyUpgrade(state, id);
      if (!result.ok) break;
      state = result.state;
      level = result.level;
      bought += 1;
    }
    if (bought === 0) return 0;
    this.commit(state);
    this.emit({ type: 'upgrade', id, level });
    return bought;
  }

  /** Rebirths if Cash meets the requirement. Saves right away so a refresh can't undo it. */
  rebirth(auto = false): boolean {
    const result = doRebirth(this.state);
    if (!result) return false;
    this.commit(result.state);
    this.emit({ type: 'rebirth', rebirths: result.rebirths, gained: result.gained, gems: result.gems, auto });
    this.announceMilestones(result.artifacts);
    this.save();
    return true;
  }

  /** Prestiges when the Rebirth requirement is met. Saves right away. */
  prestige(): boolean {
    const before = this.state.progression.bestPrestiges;
    const result = doPrestige(this.state);
    if (!result) return false;
    this.commit(result.state);
    this.emit({ type: 'prestige', prestiges: result.prestiges, gained: result.gained, points: result.points });
    this.announceMilestones(result.artifacts);
    this.announceUnlocks(PRESTIGE_MILESTONES, before, result.prestiges);
    this.save();
    return true;
  }

  /** Ultra Prestiges when the Prestige requirement is met. Saves right away. */
  ultraPrestige(): boolean {
    const before = this.state.progression.ultraPrestiges;
    const result = doUltra(this.state);
    if (!result) return false;
    this.commit(result.state);
    this.emit({ type: 'ultra', ultras: result.ultras, gained: result.gained, gems: result.gems });
    this.announceMilestones(result.artifacts);
    this.announceUnlocks(ULTRA_MILESTONES, before, result.ultras);
    this.save();
    return true;
  }

  buyPerk(id: string): PerkFailure | null {
    const result = purchasePerk(this.state, id);
    if (!result.ok) return result.reason;
    this.commit(result.state);
    this.emit({ type: 'perk', id, level: result.level });
    return null;
  }

  setAutoRebirth(on: boolean) {
    this.commit(toggleAutoRebirth(this.state, on));
  }

  buyUltraUpgrade(id: string): PerkFailure | null {
    const result = purchaseUltraUpgrade(this.state, id);
    if (!result.ok) return result.reason;
    this.commit(result.state);
    this.save();
    return null;
  }

  setAutoPrestige(on: boolean) {
    this.commit(toggleAutoPrestige(this.state, on));
  }

  /** Toasts the unlock milestones (not Artifact rewards: those have their own toast) first reached by a Prestige or Ultra. */
  private announceUnlocks(milestones: Milestone[], previousBest: number, reached: number) {
    for (const m of milestones) if (!m.artifact && m.at > previousBest && m.at <= reached) this.toast(`Unlocked: ${m.text}`, 'success');
  }

  private announceMilestones(artifacts: string[]) {
    for (const id of artifacts) {
      this.emit({ type: 'artifact', artifactId: id, source: 'milestone' });
      this.toast(`Milestone reward: ${ARTIFACT_BY_ID[id].name}!`, 'success');
    }
  }

  /** Buys and hatches Capsules. Returns why it failed, or null on success. */
  hatch(capsuleId: CapsuleId, count: number): HatchFailure | null {
    const result = hatchCapsule(this.state, capsuleId, count, Math.random);
    if (!result.ok) return result.reason;
    this.commit(result.state);
    this.emit({ type: 'hatch', capsuleId, results: result.results });
    this.save();
    return null;
  }

  /** Buys `amount` copies of a shop Artifact (Infinity = Max). Returns the number bought, or why it failed. */
  buyShopArtifact(artifactId: string, amount: number): { bought: number } | ShopFailure {
    const result = buyArtifact(this.state, artifactId, amount);
    if (!result.ok) return result.reason;
    this.commit(result.state);
    this.emit({ type: 'artifact', artifactId: result.artifactId, source: 'shop' });
    this.save();
    return { bought: result.bought };
  }

  openArtifactCache(count = 1): ShopFailure | null {
    const result = openArtifactCache(this.state, Math.random, count);
    if (!result.ok) return result.reason;
    this.commit(result.state);
    this.emit({ type: 'artifact', artifactId: result.artifactId, source: 'cache', artifactIds: result.artifactIds });
    this.save();
    return null;
  }

  buyStorage(kind: StorageKind): ShopFailure | null {
    const result = buyStorage(this.state, kind);
    if (!result.ok) return result.reason;
    this.commit(result.state);
    return null;
  }

  /** Rolls Passives at the Passive Altar. Saved at once so a refresh cannot re-roll them. */
  rollPassives(count: number): RollFailure | null {
    const result = rollPassiveAltar(this.state, count, Math.random);
    if (!result.ok) return result.reason;
    this.commit(result.state);
    this.emit({ type: 'passiveRoll', results: result.results, auto: false });
    this.save();
    return null;
  }

  setAutoRollPassives(on: boolean) {
    this.commit(setPassiveAutoRoll(this.state, on));
  }

  /** Levels a Passive with Shards: one level, or as many as affordable. Returns the levels bought. */
  upgradePassive(id: string, max = false): number {
    if (max) {
      const r = upgradePassiveMax(this.state, id);
      if (r.levels > 0) this.commit(r.state);
      return r.levels;
    }
    const r = levelPassive(this.state, id);
    if (!r.ok) return 0;
    this.commit(r.state);
    return 1;
  }

  /** Recruits a troop, or trains it one level. */
  upgradeTroop(troopId: string): TroopFailure | null {
    const result = trainTroop(this.state, troopId);
    if (!result.ok) return result.reason;
    this.commit(result.state);
    this.emit({ type: 'troop', troopId, level: result.level });
    return null;
  }

  sendTroop(difficulty: DifficultyId, troopId: string, now: number = Date.now()): SendFailure | null {
    const result = sendRun(this.state, difficulty, troopId, now);
    if (!result.ok) return result.reason;
    this.commit(result.state);
    this.save();
    return null;
  }

  /** Pays out one Expedition; `retrieve` also brings the troop home. */
  claimExpedition(difficulty: DifficultyId, retrieve: boolean, now: number = Date.now()): ClaimSummary | null {
    const advanced = advanceExpeditions(this.state, now, Math.random).state;
    const result = claimRun(advanced, difficulty, now, retrieve);
    if (!result) return null;
    this.commit(result.state);
    this.emit({ type: 'loot', summary: result.summary, retrieved: retrieve });
    this.save();
    return result.summary;
  }

  claimAllExpeditions(now: number = Date.now()): ClaimSummary {
    const advanced = advanceExpeditions(this.state, now, Math.random).state;
    const result = claimAllExpeditions(advanced, now);
    this.commit(result.state);
    if (result.summary.rolls > 0) this.emit({ type: 'loot', summary: result.summary, retrieved: false });
    this.save();
    return result.summary;
  }

  private announceRunes(result: Extract<OpenResult, { ok: true }>, auto: boolean) {
    const { summary } = result;
    this.emit({ type: 'runes', summary, auto });
    // Discovery toasts are reward pop-ups: the "Show Rune Reward Popups" setting turns them off (the rewards stay).
    if (this.state.settings.runePopups) {
      for (const drop of summary.drops) {
        if (drop.isNew) this.toast(`New rune discovered: ${RUNE_BY_ID[drop.runeId].name}!`, 'success');
      }
    }
    if (summary.milestones.length) this.announceBulk(summary.milestones);
  }

  private announceBulk(milestones: BulkMilestone[]) {
    this.emit({ type: 'bulkMilestone', milestones });
    const format = this.state.settings.numberFormat;
    for (const m of milestones) {
      this.toast(`Bulk Milestone: ${formatNumber(m.at, format)} Rune Bulk! +${formatNumber(m.gems, format)} Gems`, 'success');
    }
    this.save();
  }

  /** Applies a pure system function to the state. */
  update(fn: (state: GameState) => GameState) {
    this.commit(fn(this.state));
  }

  save(): boolean {
    const next: GameState = {
      ...this.state,
      lastSaved: Date.now(),
      stats: { ...this.state.stats, saveCount: this.state.stats.saveCount + 1 },
    };
    const ok = writeToStorage(next);
    if (ok) this.commit(next);
    return ok;
  }

  dismissAway() {
    this.commit(this.state, null);
  }

  /** Replaces the game with an imported save. Throws SaveError on bad input. */
  importSave(text: string) {
    const now = Date.now();
    const imported = decodeSave(text, now);
    // Importing never grants offline time for the period the save sat in a file.
    imported.lastTick = now;
    this.commit(imported, null);
    this.save();
  }

  /** Wipes progress but keeps the player's settings. */
  reset() {
    const settings = this.state.settings;
    clearStorage();
    const fresh = createInitialState(Date.now());
    fresh.settings = { ...settings };
    this.commit(fresh, null);
    this.save();
  }
}
