// Phase 5: top-level deterministic plan generator (spec.md FR-2.1, FR-2.2,
// FR-2.3, SR-3, SR-6, NFR-7). Pure, synchronous — takes a fully-formed
// profile/equipment/exercise-library snapshot in, returns a complete
// in-memory plan structure out. No I/O, no randomness, no wall-clock
// dependency: generatePlan(x) always equals generatePlan(x) for any x,
// regardless of the input exercise library's array order.

import {
  filterByEquipmentSubset,
  filterByMuscleGroup,
  type ExerciseWithTags,
} from '../content/exerciseQueries';
import type { FitnessLevel, Goal } from '../validation/profileValidation';
import { type GatingResult, selectExerciseForSlot } from './rules/difficultyGating';
import { compareCandidates, isPrescribable } from './rules/exerciseSelection';
import { adjustPrescriptionForMechanic, getPrescription } from './rules/prescriptionRules';
import { getExercisesPerSession } from './rules/sessionComposition';
import {
  ORDER_TIER_LABEL,
  orderSession,
  pairAntagonists,
  preferEfficientCandidates,
  supersetLetter,
  targetRir,
  type OrderTier,
} from './rules/efficiencyRules';
import type { PlanSplitPreference } from './dayPlanner';
import {
  CORE_MUSCLE,
  dayPlanMuscles,
  dayPlanName,
  FOCUS_MUSCLES,
  type DayPlan,
  type FocusKey,
} from './rules/dayFocus';
import type { SplitType } from './rules/splitRules';
import { selectSplit, type SessionTemplate } from './splitSelector';

/** Ab exercises a "+ Core" day adds, by level. */
const CORE_FINISHER_SLOTS: Record<FitnessLevel, number> = {
  beginner: 1,
  intermediate: 2,
  advanced: 2,
};

/** The named split a set of day plans amounts to, or 'custom' when they mix families. */
export function splitTypeOfDayPlans(dayPlans: readonly DayPlan[]): SplitType {
  const singles = dayPlans.every((d) => d.focus.length === 1)
    ? dayPlans.map((d) => d.focus[0])
    : null;
  const within = (family: FocusKey[]) =>
    singles !== null && singles.every((f) => family.includes(f));
  if (within(['full_body'])) return 'full_body';
  if (within(['upper', 'lower'])) return 'upper_lower';
  if (within(['push', 'pull', 'legs'])) return 'push_pull_legs';
  return 'custom';
}

/**
 * FR-2.9 rule 1: the muscles trained first, while fresh. With two focuses
 * (e.g. Pull + Legs) that is the whole first focus; with one, the first
 * muscle in the day's list (e.g. chest on a Push day).
 */
function priorityMusclesOf(plan: DayPlan): string[] {
  if (plan.focus.length > 1) return [...FOCUS_MUSCLES[plan.focus[0]]];
  const first = dayPlanMuscles(plan)[0];
  return first ? [first] : [];
}

type GeneratorTemplate = SessionTemplate & { core: boolean; priorityMuscles: string[] };

/** Session templates from day plans, with A/B suffixes when a day name repeats in the week. */
function templatesFromDayPlans(dayPlans: readonly DayPlan[]): GeneratorTemplate[] {
  const names = dayPlans.map(dayPlanName);
  const totals = new Map<string, number>();
  names.forEach((n) => totals.set(n, (totals.get(n) ?? 0) + 1));
  const seen = new Map<string, number>();
  return dayPlans.map((plan, i) => {
    const n = names[i];
    const index = seen.get(n) ?? 0;
    seen.set(n, index + 1);
    const suffix = (totals.get(n) ?? 0) > 1 ? ` ${String.fromCharCode(65 + index)}` : '';
    return {
      dayOrder: i + 1,
      name: `${n}${suffix}`,
      muscleGroupKeys: dayPlanMuscles(plan),
      core: plan.core,
      priorityMuscles: priorityMusclesOf(plan),
    };
  });
}

export interface PlanGeneratorInput {
  goal: Goal;
  fitnessLevel: FitnessLevel;
  trainingDaysPerWeek: number;
  availableEquipmentKeys: string[];
  exerciseLibrary: ExerciseWithTags[];
  /**
   * FR-2.7: one plan per training day (focus + core). When given, each
   * session's muscles and name come from it instead of the split's day
   * templates; exercise selection, SR-3 gating and SR-6 equipment
   * filtering are unchanged. Without it, the FR-2.1 templates are used.
   */
  dayPlans?: DayPlan[];
  /** NFR-7: where the day plans came from (recommended, a chosen split, or custom). */
  dayPlanRule?: PlanSplitPreference;
}

