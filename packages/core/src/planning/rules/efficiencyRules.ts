// FR-2.9 / FR-2.10: training-efficiency rules (stimulus-to-fatigue ratio).
// Deterministic, rule-based (AI-1): how exercises in one session are
// chosen, ordered and paired so the target muscle — not grip, lower back
// or an already-fatigued helper muscle — is the limiting factor.
//
//   - no redundant exercises: two picks with the same mechanic and the same
//     primary muscles add fatigue without a new stimulus;
//   - at most one lower-back-loading compound per session;
//   - compound before isolation, the day's priority muscles first;
//   - antagonist / unrelated-muscle supersets with low interference.

import type { ExerciseWithTags } from '../../content/exerciseQueries';
import type { FitnessLevel } from '../../validation/profileValidation';

type MuscleTagged = Pick<ExerciseWithTags, 'primaryMuscleKeys' | 'secondaryMuscleKeys'>;
type Mechanical = MuscleTagged & Pick<ExerciseWithTags, 'mechanic'>;

/** Weighted overlap at or above which same-pattern exercises count as redundant. */
export const REDUNDANCY_THRESHOLD = 0.6;
/** Weighted overlap below which two exercises may be supersetted. */
export const PAIR_MAX_OVERLAP = 0.25;
export const LOWER_BACK = 'lower_back';

function weights(ex: MuscleTagged): Map<string, number> {
  const w = new Map<string, number>();
  for (const m of ex.secondaryMuscleKeys ?? []) w.set(m, 0.5);
  for (const m of ex.primaryMuscleKeys) w.set(m, 1);
  return w;
}

/**
 * Weighted Jaccard overlap of two exercises' muscles (primary = 1,
 * secondary = 0.5): 0 = no shared muscle, 1 = identical recruitment.
 * Illustrative, from dataset tags — not measured activation.
 */
export function muscleOverlap(a: MuscleTagged, b: MuscleTagged): number {
  const wa = weights(a);
  const wb = weights(b);
  let shared = 0;
  let union = 0;
  for (const m of new Set([...wa.keys(), ...wb.keys()])) {
    const x = wa.get(m) ?? 0;
    const y = wb.get(m) ?? 0;
    shared += Math.min(x, y);
    union += Math.max(x, y);
  }
  return union === 0 ? 0 : shared / union;
}

function samePrimaries(a: MuscleTagged, b: MuscleTagged): boolean {
  const x = [...a.primaryMuscleKeys].sort().join(',');
  const y = [...b.primaryMuscleKeys].sort().join(',');
  return x === y;
}

/** Rule 6: the candidate repeats a pattern already in the session. */
export function isRedundant(candidate: Mechanical, chosen: readonly Mechanical[]): boolean {
  return chosen.some(
    (c) =>
      (c.mechanic ?? null) === (candidate.mechanic ?? null) &&
      samePrimaries(c, candidate) &&
      muscleOverlap(c, candidate) >= REDUNDANCY_THRESHOLD,
  );
}

/** Golden rule: a compound lift that also loads the lower back. */
export function loadsLowerBack(ex: Mechanical): boolean {
  if (ex.mechanic === 'isolation') return false;
  return (
    ex.primaryMuscleKeys.includes(LOWER_BACK) || (ex.secondaryMuscleKeys ?? []).includes(LOWER_BACK)
  );
}

/**
 * Narrows candidates in two steps, each falling back to the step's input
 * when nothing survives, so a small library never empties a slot:
 *   1. drop a second lower-back-loading compound (`usedLowerBackFallback`
 *      when it had to be kept; the generator then skips the slot in fill
 *      passes, as it does for the SR-3 advanced fallback);
 *   2. drop exercises redundant with the session so far (soft: a repeat
 *      pattern beats a short session).
 */
