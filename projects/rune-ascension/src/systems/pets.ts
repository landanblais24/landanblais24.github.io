import { CAPSULE_BY_ID, PET_BY_ID, PETS, petsInCapsule, type CapsuleId, type PetDef } from '../config/pets';
import { getUnlockRebirths } from './prestigeEffects';
import { RARITIES, RARITY_INFO, type Rarity } from '../data/rarities';
import type { Rng } from '../utils/rng';
import { canAfford, spend } from './currency';
import { combineStats, getEquipmentPower, getPetSlots, getPetStorage, petStats, pickBest, weakestEquipped } from './equipment';
import type { Contribution } from './multipliers';
import type { GameState, ItemInstance, PetState } from './state';

// ---------- Multipliers ----------

export function petContribution(state: GameState): Contribution {
  const equipped = state.pets.owned.filter((p) => state.pets.equipped.includes(p.uid));
  return combineStats(equipped.map(petStats), getEquipmentPower(state));
}

// ---------- Capsules ----------

export function isCapsuleUnlocked(state: GameState, id: CapsuleId): boolean {
  return getUnlockRebirths(state) >= CAPSULE_BY_ID[id].rebirths;
}

/** Chance of each Pet inside a Capsule (0..1). */
export function getCapsuleOdds(id: CapsuleId): { pet: PetDef; chance: number }[] {
  const pets = petsInCapsule(id);
  const total = pets.reduce((a, p) => a + p.weight, 0);
  return pets.map((pet) => ({ pet, chance: pet.weight / total }));
}

function rollPet(id: CapsuleId, rng: Rng): PetDef {
  const odds = getCapsuleOdds(id);
  let r = rng();
  for (const { pet, chance } of odds) {
    if (r < chance) return pet;
    r -= chance;
  }
  return odds[odds.length - 1].pet;
}

export interface HatchResult {
  petId: string;
  /** uid of the stored Pet, or null if it was auto-deleted. */
  uid: number | null;
  isNew: boolean;
}

export type HatchFailure = 'locked' | 'funds' | 'storage';

export function hatchCapsule(
  state: GameState,
  id: CapsuleId,
  count: number,
  rng: Rng,
): { ok: true; state: GameState; results: HatchResult[]; cost: number } | { ok: false; reason: HatchFailure } {
  if (!isCapsuleUnlocked(state, id)) return { ok: false, reason: 'locked' };
  const amount = Math.max(1, Math.floor(count));
  const cost = CAPSULE_BY_ID[id].cost * amount;
  if (!canAfford(state, 'gems', cost)) return { ok: false, reason: 'funds' };

  const rolled = Array.from({ length: amount }, () => rollPet(id, rng));
  const kept = rolled.filter((p) => !state.pets.autoDelete.includes(p.rarity)).length;
  if (state.pets.owned.length + kept > getPetStorage(state)) return { ok: false, reason: 'storage' };

  const paid = spend(state, 'gems', cost)!;
  let nextUid = paid.nextUid;
  const hatched = { ...paid.pets.hatched };
  const owned = [...paid.pets.owned];
  const results: HatchResult[] = [];
  for (const pet of rolled) {
    const isNew = !hatched[pet.id];
    hatched[pet.id] = (hatched[pet.id] ?? 0) + 1;
    if (paid.pets.autoDelete.includes(pet.rarity)) {
      results.push({ petId: pet.id, uid: null, isNew });
      continue;
    }
    owned.push({ uid: nextUid, id: pet.id, locked: false });
    results.push({ petId: pet.id, uid: nextUid, isNew });
    nextUid += 1;
  }
  return {
    ok: true,
    cost,
    results,
    state: {
      ...paid,
      nextUid,
      pets: { ...paid.pets, owned, hatched, totalHatched: paid.pets.totalHatched + amount },
    },
  };
}

// ---------- Inventory management ----------

function withPets(state: GameState, pets: Partial<PetState>): GameState {
  return { ...state, pets: { ...state.pets, ...pets } };
}

/** Equips a Pet; when every slot is full it replaces the weakest equipped Pet. */
export function equipPet(state: GameState, uid: number): GameState {
  const { owned, equipped } = state.pets;
  if (!owned.some((p) => p.uid === uid) || equipped.includes(uid)) return state;
  const slots = getPetSlots(state);
  if (equipped.length < slots) return withPets(state, { equipped: [...equipped, uid] });
  const weakest = weakestEquipped(owned, equipped, petStats);
  if (!weakest) return state;
  return withPets(state, { equipped: equipped.map((u) => (u === weakest.uid ? uid : u)) });
}

export function unequipPet(state: GameState, uid: number): GameState {
  return withPets(state, { equipped: state.pets.equipped.filter((u) => u !== uid) });
}

export function equipBestPets(state: GameState): GameState {
  return withPets(state, { equipped: pickBest(state.pets.owned, petStats, getPetSlots(state)) });
}

export function unequipAllPets(state: GameState): GameState {
  return withPets(state, { equipped: [] });
}

export function togglePetLock(state: GameState, uid: number): GameState {
  return withPets(state, { owned: state.pets.owned.map((p) => (p.uid === uid ? { ...p, locked: !p.locked } : p)) });
}

/** Deletes unlocked Pets. Locked ones are always kept. */
export function deletePets(state: GameState, uids: number[]): GameState {
  const remove = new Set(state.pets.owned.filter((p) => uids.includes(p.uid) && !p.locked).map((p) => p.uid));
  if (remove.size === 0) return state;
  return withPets(state, {
    owned: state.pets.owned.filter((p) => !remove.has(p.uid)),
    equipped: state.pets.equipped.filter((u) => !remove.has(u)),
  });
}

/** Pets "Clean up" would delete: unlocked, unequipped, at or below the rarity. */
export function cleanUpCandidates(state: GameState, maxRarity: Rarity): ItemInstance[] {
  const maxTier = RARITY_INFO[maxRarity].tier;
  return state.pets.owned.filter((p) => {
    const def = PET_BY_ID[p.id];
    return def && !p.locked && !state.pets.equipped.includes(p.uid) && RARITY_INFO[def.rarity].tier <= maxTier;
  });
}

export function setAutoDelete(state: GameState, rarity: Rarity, on: boolean): GameState {
  const set = new Set(state.pets.autoDelete);
  if (on) set.add(rarity);
  else set.delete(rarity);
  return withPets(state, { autoDelete: RARITIES.filter((r) => set.has(r)) });
}

export function getPetIndexProgress(state: GameState): { discovered: number; total: number } {
  return { discovered: PETS.filter((p) => state.pets.hatched[p.id]).length, total: PETS.length };
}
