import { NAV_BY_ID } from '../config/navigation';
import { UPGRADE_BY_ID, UPGRADE_NODES, type UpgradeNode } from '../config/upgrades';
import { canAfford, spend } from './currency';
import { getUpgradeLevel } from './upgradeEffects';
import { getUnlockPrestiges, getUnlockRebirths } from './prestigeEffects';
import type { GameState } from './state';
import { isCategoryUnlocked } from './runes';

export { getUpgradeLevel, hasFeature, getMaxOfflineMs, statEffectValue } from './upgradeEffects';

export type NodeState = 'maxed' | 'available' | 'locked' | 'sealed';

export interface NodeStatus {
  state: NodeState;
  level: number;
  /** Gem cost of the next level (Infinity when maxed). */
  cost: number;
  affordable: boolean;
  /** Prerequisite nodes that still need level 1. */
  missing: string[];
  /** Rebirths still needed (best ever reached), 0 if met. */
  rebirthsNeeded: number;
  /** Prestiges still needed (best ever reached), 0 if met. */
  prestigesNeeded: number;
  /** The Rune category this node needs is still sealed. */
  categoryLocked: boolean;
  /** The Rune Bulk milestone this node needs has not been reached. */
  bulkNeeded: boolean;
}

export function getUpgradeCost(node: UpgradeNode, level: number): number {
  return Math.ceil(node.baseCost * Math.pow(node.costGrowth, level) * Math.pow(level + 1, node.costPower ?? 0));
}

/** The system a node depends on is built and playable. */
export function isSystemAvailable(node: UpgradeNode): boolean {
  return !node.requiresSystem || NAV_BY_ID[node.requiresSystem].available;
}

export function getNodeStatus(state: GameState, node: UpgradeNode): NodeStatus {
  const level = getUpgradeLevel(state, node.id);
  const missing = node.requires.filter((id) => getUpgradeLevel(state, id) < 1);
  const rebirthsNeeded = Math.max(0, (node.minRebirths ?? 0) - getUnlockRebirths(state));
  const prestigesNeeded = Math.max(0, (node.minPrestiges ?? 0) - getUnlockPrestiges(state));
  const categoryLocked = !!node.requiresCategory && !isCategoryUnlocked(state, node.requiresCategory);
  const bulkNeeded = node.minBulk !== undefined && state.runes.bestBulk < node.minBulk;
  const cost = level >= node.maxLevel ? Infinity : getUpgradeCost(node, level);
  let nodeState: NodeState;
  if (!isSystemAvailable(node)) nodeState = 'sealed';
  else if (level >= node.maxLevel) nodeState = 'maxed';
  else if (missing.length > 0 || rebirthsNeeded > 0 || prestigesNeeded > 0 || categoryLocked || bulkNeeded) nodeState = 'locked';
  else nodeState = 'available';
  return {
    state: nodeState,
    level,
    cost,
    affordable: nodeState === 'available' && canAfford(state, 'gems', cost),
    missing,
    rebirthsNeeded,
    prestigesNeeded,
    categoryLocked,
    bulkNeeded,
  };
}

export type BuyFailure = 'unknown' | 'sealed' | 'locked' | 'maxed' | 'funds';

export function buyUpgrade(state: GameState, id: string): { ok: true; state: GameState; level: number } | { ok: false; reason: BuyFailure } {
  const node = UPGRADE_BY_ID[id];
  if (!node) return { ok: false, reason: 'unknown' };
  const status = getNodeStatus(state, node);
  if (status.state !== 'available') return { ok: false, reason: status.state as Exclude<NodeState, 'available'> };
  const paid = spend(state, 'gems', status.cost);
  if (!paid) return { ok: false, reason: 'funds' };
  const level = status.level + 1;
  return { ok: true, state: { ...paid, upgrades: { ...paid.upgrades, [id]: level } }, level };
}

export interface TreeProgress {
  levels: number;
  maxLevels: number;
  nodesOwned: number;
  nodes: number;
}

export function getTreeProgress(state: GameState): TreeProgress {
  let levels = 0;
  let maxLevels = 0;
  let nodesOwned = 0;
  for (const node of UPGRADE_NODES) {
    const level = getUpgradeLevel(state, node.id);
    levels += level;
    maxLevels += node.maxLevel;
    if (level > 0) nodesOwned += 1;
  }
  return { levels, maxLevels, nodesOwned, nodes: UPGRADE_NODES.length };
}
