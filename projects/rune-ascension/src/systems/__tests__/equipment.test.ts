import { describe, expect, it } from 'vitest';
import { json } from './testJson';
import { ARTIFACT_BY_ID, ARTIFACTS } from '../../config/artifacts';
import { CAPSULES, PET_BY_ID, PETS, petsInCapsule } from '../../config/pets';
import { SHOP_CONFIG } from '../../config/shop';
import { seededRng } from '../../utils/rng';
import {
  artifactToReplace,
  deleteArtifacts,
  equipArtifact,
  equipBestArtifacts,
  grantArtifact,
} from '../artifacts';
import { getArtifactSlots, getPetSlots, getPetStorage , getArtifactStorage } from '../equipment';
import { computeMultipliers } from '../multipliers';
import {
  cleanUpCandidates,
  deletePets,
  equipBestPets,
  equipPet,
  getCapsuleOdds,
  hatchCapsule,
  setAutoDelete,
  togglePetLock,
  unequipAllPets,
} from '../pets';
import { rebirth } from '../rebirth';
import { normalizeState } from '../save';
import { buyArtifact, buyStorage, getMaxBuyable, getShopPrice, openArtifactCache, SHOP_POOL } from '../shop';
import { createInitialState, type GameState, type ItemInstance } from '../state';

const T0 = 1_700_000_000_000;

function withGems(gems: number, patch: Partial<GameState> = {}): GameState {
  const s = createInitialState(T0);
  return { ...s, currencies: { ...s.currencies, gems }, ...patch };
}

function withPets(ids: string[], patch: Partial<GameState> = {}): GameState {
  const s = withGems(0, patch);
  const owned: ItemInstance[] = ids.map((id, i) => ({ uid: i + 1, id, locked: false }));
  return { ...s, nextUid: ids.length + 1, pets: { ...s.pets, owned } };
}

describe('pet and artifact config', () => {
  it('every capsule has pets and odds that add up to 1', () => {
    for (const c of CAPSULES) {
      expect(petsInCapsule(c.id).length).toBeGreaterThan(0);
      const sum = getCapsuleOdds(c.id).reduce((a, o) => a + o.chance, 0);
      expect(sum).toBeCloseTo(1);
    }
    expect(new Set(PETS.map((p) => p.id)).size).toBe(PETS.length);
    expect(new Set(ARTIFACTS.map((a) => a.id)).size).toBe(ARTIFACTS.length);
  });

  it('all bonuses are real multipliers', () => {
    for (const def of [...PETS, ...ARTIFACTS]) {
      for (const v of Object.values(def.stats)) expect(v).toBeGreaterThan(1);
    }
  });

  it('expedition exclusives never appear in the shop', () => {
    expect(SHOP_POOL.every((a) => a.source === 'shop')).toBe(true);
    expect(ARTIFACTS.some((a) => a.source === 'expedition')).toBe(true);
  });
});

describe('capsules', () => {
  it('spend Gems and add pets with fresh uids', () => {
    const r = hatchCapsule(withGems(1000), 'sprout', 3, seededRng(1));
    if (!r.ok) throw new Error(r.reason);
    expect(r.cost).toBe(180);
    expect(r.state.currencies.gems).toBe(820);
    expect(r.state.pets.owned.map((p) => p.uid)).toEqual([1, 2, 3]);
    expect(r.state.nextUid).toBe(4);
    expect(r.state.pets.totalHatched).toBe(3);
    expect(r.results.filter((x) => x.isNew).length).toBe(Object.keys(r.state.pets.hatched).length);
  });

  it('are refused when locked, unaffordable or storage is full', () => {
    expect(hatchCapsule(withGems(1e9), 'tide', 1, seededRng(1))).toEqual({ ok: false, reason: 'locked' });
    expect(hatchCapsule(withGems(10), 'sprout', 1, seededRng(1))).toEqual({ ok: false, reason: 'funds' });
    const full = withPets(Array(getPetStorage(withGems(0))).fill('moss_mouse'), { currencies: { cash: 0, gems: 1e6, passiveShards: 0 } });
    expect(hatchCapsule(full, 'sprout', 1, seededRng(1))).toEqual({ ok: false, reason: 'storage' });
  });

  it('roll pets with roughly the configured odds', () => {
    let s = withGems(1e9, { pets: { ...createInitialState(T0).pets } });
    s = { ...s, shop: { ...s.shop, storage: { pets: 10_000, artifacts: 0 } } };
    const r = hatchCapsule(s, 'sprout', 4000, seededRng(9));
    if (!r.ok) throw new Error(r.reason);
    const mice = r.state.pets.hatched.moss_mouse / 4000;
    expect(mice).toBeGreaterThan(0.4);
    expect(mice).toBeLessThan(0.5);
  });

  it('auto-delete skips storage but still counts in the index', () => {
    let s = setAutoDelete(withGems(1e6), 'common', true);
    s = setAutoDelete(s, 'uncommon', true);
    const r = hatchCapsule(s, 'sprout', 50, seededRng(3));
    if (!r.ok) throw new Error(r.reason);
    for (const p of r.state.pets.owned) expect(['common', 'uncommon']).not.toContain(PET_BY_ID[p.id].rarity);
    expect(r.state.pets.totalHatched).toBe(50);
    expect(r.results.some((x) => x.uid === null)).toBe(true);
  });
});

