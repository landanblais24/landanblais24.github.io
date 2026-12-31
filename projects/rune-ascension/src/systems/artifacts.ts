import { ARTIFACT_BY_ID, ARTIFACTS, type ArtifactKind } from '../config/artifacts';
import { RARITY_INFO, type Rarity } from '../data/rarities';
import { artifactStats, combineStats, getArtifactSlots, getArtifactStorage, getEquipmentPower, pickBest, weakestEquipped } from './equipment';
import type { Contribution } from './multipliers';
import type { ArtifactState, GameState, ItemInstance } from './state';

export function artifactKind(item: ItemInstance): ArtifactKind | null {
  return ARTIFACT_BY_ID[item.id]?.kind ?? null;
}

function equippedItems(state: GameState, kind: ArtifactKind): ItemInstance[] {
  const uids = state.artifacts.equipped[kind];
  return state.artifacts.owned.filter((a) => uids.includes(a.uid));
}

export function ringContribution(state: GameState): Contribution {
  return combineStats(equippedItems(state, 'ring').map(artifactStats), getEquipmentPower(state));
}

export function necklaceContribution(state: GameState): Contribution {
  return combineStats(equippedItems(state, 'necklace').map(artifactStats), getEquipmentPower(state));
}

function withArtifacts(state: GameState, next: Partial<ArtifactState>): GameState {
  return { ...state, artifacts: { ...state.artifacts, ...next } };
}

function setEquipped(state: GameState, kind: ArtifactKind, uids: number[]): GameState {
  return withArtifacts(state, { equipped: { ...state.artifacts.equipped, [kind]: uids } });
}

export function hasArtifactSpace(state: GameState, count = 1): boolean {
  return state.artifacts.owned.length + count <= getArtifactStorage(state);
}

/** Adds an Artifact instance. Callers check storage first where it applies. */
export function grantArtifact(state: GameState, id: string): { state: GameState; uid: number } {
  if (!ARTIFACT_BY_ID[id]) return { state, uid: 0 };
  const uid = state.nextUid;
  return {
    uid,
    state: {
      ...state,
      nextUid: uid + 1,
      artifacts: {
        ...state.artifacts,
        owned: [...state.artifacts.owned, { uid, id, locked: false }],
        found: { ...state.artifacts.found, [id]: (state.artifacts.found[id] ?? 0) + 1 },
      },
    },
  };
}

/** Equips an Artifact in its own slot type; if those slots are full the weakest one is swapped out. */
export function equipArtifact(state: GameState, uid: number): GameState {
  const item = state.artifacts.owned.find((a) => a.uid === uid);
  const kind = item && artifactKind(item);
  if (!item || !kind) return state;
  const current = state.artifacts.equipped[kind];
  if (current.includes(uid)) return state;
  if (current.length < getArtifactSlots(state, kind)) return setEquipped(state, kind, [...current, uid]);
  const weakest = weakestEquipped(state.artifacts.owned, current, artifactStats);
  if (!weakest) return state;
  return setEquipped(state, kind, current.map((u) => (u === weakest.uid ? uid : u)));
}

/** The Artifact that equipping `uid` would replace, or null if a slot is free. */
export function artifactToReplace(state: GameState, uid: number): ItemInstance | null {
  const item = state.artifacts.owned.find((a) => a.uid === uid);
  const kind = item && artifactKind(item);
  if (!item || !kind) return null;
  const current = state.artifacts.equipped[kind];
  if (current.includes(uid) || current.length < getArtifactSlots(state, kind)) return null;
  return weakestEquipped(state.artifacts.owned, current, artifactStats);
}

export function unequipArtifact(state: GameState, uid: number): GameState {
  const { ring, necklace } = state.artifacts.equipped;
  return withArtifacts(state, { equipped: { ring: ring.filter((u) => u !== uid), necklace: necklace.filter((u) => u !== uid) } });
}

export function equipBestArtifacts(state: GameState, kind: ArtifactKind): GameState {
  const pool = state.artifacts.owned.filter((a) => artifactKind(a) === kind);
  return setEquipped(state, kind, pickBest(pool, artifactStats, getArtifactSlots(state, kind)));
}

export function unequipAllArtifacts(state: GameState, kind: ArtifactKind): GameState {
  return setEquipped(state, kind, []);
}

export function toggleArtifactLock(state: GameState, uid: number): GameState {
  return withArtifacts(state, { owned: state.artifacts.owned.map((a) => (a.uid === uid ? { ...a, locked: !a.locked } : a)) });
}

export function deleteArtifacts(state: GameState, uids: number[]): GameState {
  const remove = new Set(state.artifacts.owned.filter((a) => uids.includes(a.uid) && !a.locked).map((a) => a.uid));
  if (remove.size === 0) return state;
  const { ring, necklace } = state.artifacts.equipped;
  return withArtifacts(state, {
    owned: state.artifacts.owned.filter((a) => !remove.has(a.uid)),
    equipped: { ring: ring.filter((u) => !remove.has(u)), necklace: necklace.filter((u) => !remove.has(u)) },
  });
}

export function artifactCleanUpCandidates(state: GameState, kind: ArtifactKind, maxRarity: Rarity): ItemInstance[] {
  const maxTier = RARITY_INFO[maxRarity].tier;
  const equipped = state.artifacts.equipped[kind];
  return state.artifacts.owned.filter((a) => {
    const def = ARTIFACT_BY_ID[a.id];
    return def && def.kind === kind && !a.locked && !equipped.includes(a.uid) && RARITY_INFO[def.rarity].tier <= maxTier;
  });
}

export function getArtifactIndexProgress(state: GameState, kind?: ArtifactKind): { discovered: number; total: number } {
  const pool = ARTIFACTS.filter((a) => !kind || a.kind === kind);
  return { discovered: pool.filter((a) => state.artifacts.found[a.id]).length, total: pool.length };
}
