// DR-7/AC-24: the Campaign's resource ledger. Append-only: balances and
// building stages are always recomputed from the entries, never stored.
// A deleted log is undone by a reversal entry, not by editing the award.

import { MAX_STAGE, RESOURCE_KEYS, type BuildingKey, type BuildingStage, type ResourceKey } from './realms';

export type LedgerKind = 'award' | 'reversal' | 'spend';
export type LedgerSourceType = 'session' | 'rest_day' | 'food_day' | 'pr' | 'battle';

export interface LedgerEntry {
  kind: LedgerKind;
  resource: ResourceKey;
  /** Positive for awards; negative for reversals and spends. */
  amount: number;
  sourceType: LedgerSourceType | 'building';
  /** The workout session id, YYYY-MM-DD day, PR id, battle key, or building key. */
  sourceRef: string;
  /** Local date (YYYY-MM-DD) the award is for. */
  awardDate: string;
  plannedSessionId?: string | null;
  /** Monday (YYYY-MM-DD) of the week a session award counts toward. */
  weekStart?: string | null;
  buildingKey?: BuildingKey | null;
  targetStage?: number | null;
}

/** An award not yet written; the API layer adds ids and plan/target versions. */
export type NewAward = Omit<LedgerEntry, 'kind'> & { kind: 'award' };

export type Balances = Record<ResourceKey, number>;

export function emptyBalances(): Balances {
  return Object.fromEntries(RESOURCE_KEYS.map((key) => [key, 0])) as Balances;
}

/** Net balance per resource. A reversal after a spend can take a balance below 0; the UI shows 0. */
export function balancesFromLedger(entries: readonly LedgerEntry[]): Balances {
  const balances = emptyBalances();
  for (const entry of entries) balances[entry.resource] += entry.amount;
  return balances;
}

/** Total of a resource ever earned (awards minus reversals), ignoring spends — used for Hero XP. */
export function lifetimeEarned(entries: readonly LedgerEntry[], resource: ResourceKey): number {
  return entries
    .filter((e) => e.resource === resource && e.kind !== 'spend')
    .reduce((sum, e) => sum + e.amount, 0);
}

export type BuildingStages = Partial<Record<BuildingKey, BuildingStage>>;

/** FR-10.3: a building's stage is the highest stage ever bought; it never goes down. */
export function buildingStagesFromLedger(entries: readonly LedgerEntry[]): BuildingStages {
  const stages: BuildingStages = {};
  for (const entry of entries) {
    if (entry.kind !== 'spend' || !entry.buildingKey || entry.targetStage == null) continue;
    const stage = Math.min(MAX_STAGE, Math.max(0, entry.targetStage)) as BuildingStage;
    if ((stages[entry.buildingKey] ?? 0) < stage) stages[entry.buildingKey] = stage;
  }
  return stages;
}

export function stageOf(stages: BuildingStages, key: BuildingKey): BuildingStage {
  return stages[key] ?? 0;
}

function sourceKey(entry: Pick<LedgerEntry, 'sourceType' | 'sourceRef' | 'resource'>): string {
  return `${entry.sourceType}|${entry.sourceRef}|${entry.resource}`;
}

/** Awards that still count: not cancelled by a matching reversal. */
export function activeAwards(entries: readonly LedgerEntry[]): LedgerEntry[] {
  const reversed = new Set(entries.filter((e) => e.kind === 'reversal').map(sourceKey));
  return entries.filter((e) => e.kind === 'award' && !reversed.has(sourceKey(e)));
}

/** True when this source has ever been awarded (even if later reversed) — the DB's unique key. */
export function hasAward(entries: readonly LedgerEntry[], sourceType: LedgerSourceType, sourceRef: string): boolean {
  return entries.some((e) => e.kind === 'award' && e.sourceType === sourceType && e.sourceRef === sourceRef);
}

/** SR-7: drops awards whose source was already awarded, so a retry or replay never pays twice. */
export function withoutDuplicateAwards(awards: readonly NewAward[], ledger: readonly LedgerEntry[]): NewAward[] {
  const seen = new Set(ledger.filter((e) => e.kind === 'award').map(sourceKey));
  const out: NewAward[] = [];
  for (const award of awards) {
    const key = sourceKey(award);
    if (seen.has(key) || award.amount <= 0) continue;
    seen.add(key);
    out.push(award);
  }
  return out;
}

export interface ReconcileInput {
  ledger: readonly LedgerEntry[];
  /** Ids of the workout sessions referenced by session awards that still exist. */
  existingSessionIds: ReadonlySet<string>;
  /** Ids of the PR rows referenced by PR awards that still exist. */
  existingPrIds: ReadonlySet<string>;
}

/**
 * DR-7/AC-24: reversal entries for active awards whose source log is gone
 * (a deleted session or set, which also removes its PRs). Building stages
 * are untouched — reversals only change balances.
 */
export function reversalsForMissingSources(input: ReconcileInput): LedgerEntry[] {
  return activeAwards(input.ledger)
    .filter(
      (e) =>
        (e.sourceType === 'session' && !input.existingSessionIds.has(e.sourceRef)) ||
        (e.sourceType === 'pr' && !input.existingPrIds.has(e.sourceRef)),
    )
    .map((e) => ({ ...e, kind: 'reversal' as const, amount: -e.amount }));
}