describe('pet inventory', () => {
  it('starts with 2 slots and gains more from the tree', () => {
    expect(getPetSlots(withGems(0))).toBe(2);
    expect(getPetSlots(withGems(0, { upgrades: { pet_slot: 2 } }))).toBe(4);
  });

  it('equip best picks the strongest and equipping when full swaps out the weakest', () => {
    let s = withPets(['moss_mouse', 'ember_kit', 'pebble_pup', 'storm_ray']);
    s = equipBestPets(s);
    expect(new Set(s.pets.equipped)).toEqual(new Set([2, 4]));
    s = equipPet(s, 1);
    expect(s.pets.equipped).toHaveLength(2);
    expect(s.pets.equipped).toContain(1);
    expect(s.pets.equipped).toContain(4);
    expect(unequipAllPets(s).pets.equipped).toEqual([]);
  });

  it('equipped pets multiply stats, boosted by Attunement', () => {
    const s = equipBestPets(withPets(['storm_ray']));
    expect(computeMultipliers(s).cash.bySource.pets).toBeCloseTo(2.5);
    const tuned = { ...s, upgrades: { equip_power: 5 } };
    expect(computeMultipliers(tuned).cash.bySource.pets).toBeCloseTo(1 + 1.5 * 1.25);
  });

  it('locked pets survive delete and clean up', () => {
    let s = withPets(['moss_mouse', 'moss_mouse', 'storm_ray']);
    s = togglePetLock(s, 1);
    s = equipPet(s, 3);
    expect(cleanUpCandidates(s, 'rare').map((p) => p.uid)).toEqual([2]);
    s = deletePets(s, [1, 2, 3]);
    expect(s.pets.owned.map((p) => p.uid)).toEqual([1]);
    expect(s.pets.equipped).toEqual([]);
  });
});

describe('artifacts', () => {
  it('start with 3 ring and 3 necklace slots, equip into their own type', () => {
    let s = withGems(0);
    expect(getArtifactSlots(s, 'ring')).toBe(3);
    expect(getArtifactSlots(s, 'necklace')).toBe(3);
    for (const id of ['copper_loop', 'ruby_coil', 'jade_ring', 'starforged_ring', 'amber_charm']) s = grantArtifact(s, id).state;
    s = equipBestArtifacts(s, 'ring');
    expect(s.artifacts.equipped.ring).toHaveLength(3);
    expect(s.artifacts.equipped.necklace).toHaveLength(0);
    expect(s.artifacts.equipped.ring).not.toContain(1); // Copper Loop (Common) scores lowest
    expect(artifactToReplace(s, 1)?.uid).toBe(3); // it would replace Jade Ring, the weakest equipped
    s = equipArtifact(s, 5);
    expect(s.artifacts.equipped.necklace).toEqual([5]);
    // Necklaces boost Cash and Rune Bulk; Rings boost Gems and Rune Speed.
    const m = computeMultipliers(s);
    const stats = (id: string) => ARTIFACT_BY_ID[id].stats;
    expect(m.cash.bySource.necklaces).toBeCloseTo(stats('amber_charm').cash!);
    expect(m.runeBulk.bySource.necklaces).toBeCloseTo(stats('amber_charm').runeBulk!);
    expect(m.cash.bySource.rings).toBe(1);
    expect(m.gems.bySource.rings).toBeCloseTo(stats('ruby_coil').gems! * stats('jade_ring').gems! * stats('starforged_ring').gems!);
    expect(m.runeSpeed.bySource.rings).toBeGreaterThan(1);
    for (const a of ARTIFACTS) expect(Object.keys(a.stats).sort()).toEqual(a.kind === 'ring' ? ['gems', 'runeSpeed'] : ['cash', 'runeBulk']);
    expect(deleteArtifacts(s, [5]).artifacts.equipped.necklace).toEqual([]);
  });

  it('rebirth milestones grant their artifact', () => {
    const s = createInitialState(T0);
    const ready = { ...s, progression: { ...s.progression, rebirths: 9, bestRebirths: 9 }, currencies: { ...s.currencies, cash: 1e15 } };
    const r = rebirth(ready)!;
    expect(r.artifacts).toEqual(['phoenix_band']);
    expect(r.state.artifacts.owned.map((a) => a.id)).toEqual(['phoenix_band']);
  });
});