export interface ExercisePrescriptionProvenance {
  splitRuleId: string;
  /** `${goal}:${fitnessLevel}` — the PRESCRIPTION_RULES key that produced sets/reps. */
  prescriptionRuleKey: string;
  /** `${splitType}:${fitnessLevel}` — the SESSION_COMPOSITION_RULES key that sized this session. */
  sessionCompositionKey: string;
  muscleGroupTargeted: string;
  difficultyGate: GatingResult;
  /** FR-2.7: 'auto' (recommended), a chosen split, 'custom', or absent for template-based plans. */
  dayPlanRule?: PlanSplitPreference;
  /** FR-2.7: true for a "+ Core" finisher exercise. */
  coreFinisher?: boolean;
  /** FR-2.9/FR-2.10: why the exercise sits where it does, and what it is paired with. */
  efficiency: {
    orderTier: OrderTier;
    pairedWithExerciseId?: string;
    pairReason?: 'antagonist' | 'unrelated_muscles';
  };
}

export interface GeneratedPrescribedExercise {
  exerciseId: string;
  exerciseName: string;
  orderIndex: number;
  targetSets: number;
  targetRepsMin: number;
  targetRepsMax: number;
  /** Always null at generation time (NFR-7/AI-1: no number is invented without logged history to base it on). */
  targetWeightKg: null;
  /** FR-2.9 rule 5: reps in reserve to stop at. */
  targetRirMin: number;
  targetRirMax: number;
  /**
   * FR-2.10: exercises sharing a number within a session are a superset
   * (sets done alternately, A1/A2); null = straight sets.
   */
  supersetGroup: number | null;
  /** Qualitative guidance plus an appended NFR-7 provenance trailer. */
  intensityNote: string;
  provenance: ExercisePrescriptionProvenance;
}

export interface GeneratedSession {
  dayOrder: number;
  name: string;
  exercises: GeneratedPrescribedExercise[];
}

export interface GeneratedPlan {
  splitType: SplitType;
  splitRuleId: string;
  sessions: GeneratedSession[];
  inputsSnapshot: {
    goal: Goal;
    fitnessLevel: FitnessLevel;
    trainingDaysPerWeek: number;
    /** Sorted, for stable diffing/comparison. */
    availableEquipmentKeys: string[];
  };
}

/**
 * Candidates in preference order (see compareCandidates), except that
 * exercises already used by an earlier session with the same muscle-group
 * template (e.g. Upper A when building Upper B) move to the back, so A/B
 * days get different exercises whenever the library allows it.
 */
function rankCandidates(
  candidates: ExerciseWithTags[],
  muscleGroupKey: string,
  usedInSiblingSessions: ReadonlySet<string>,
): ExerciseWithTags[] {
  return [...candidates].sort((a, b) => {
    const aUsed = usedInSiblingSessions.has(a.id) ? 1 : 0;
    const bUsed = usedInSiblingSessions.has(b.id) ? 1 : 0;
    if (aUsed !== bUsed) return aUsed - bUsed;
    return compareCandidates(a, b, muscleGroupKey);
  });
}

function equipmentKind(exercise: ExerciseWithTags): 'bodyweight' | 'loaded' {
  return exercise.requiredEquipmentKeys.length === 0 ? 'bodyweight' : 'loaded';
}

function buildIntensityNote(
  template: string,
  exercise: ExerciseWithTags,
  goal: Goal,
  fitnessLevel: FitnessLevel,
  splitRuleId: string,
  gate: GatingResult,
  dayPlanRule: PlanSplitPreference | undefined,
  coreFinisher: boolean,
  rir: { min: number; max: number },
  orderTier: OrderTier,
  pairing: { group: number; partnerName: string; antagonist: boolean } | null,
): string {
  const sentences = [
    template.replace('{equipmentKind}', equipmentKind(exercise)),
    `Stop ${rir.min}-${rir.max} reps short of failure (${rir.min}-${rir.max} RIR).`,
  ];
  if (pairing) {
    sentences.push(
      `Superset ${supersetLetter(pairing.group)}: alternate sets with ${pairing.partnerName} (${
        pairing.antagonist ? 'opposing muscles' : 'different muscles'
      }, low interference).`,
    );
  }
  const guidance = sentences.join(' ');
  const parts = [
    `goal=${goal}`,
    `level=${fitnessLevel}`,
    `split-rule=${splitRuleId}`,
    `prescription-rule=${goal}:${fitnessLevel}`,
  ];
  if (dayPlanRule) parts.push(`day-plan=${dayPlanRule}`);
  if (coreFinisher) parts.push('core finisher');
  parts.push(`order=${ORDER_TIER_LABEL[orderTier]}`);
  if (gate.gateApplied && !gate.usedAdvancedFallback) {
    parts.push('beginner-safety substitution applied');
  } else if (gate.usedAdvancedFallback) {
    parts.push(
      'no safer alternative available for this slot; advanced-level exercise prescribed to a beginner profile',
    );
  }
  return `${guidance} (Generated from ${parts.join(', ')})`;
}