export function preferEfficientCandidates<T extends Mechanical>(
  candidates: T[],
  chosen: readonly Mechanical[],
): { candidates: T[]; usedLowerBackFallback: boolean } {
  const lowerBackUsed = chosen.some(loadsLowerBack);
  const safe = lowerBackUsed ? candidates.filter((c) => !loadsLowerBack(c)) : candidates;
  const usedLowerBackFallback = safe.length === 0 && candidates.length > 0;
  const pool = usedLowerBackFallback ? candidates : safe;
  const varied = pool.filter((c) => !isRedundant(c, chosen));
  return { candidates: varied.length > 0 ? varied : pool, usedLowerBackFallback };
}

export type OrderTier = 1 | 2 | 3 | 4 | 5;

export const ORDER_TIER_LABEL: Record<OrderTier, string> = {
  1: 'priority compound',
  2: 'compound',
  3: 'priority isolation',
  4: 'isolation',
  5: 'core finisher',
};

export interface OrderableExercise {
  mechanic: string | null | undefined;
  /** The muscle group the slot was filled for. */
  muscleGroupTargeted: string;
  coreFinisher: boolean;
}

/** Rules 1 and 3: compound before isolation, priority muscles first, core last. */
export function orderTier(ex: OrderableExercise, priorityMuscles: ReadonlySet<string>): OrderTier {
  if (ex.coreFinisher) return 5;
  const priority = priorityMuscles.has(ex.muscleGroupTargeted);
  if (ex.mechanic !== 'isolation') return priority ? 1 : 2;
  return priority ? 3 : 4;
}

/** Stable sort into order tiers; ties keep slot order (deterministic). */
export function orderSession<T extends OrderableExercise>(
  exercises: readonly T[],
  priorityMuscles: ReadonlySet<string>,
): { exercise: T; tier: OrderTier }[] {
  return exercises
    .map((exercise, i) => ({ exercise, tier: orderTier(exercise, priorityMuscles), i }))
    .sort((a, b) => a.tier - b.tier || a.i - b.i)
    .map(({ exercise, tier }) => ({ exercise, tier }));
}

/** Opposing muscle groups (agonist ↔ antagonist). */
export const ANTAGONIST_PAIRS: readonly (readonly [string, string])[] = [
  ['chest', 'lats'],
  ['chest', 'middle_back'],
  ['shoulders', 'lats'],
  ['shoulders', 'middle_back'],
  ['biceps', 'triceps'],
  ['quadriceps', 'hamstrings'],
  ['abductors', 'adductors'],
];

export function areAntagonists(a: MuscleTagged, b: MuscleTagged): boolean {
  return a.primaryMuscleKeys.some((x) =>
    b.primaryMuscleKeys.some((y) =>
      ANTAGONIST_PAIRS.some(([p, q]) => (p === x && q === y) || (p === y && q === x)),
    ),
  );
}

/**
 * Low interference: neither exercise's primary muscle is worked at all by
 * the other, they don't both load the lower back, and their overall
 * overlap is small. (Bench + chin-up: yes. Bench + dips, deadlift +
 * bent-over row, chin-up + pulldown: no.)
 */
export function canSuperset(a: Mechanical, b: Mechanical): boolean {
  const all = (e: MuscleTagged) =>
    new Set([...e.primaryMuscleKeys, ...(e.secondaryMuscleKeys ?? [])]);
  const aAll = all(a);
  const bAll = all(b);
  if (a.primaryMuscleKeys.some((m) => bAll.has(m))) return false;
  if (b.primaryMuscleKeys.some((m) => aAll.has(m))) return false;
  if (loadsLowerBack(a) && loadsLowerBack(b)) return false;
  return muscleOverlap(a, b) < PAIR_MAX_OVERLAP;
}

export interface PairableExercise extends Mechanical {
  coreFinisher: boolean;
}

export interface PairingResult<T> {
  exercise: T;
  /** 1-based superset number within the session, null when done as straight sets. */
  supersetGroup: number | null;
  /** The other exercise in this superset, if any. */
  partner: T | null;
  antagonist: boolean;
}