describe('shop', () => {
  it('every shop Artifact is always for sale, with no stock', () => {
    expect(SHOP_POOL.length).toBeGreaterThan(4);
    const def = SHOP_POOL[0];
    const price = getShopPrice(def);
    let s = withGems(price * 25);
    // The same item can be bought again and again.
    for (let i = 0; i < 3; i++) {
      const r = buyArtifact(s, def.id, 1);
      if (!r.ok) throw new Error(r.reason);
      s = r.state;
    }
    expect(s.artifacts.owned.filter((a) => a.id === def.id)).toHaveLength(3);
    expect(s.currencies.gems).toBe(price * 22);
    // Several at once, all paid exactly.
    const ten = buyArtifact(s, def.id, 10);
    if (!ten.ok) throw new Error(ten.reason);
    expect(ten.bought).toBe(10);
    expect(ten.state.currencies.gems).toBe(price * 12);
    // Max is limited only by Gems and free storage.
    expect(getMaxBuyable(ten.state, def.id)).toBe(Math.min(12, getArtifactStorage(ten.state) - 13));
    const max = buyArtifact(ten.state, def.id, Infinity);
    if (!max.ok) throw new Error(max.reason);
    expect(max.bought).toBe(getMaxBuyable(ten.state, def.id));
    expect(buyArtifact(withGems(price - 1), def.id, 1)).toEqual({ ok: false, reason: 'funds' });
    expect(buyArtifact(withGems(1e9), 'phoenix_band', 1)).toEqual({ ok: false, reason: 'unknown' });
  });

  it('Artifact Caches can be opened several at once', () => {
    const r = openArtifactCache(withGems(SHOP_CONFIG.cachePrice * 10), seededRng(9), 10);
    if (!r.ok) throw new Error(r.reason);
    expect(r.artifactIds).toHaveLength(10);
    expect(r.state.artifacts.owned).toHaveLength(10);
    expect(r.state.currencies.gems).toBe(0);
    expect(r.state.shop.cachesOpened).toBe(10);
  });

  it('artifact cache and storage upgrades', () => {
    const r = openArtifactCache(withGems(1000), seededRng(4));
    if (!r.ok) throw new Error(r.reason);
    expect(ARTIFACT_BY_ID[r.artifactId].source).toBe('shop');
    expect(r.state.currencies.gems).toBe(1000 - SHOP_CONFIG.cachePrice);
    const st = buyStorage(withGems(1000), 'pets');
    if (!st.ok) throw new Error(st.reason);
    expect(getPetStorage(st.state)).toBe(60);
  });
});

describe('phase 4 saves', () => {
  it('drops unknown items, bad equips and fixes nextUid', () => {
    const s = equipBestPets(withPets(['moss_mouse', 'ember_kit']));
    const raw = JSON.parse(json(s));
    raw.pets.owned.push({ uid: 2, id: 'moss_mouse', locked: false }); // duplicate uid
    raw.pets.owned.push({ uid: 9, id: 'not_a_pet', locked: false });
    raw.pets.equipped.push(77, 1, 1);
    raw.pets.autoDelete = ['common', 'bogus'];
    raw.artifacts.owned = [{ uid: 40, id: 'ruby_coil', locked: true }];
    raw.artifacts.equipped = { ring: [40], necklace: [40] };
    raw.nextUid = 3;
    const loaded = normalizeState(raw, T0);
    expect(loaded.pets.owned.map((p) => p.uid)).toEqual([1, 2]);
    expect(new Set(loaded.pets.equipped)).toEqual(new Set([1, 2]));
    expect(loaded.pets.autoDelete).toEqual(['common']);
    expect(loaded.artifacts.equipped).toEqual({ ring: [40], necklace: [] });
    expect(loaded.nextUid).toBe(41);
  });

  it('phase 3 saves load with empty inventories', () => {
    const raw = JSON.parse(json(createInitialState(T0)));
    delete raw.pets;
    delete raw.artifacts;
    delete raw.shop;
    delete raw.nextUid;
    const loaded = normalizeState(raw, T0);
    expect(loaded.pets.owned).toEqual([]);
    expect(loaded.artifacts.equipped).toEqual({ ring: [], necklace: [] });
    expect(loaded.nextUid).toBe(1);
  });
});