/**
 * FR-2.1/FR-2.2/FR-2.3/SR-3/SR-6/NFR-7: generate a complete workout plan
 * from profile + equipment + exercise-library inputs.
 */
export function generatePlan(input: PlanGeneratorInput): GeneratedPlan {
  const {
    goal,
    fitnessLevel,
    trainingDaysPerWeek,
    availableEquipmentKeys,
    exerciseLibrary,
    dayPlanRule,
  } = input;
  const selection = selectSplit({
    goal,
    fitnessLevel,
    trainingDaysPerWeek,
  });
  const { splitRuleId } = selection;
  // FR-2.7: day plans (when given) decide each session's muscles and name.
  const dayPlans = input.dayPlans && input.dayPlans.length > 0 ? input.dayPlans : null;
  const splitType: SplitType = dayPlans ? splitTypeOfDayPlans(dayPlans) : selection.splitType;
  const sessionTemplates: GeneratorTemplate[] = dayPlans
    ? templatesFromDayPlans(dayPlans)
    : selection.sessionTemplates.map((t) => ({
        ...t,
        core: false,
        priorityMuscles: t.muscleGroupKeys.slice(0, 1),
      }));
  const coreSlots = CORE_FINISHER_SLOTS[fitnessLevel];
  const exercisesPerSession = getExercisesPerSession(splitType, fitnessLevel);
  const prescription = getPrescription(goal, fitnessLevel);
  const sessionCompositionKey = `${splitType}:${fitnessLevel}`;
  const prescriptionRuleKey = `${goal}:${fitnessLevel}`;

  const prescribableLibrary = exerciseLibrary.filter(isPrescribable);
  // Exercise ids used so far per muscle-group template, keyed by the
  // template's muscle list, so repeated days (A/B) can rotate exercises.
  const usedByTemplate = new Map<string, Set<string>>();

  const sessions: GeneratedSession[] = sessionTemplates.map((template) => {
    const usedExerciseIds = new Set<string>();
    const templateKey = template.muscleGroupKeys.join(',');
    const usedInSiblingSessions = usedByTemplate.get(templateKey) ?? new Set<string>();
    const picked: {
      exercise: ExerciseWithTags;
      gated: GatingResult;
      muscleGroupTargeted: string;
      coreFinisher: boolean;
    }[] = [];

    // Cycle the day's muscle groups until the session is full: when a
    // group has no compatible exercise (e.g. calves for a bodyweight-only
    // user), later passes give another group a second exercise instead of
    // leaving the session short. Bounded, so an exhausted library still
    // yields a thinner session rather than looping. FR-2.7: a "+ Core" day
    // then runs the same loop over abdominals only, for its finisher slots.
    const passes: { muscles: string[]; target: number; core: boolean }[] = [
      { muscles: template.muscleGroupKeys, target: exercisesPerSession, core: false },
      ...(template.core
        ? [{ muscles: [CORE_MUSCLE], target: exercisesPerSession + coreSlots, core: true }]
        : []),
    ];
    for (const pass of passes) {
      if (pass.muscles.length === 0) continue;
      const passStart = picked.length;
      const passQuota = pass.target - passStart;
      const maxSlots = passQuota + pass.muscles.length * 2;
      for (let slot = 0; picked.length < pass.target && slot < maxSlots; slot += 1) {
        const muscleGroupKey = pass.muscles[slot % pass.muscles.length];

        // FR-2.2/SR-6: filterByEquipmentSubset is the single enforcement
        // point for "never prescribe equipment the user hasn't declared" —
        // reused verbatim from Phase 3, never reimplemented here.
        const candidates = filterByEquipmentSubset(
          filterByMuscleGroup(prescribableLibrary, muscleGroupKey),
          availableEquipmentKeys,
        ).filter((e) => !usedExerciseIds.has(e.id));

        // FR-2.9 rules 2/6 + golden rule: skip repeats of a pattern already
        // in the session and a second lower-back-loading compound, unless
        // nothing else fits (a fill pass skips the slot rather than add a
        // second lower-back compound).
        const efficient = preferEfficientCandidates(
          candidates,
          picked.map((p) => p.exercise),
        );
        if (efficient.usedLowerBackFallback && slot >= passQuota) {
          continue;
        }
        const ranked = rankCandidates(efficient.candidates, muscleGroupKey, usedInSiblingSessions);
        const gated = selectExerciseForSlot(ranked, fitnessLevel);

        // No compatible exercise exists for this muscle/equipment slot — a
        // Phase 3 content-coverage limitation, not a constraint violation.
        // Skip the slot rather than inserting anything non-compliant.
        if (gated === null) {
          continue;
        }
        // SR-3: the advanced-exercise fallback is only for a muscle group's
        // first slot, when no safer option exists at all. A fill pass
        // revisiting the group (its safe exercise already used) must not
        // reach for the advanced one just to lengthen the session.
        if (slot >= passQuota && gated.usedAdvancedFallback) {
          continue;
        }

        usedExerciseIds.add(gated.exercise.id);
        picked.push({
          exercise: gated.exercise,
          gated,
          muscleGroupTargeted: muscleGroupKey,
          coreFinisher: pass.core,
        });
      }
    }

    // FR-2.9 rules 1/3: compound before isolation, priority muscles first,
    // core finishers last. FR-2.10: then pair low-interference exercises
    // into supersets (antagonists preferred).
    const ordered = orderSession(
      picked.map((p) => ({ ...p, mechanic: p.exercise.mechanic })),
      new Set(template.priorityMuscles),
    );
    const pairing = pairAntagonists(
      ordered.map(({ exercise: p, tier }) => ({
        ...p,
        tier,
        primaryMuscleKeys: p.exercise.primaryMuscleKeys,
        secondaryMuscleKeys: p.exercise.secondaryMuscleKeys,
      })),
    );

    const exercises: GeneratedPrescribedExercise[] = pairing.map((pr, orderIndex) => {
      const { exercise, gated, muscleGroupTargeted, coreFinisher, tier } = pr.exercise;
      const rir = targetRir(exercise.mechanic, fitnessLevel);
      const partner = pr.partner?.exercise ?? null;
      const { targetSets, targetRepsMin, targetRepsMax } = adjustPrescriptionForMechanic(
        prescription,
        exercise.mechanic,
      );
      const pairReason = pr.antagonist ? ('antagonist' as const) : ('unrelated_muscles' as const);
      return {
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        orderIndex,
        targetSets,
        targetRepsMin,
        targetRepsMax,
        targetWeightKg: null,
        targetRirMin: rir.min,
        targetRirMax: rir.max,
        supersetGroup: pr.supersetGroup,
        intensityNote: buildIntensityNote(
          prescription.intensityNoteTemplate,
          exercise,
          goal,
          fitnessLevel,
          splitRuleId,
          gated,
          dayPlanRule,
          coreFinisher,
          rir,
          tier,
          partner && pr.supersetGroup !== null
            ? { group: pr.supersetGroup, partnerName: partner.name, antagonist: pr.antagonist }
            : null,
        ),
        provenance: {
          splitRuleId,
          prescriptionRuleKey,
          sessionCompositionKey,
          muscleGroupTargeted,
          difficultyGate: gated,
          ...(dayPlanRule ? { dayPlanRule } : {}),
          ...(coreFinisher ? { coreFinisher: true } : {}),
          efficiency: {
            orderTier: tier,
            ...(partner ? { pairedWithExerciseId: partner.id, pairReason } : {}),
          },
        },
      };
    });

    for (const e of exercises) usedInSiblingSessions.add(e.exerciseId);
    usedByTemplate.set(templateKey, usedInSiblingSessions);

    return { dayOrder: template.dayOrder, name: template.name, exercises };
  });

  return {
    splitType,
    splitRuleId,
    sessions,
    inputsSnapshot: {
      goal,
      fitnessLevel,
      trainingDaysPerWeek,
      availableEquipmentKeys: [...availableEquipmentKeys].sort(),
    },
  };
}
