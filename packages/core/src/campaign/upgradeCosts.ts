// FR-10.3/AC-27: what each building stage costs. Costs rise per stage and
// scale with the user's own plan — training costs (Energy, Stones) with
// training days per week, Focus costs with rest days per week — so a
// 2-day plan restores the kingdom at the same pace as a 4-day plan.

import { buildingByKey, MAX_STAGE, stoneFor, type BuildingKey, type BuildingStage, type ResourceKey } from './realms';
import type { Balances } from './ledger';

export type Cost = Partial<Record<ResourceKey, number>>;

type StageIndex = 1 | 2 | 3;

const STONE_REALM_COSTS: Record<StageIndex, { energy: number; stones: number; focus: number; relic: number }> = {
  1: { energy: 40, stones: 12, focus: 0, relic: 0 },
  2: { energy: 90, stones: 30, focus: 10, relic: 0 },
  3: { energy: 160, stones: 60, focus: 20, relic: 1 },
};

const EVERBLOOM_COSTS: Record<StageIndex, { energy: number; focus: number; relic: number }> = {
  1: { energy: 20, focus: 20, relic: 0 },
  2: { energy: 40, focus: 45, relic: 0 },
  3: { energy: 80, focus: 80, relic: 1 },
};

/** The plan size the base costs are tuned for. */
export const REFERENCE_TRAINING_DAYS = 4;

function clampDays(days: number): number {
  return Math.min(7, Math.max(1, Math.round(days)));
}

export function trainingCostFactor(trainingDaysPerWeek: number): number {
  return clampDays(trainingDaysPerWeek) / REFERENCE_TRAINING_DAYS;
}

export function restCostFactor(trainingDaysPerWeek: number): number {
  const restDays = Math.max(1, 7 - clampDays(trainingDaysPerWeek));
  return restDays / (7 - REFERENCE_TRAINING_DAYS);
}

function scaled(base: number, factor: number): number {
  return base === 0 ? 0 : Math.max(1, Math.ceil(base * factor));
}

/** Cost of raising `key` to `targetStage` (1–3). Relics never scale. */
export function upgradeCost(key: BuildingKey, targetStage: BuildingStage, trainingDaysPerWeek: number): Cost {
  if (targetStage < 1 || targetStage > MAX_STAGE) return {};
  const building = buildingByKey(key);
  const stage = targetStage as StageIndex;
  const t = trainingCostFactor(trainingDaysPerWeek) * building.costWeight;
  const r = restCostFactor(trainingDaysPerWeek) * building.costWeight;
  const cost: Cost = {};
  const put = (resource: ResourceKey, amount: number) => {
    if (amount > 0) cost[resource] = amount;
  };
  if (building.realm === 'everbloom') {
    const base = EVERBLOOM_COSTS[stage];
    put('energy', scaled(base.energy, t));
    put('focus', scaled(base.focus, r));
    put('relic', base.relic);
  } else {
    const base = STONE_REALM_COSTS[stage];
    put('energy', scaled(base.energy, t));
    put(stoneFor(building.realm), scaled(base.stones, t));
    put('focus', scaled(base.focus, r));
    put('relic', base.relic);
  }
  return cost;
}

export function canAfford(balances: Balances, cost: Cost): boolean {
  return Object.entries(cost).every(([resource, amount]) => balances[resource as ResourceKey] >= (amount ?? 0));
}

/** What is still missing to afford `cost` (empty when affordable). */
export function shortfall(balances: Balances, cost: Cost): Cost {
  const missing: Cost = {};
  for (const [resource, amount] of Object.entries(cost)) {
    const gap = (amount ?? 0) - Math.max(0, balances[resource as ResourceKey]);
    if (gap > 0) missing[resource as ResourceKey] = gap;
  }
  return missing;
}