/**
 * The antagonist-pairing principle: walk the ordered session and pair each
 * unpaired exercise with the first later, unpaired exercise of the same
 * mechanic (compound with compound, isolation with isolation) that it can
 * superset with — an antagonist if one exists, otherwise an unrelated
 * muscle. The partner moves up next to it. Core finishers and leftovers
 * stay as straight sets. Deterministic: depends only on input order.
 */
export function pairAntagonists<T extends PairableExercise>(
  ordered: readonly T[],
): PairingResult<T>[] {
  const remaining = [...ordered];
  const out: PairingResult<T>[] = [];
  let group = 0;
  while (remaining.length > 0) {
    const a = remaining.shift() as T;
    if (a.coreFinisher) {
      out.push({ exercise: a, supersetGroup: null, partner: null, antagonist: false });
      continue;
    }
    const kind = (e: T) => (e.mechanic === 'isolation' ? 'isolation' : 'compound');
    const options = remaining
      .map((b, idx) => ({ b, idx }))
      .filter(({ b }) => !b.coreFinisher && kind(b) === kind(a) && canSuperset(a, b));
    const pick = options.find(({ b }) => areAntagonists(a, b)) ?? options[0];
    if (!pick) {
      out.push({ exercise: a, supersetGroup: null, partner: null, antagonist: false });
      continue;
    }
    remaining.splice(pick.idx, 1);
    group += 1;
    const antagonist = areAntagonists(a, pick.b);
    out.push({ exercise: a, supersetGroup: group, partner: pick.b, antagonist });
    out.push({ exercise: pick.b, supersetGroup: group, partner: a, antagonist });
  }
  return out;
}

export interface RirRange {
  min: number;
  max: number;
}

/**
 * Rule 5: reps in reserve. Compounds 1–2, isolations 0–1; beginners stay
 * one rep further from failure while they learn the movement (SR-4).
 */
export function targetRir(mechanic: string | null | undefined, level: FitnessLevel): RirRange {
  const isolation = mechanic === 'isolation';
  if (level === 'beginner') return isolation ? { min: 1, max: 2 } : { min: 2, max: 3 };
  return isolation ? { min: 0, max: 1 } : { min: 1, max: 2 };
}

/** "Superset A", "Superset B", ... */
export function supersetLetter(group: number): string {
  return String.fromCharCode(64 + group);
}

/**
 * Display labels for a session's exercises in order: "A1"/"A2" for the
 * first superset, "B1"/"B2" for the next, ..., null for straight sets.
 * Letters follow order of appearance (not the stored group number), so a
 * session with an exercise skipped or swapped out still reads A, B, C.
 * A group with only one exercise left is shown as straight sets.
 */
export function supersetLabels(
  exercises: readonly { supersetGroup?: number | null }[],
): (string | null)[] {
  const counts = new Map<number, number>();
  for (const e of exercises) {
    if (e.supersetGroup != null)
      counts.set(e.supersetGroup, (counts.get(e.supersetGroup) ?? 0) + 1);
  }
  const letterOf = new Map<number, string>();
  const seen = new Map<number, number>();
  return exercises.map((e) => {
    const g = e.supersetGroup;
    if (g == null || (counts.get(g) ?? 0) < 2) return null;
    if (!letterOf.has(g)) letterOf.set(g, supersetLetter(letterOf.size + 1));
    const position = (seen.get(g) ?? 0) + 1;
    seen.set(g, position);
    return `${letterOf.get(g)}${position}`;
  });
}

/** "1–2 RIR", or null when the plan predates RIR targets. */
export function formatRir(
  min: number | null | undefined,
  max: number | null | undefined,
): string | null {
  if (min == null || max == null) return null;
  return min === max ? `${min} RIR` : `${min}–${max} RIR`;
}
