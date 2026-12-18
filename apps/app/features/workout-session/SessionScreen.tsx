import {
  completeWorkoutSession,
  createPersonalRecord,
  createProgressionSuggestion,
  getExercisesWithTags,
  getPlannedSessionById,
  getProfile,
  getSetLogsForExercises,
  getSetLogsForSession,
  getUserEquipmentIds,
  listEquipmentItems,
  startWorkoutSession,
  updateProgressionSuggestionStatus,
  type GymSupabaseClient,
} from 'api-client';
import {
  deriveNewPersonalRecords,
  evaluateExercisePerformance,
  filterByEquipmentSubset,
  restBetweenSets,
  filterByMuscleGroup,
  formatRir,
  supersetLabels,
  supersetRest,
  type ExerciseWithTags,
  type FitnessLevel,
  type Goal,
  type SessionAiFacts,
  type SessionSummary as SessionSummaryData,
  type ProgressionAction,
  type UnitPreference,
} from 'core';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import ExerciseDemoPanel, { DemoModelCredit } from '../../components/ExerciseDemoPanel';
import ExercisePicker from '../../components/ExercisePicker';
import { staggerIn, useMotion } from '../../components/fx/motion';
import PressableScale from '../../components/fx/PressableScale';
import { getSupabaseClient } from '../../lib/supabaseClient';
import ProgressionSuggestionCard from '../plan/ProgressionSuggestionCard';
import NewPersonalRecordCard from '../progress/NewPersonalRecordCard';
import { createOfflineQueue, generateLocalId, type OfflineQueueHandle } from './offlineQueue';
import SetLogger, { type LoggedSetDisplay, type PreviousSet } from './SetLogger';
import CampaignRewardCard from '../campaign/CampaignRewardCard';
import { awardCampaignForSession, type CampaignSessionReward } from '../campaign/campaignData';
import { buildSummaryForSession } from './buildSummaryForSession';
import SessionButton from './SessionButton';
import SessionIcon, { type SessionIconName } from './SessionIcon';
import SessionSummary from './SessionSummary';
import { sessionColors as c, sessionStyles as s } from './sessionTheme';
import SubstituteSheet from './SubstituteSheet';
import { notifyAvatarDataChanged } from '../avatar-world/avatarSettings';

export interface SessionScreenProps {
  client?: GymSupabaseClient;
  userId: string;
  plannedSessionId: string;
  /** FR-2.6: a missed planned session merged into this one; its exercises are appended (de-duplicated). */
  mergedPlannedSessionId?: string;
  onSessionCompleted?: () => void;
}

interface SessionSlot {
  /** Stable across substitution — the original planned_session_exercises row id. */
  id: string;
  exerciseId: string;
  exerciseName: string;
  targetSets: number;
  targetRepsMin: number;
  targetRepsMax: number | null;
  targetWeightKg: number | null;
  /** The user's most recent logged set of this exercise from an earlier session, if any. */
  previousSet?: PreviousSet | null;
  skipped: boolean;
  nextSetIndex: number;
  loggedSets: LoggedSetDisplay[];
  showSubstituteOptions: boolean;
  /** FR-2.10: the plan's superset number (kept across a swap); null/absent = straight sets. */
  supersetGroup?: number | null;
  /** FR-2.9: e.g. "1–2 RIR". */
  rir?: string | null;
}

interface SuggestionCardState {
  suggestionId: string;
  exerciseId: string;
  exerciseName: string;
  action: ProgressionAction;
  suggestedWeightKg: number | null;
  suggestedReps: number | null;
  rationale: string;
  status: 'pending' | 'accepted' | 'declined' | 'overridden';
}

interface NewPrCardState {
  exerciseId: string;
  exerciseName: string;
  repCount: number;
  weightKg: number;
  estimatedOneRm: number;
}

/**
 * FR-5.2/FR-5.3/FR-5.4/UX-4/NFR-3: a plan-attached workout session,
 * pre-filled from Phase 5's plan data. Supports add/skip/substitute
 * mid-session (FR-5.3). Each logged set goes through the offline queue
 * (offlineQueue.ts) rather than directly to the backend, so a brief
 * connectivity drop never discards an already-entered set (NFR-3).
 *
 * FR-6.1/FR-6.2/FR-6.3 (Phase 8): on completion, re-fetches the session's
 * confirmed logs (via getSetLogsForSession, per logAggregation.ts's "read
 * exclusively through this module" mandate — not the in-memory,
 * possibly-still-syncing loggedSets) and evaluates each prescribed,
 * non-skipped, non-added exercise. Added/skipped slots and freeform
 * sessions have no planned_session_exercises row to feed a "next
 * occurrence" suggestion into, so they're never evaluated. Resulting
 * suggestions are shown for accept/decline/override before
 * onSessionCompleted fires.
 *
 * This screen has no calendar concept of its own: plannedSessionId is an
 * explicit prop. Scheduling and missed days (FR-2.5/FR-2.6) are decided by
 * the Plan screen and dashboard; a missed session merged into today's
 * arrives here as mergedPlannedSessionId.
 */
export default function SessionScreen({
  client = getSupabaseClient(),
  userId,
  plannedSessionId,
  mergedPlannedSessionId,
  onSessionCompleted,
}: SessionScreenProps) {
  const { reduced } = useMotion();
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [workoutSessionId, setWorkoutSessionId] = useState<string | null>(null);
  const [slots, setSlots] = useState<SessionSlot[]>([]);
  const [exerciseLibrary, setExerciseLibrary] = useState<ExerciseWithTags[]>([]);
  const [availableEquipmentKeys, setAvailableEquipmentKeys] = useState<string[]>([]);
  const [showAddExercise, setShowAddExercise] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [confirmingIncomplete, setConfirmingIncomplete] = useState(false);
  const [suggestionCards, setSuggestionCards] = useState<SuggestionCardState[]>([]);
  const [newPrCards, setNewPrCards] = useState<NewPrCardState[]>([]);
  const [campaignReward, setCampaignReward] = useState<CampaignSessionReward | null>(null);
  const [unitPreference, setUnitPreference] = useState<UnitPreference>('metric');
  const [profileGoal, setProfileGoal] = useState<{ goal: Goal; fitnessLevel: FitnessLevel } | null>(null);
  // FR-5.4: each exercise's rest between sets, from the user's goal and the exercise's mechanic.
  const restByExerciseId = useMemo(
    () => new Map(exerciseLibrary.map((e) => [e.id, restBetweenSets(profileGoal?.goal, e.mechanic)] as const)),
    [exerciseLibrary, profileGoal],
  );
  const [sessionMeta, setSessionMeta] = useState<{ name: string; startedAt: string | null }>({ name: 'Workout', startedAt: null });
  // FR-8.4: set once the session is completed; the summary then replaces the logging view.
  const [completedSummary, setCompletedSummary] = useState<{ summary: SessionSummaryData; aiFacts: SessionAiFacts } | null>(null);
  // Every exercise shows its movement demo by default; these are the ones the user has hidden.
  // Keyed by slot id, so a substitution swaps the demo to the new exercise.
  const [hiddenDemoSlotIds, setHiddenDemoSlotIds] = useState<ReadonlySet<string>>(new Set());
  // FR-5.6: the superset partner whose set comes next, scrolled to and marked "Up next".
  const [upNextSlotId, setUpNextSlotId] = useState<string | null>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const slotOffsetsRef = useRef(new Map<string, number>());
  // FR-2.10: A1/A2 labels over the exercises still in play — a skipped
  // partner leaves the other as straight sets.
  const labelBySlotId = useMemo(() => {
    const labels = supersetLabels(slots.map((slot) => (slot.skipped ? { supersetGroup: null } : slot)));
    return new Map(slots.map((slot, i) => [slot.id, labels[i]] as const));
  }, [slots]);
  function supersetPartnerOf(slotId: string): SessionSlot | null {
    const label = labelBySlotId.get(slotId);
    if (!label) return null;
    return slots.find((other) => other.id !== slotId && labelBySlotId.get(other.id)?.[0] === label[0]) ?? null;
  }
  const queueRef = useRef<OfflineQueueHandle | null>(null);
  // Stable per-exercise objects, so an open demo figure isn't handed a new muscles prop on every render.
  const musclesByExerciseId = useMemo(
    () =>
      new Map(
        exerciseLibrary.map((e) => [e.id, { primary: e.primaryMuscleKeys, secondary: e.secondaryMuscleKeys }] as const),
      ),
    [exerciseLibrary],
  );

  function updateLoggedSet(id: string, patch: Partial<LoggedSetDisplay>) {
    setSlots((prev) =>
      prev.map((slot) => ({
        ...slot,
        loggedSets: slot.loggedSets.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      })),
    );
  }

  useEffect(() => {
    queueRef.current = createOfflineQueue(client, userId, {
      onSynced: (id) => updateLoggedSet(id, { syncStatus: 'synced' }),
      onFailed: (id, attempts) => updateLoggedSet(id, { syncStatus: attempts >= 5 ? 'failed' : 'pending' }),
    });
    return () => queueRef.current?.teardown();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, userId]);

  useEffect(() => {
    async function load() {
      const [sessionResult, mainPlannedResult, mergedResult, equipmentIdsResult, equipmentItemsResult, exercisesResult, profileResult] =
        await Promise.all([
          startWorkoutSession(client, userId, plannedSessionId),
          getPlannedSessionById(client, userId, plannedSessionId),
          mergedPlannedSessionId ? getPlannedSessionById(client, userId, mergedPlannedSessionId) : Promise.resolve(null),
          getUserEquipmentIds(client, userId),
          listEquipmentItems(client),
          getExercisesWithTags(client),
          getProfile(client, userId),
        ]);
      // FR-2.6 merge: today's session first, then the missed session's
      // exercises it doesn't already include. Each keeps its own
      // planned_session_exercises row, so progression still works per exercise.
      const merged = mergedResult?.data ?? null;
      const plannedResult =
        mainPlannedResult.data && merged
          ? {
              ...mainPlannedResult,
              data: {
                ...mainPlannedResult.data,
                name: `${mainPlannedResult.data.name} + ${merged.name}`,
                exercises: [
                  ...mainPlannedResult.data.exercises,
                  // FR-2.10: the missed session's exercises are done as straight
                  // sets, since its superset numbers would clash with today's.
                  ...merged.exercises
                    .filter((ex) => !mainPlannedResult.data?.exercises.some((own) => own.exerciseId === ex.exerciseId))
                    .map((ex) => ({ ...ex, supersetGroup: null })),
                ],
              },
            }
          : mainPlannedResult;
      if (profileResult.data) {
        setUnitPreference(profileResult.data.unit_preference);
        setProfileGoal({ goal: profileResult.data.goal, fitnessLevel: profileResult.data.fitness_level });
      }

      if (sessionResult.error || !sessionResult.data) {
        setError(sessionResult.error ?? 'Failed to start workout session.');
        setLoaded(true);
        return;
      }
      setWorkoutSessionId(sessionResult.data.id);
      setSessionMeta({ name: plannedResult.data?.name ?? 'Workout', startedAt: sessionResult.data.startedAt || null });

      if (plannedResult.data) {
        // Most recent previously logged set per exercise, so the logger can
        // start from what the user actually lifted last time (a generated
        // plan has no target weight until progression sets one).
        const previousLogsRes = await getSetLogsForExercises(
          client,
          userId,
          plannedResult.data.exercises.map((ex) => ex.exerciseId),
        );
        const previousSetByExercise = new Map<string, PreviousSet>();
        const sortedPrevious = [...(previousLogsRes?.data ?? [])]
          .filter((log) => log.workoutSessionId !== sessionResult.data?.id && log.weightKg != null)
          .sort((a, b) => a.loggedAt.localeCompare(b.loggedAt));
        for (const log of sortedPrevious) {
          previousSetByExercise.set(log.exerciseId, { weightKg: log.weightKg, reps: log.reps });
        }

        setSlots(
          plannedResult.data.exercises.map((ex) => ({
            previousSet: previousSetByExercise.get(ex.exerciseId) ?? null,
            id: ex.id,
            exerciseId: ex.exerciseId,
            exerciseName: ex.exerciseName,
            targetSets: ex.targetSets,
            targetRepsMin: ex.targetRepsMin,
            targetRepsMax: ex.targetRepsMax,
            targetWeightKg: ex.targetWeightKg,
            skipped: false,
            nextSetIndex: 1,
            loggedSets: [],
            showSubstituteOptions: false,
            supersetGroup: ex.supersetGroup ?? null,
            rir: formatRir(ex.targetRirMin, ex.targetRirMax),
          })),
        );
      }

      setExerciseLibrary(exercisesResult.data ?? []);
      const equipmentIds = new Set(equipmentIdsResult.data ?? []);
      const keys = (equipmentItemsResult.data ?? [])
        .filter((item) => equipmentIds.has(item.id))
        .map((item) => item.key);
      setAvailableEquipmentKeys(keys);
      setLoaded(true);
    }
    load();
  }, [client, userId, plannedSessionId, mergedPlannedSessionId]);

  function handleLogSet(slotId: string, input: { weightKg: number | null; reps: number | null; rpe: number | null }) {
    if (!workoutSessionId || !queueRef.current) return;
    const slot = slots.find((s) => s.id === slotId);
    if (!slot) return;

    const setIndex = slot.nextSetIndex;
    // Generated up front so the optimistic UI entry and the queue entry
    // share the same id from the start — no placeholder-id rename, no
    // race against onSynced/onFailed firing before that rename happens.
    const id = generateLocalId();

    setSlots((prev) =>
      prev.map((s) =>
        s.id === slotId
          ? {
              ...s,
              nextSetIndex: s.nextSetIndex + 1,
              loggedSets: [
                ...s.loggedSets,
                { id, setIndex, weightKg: input.weightKg, reps: input.reps, rpe: input.rpe, syncStatus: 'pending' },
              ],
            }
          : s,
      ),
    );

    queueRef.current.enqueue({
      id,
      workoutSessionId,
      exerciseId: slot.exerciseId,
      setIndex,
      weightKg: input.weightKg,
      reps: input.reps,
      rpe: input.rpe,
    });

    // FR-5.6: in a superset, the next set is the partner's, if it has any left.
    const partner = supersetPartnerOf(slot.id);
    if (partner && partner.loggedSets.length < partner.targetSets) {
      setUpNextSlotId(partner.id);
      const y = slotOffsetsRef.current.get(partner.id);
      if (y !== undefined) scrollRef.current?.scrollTo?.({ y: Math.max(0, y - 12), animated: !reduced });
    } else {
      setUpNextSlotId((current) => (current === slot.id ? null : current));
    }
  }

  function handleRetrySet(id: string) {
    queueRef.current?.retryNow(id);
  }

  // FR-5.1: removes a mistakenly logged set right away; if the server
  // delete fails, the set comes back so the user can try again.
  async function handleDeleteSet(slotId: string, id: string) {
    const queue = queueRef.current;
    const slot = slots.find((s) => s.id === slotId);
    const removed = slot?.loggedSets.find((s) => s.id === id);
    if (!queue || !removed) return;
    setSlots((prev) =>
      prev.map((s) => (s.id === slotId ? { ...s, loggedSets: s.loggedSets.filter((set) => set.id !== id) } : s)),
    );
    const { error: deleteError } = await queue.remove(id);
    if (deleteError) {
      setSlots((prev) =>
        prev.map((s) =>
          s.id === slotId
            ? { ...s, loggedSets: [...s.loggedSets, removed].sort((a, b) => a.setIndex - b.setIndex) }
            : s,
        ),
      );
      setError(`Couldn't delete that set. ${deleteError}`);
    }
  }

  function handleSkip(slotId: string) {
    setSlots((prev) => prev.map((s) => (s.id === slotId ? { ...s, skipped: !s.skipped } : s)));
  }

  function toggleSubstituteOptions(slotId: string) {
    setSlots((prev) =>
      prev.map((s) => (s.id === slotId ? { ...s, showSubstituteOptions: !s.showSubstituteOptions } : s)),
    );
  }

  function substituteOptionsFor(slot: SessionSlot): ExerciseWithTags[] {
    const current = exerciseLibrary.find((e) => e.id === slot.exerciseId);
    if (!current || current.primaryMuscleKeys.length === 0) return [];
    const sameMuscle = filterByMuscleGroup(exerciseLibrary, current.primaryMuscleKeys[0]);
    return filterByEquipmentSubset(sameMuscle, availableEquipmentKeys).filter((e) => e.id !== slot.exerciseId);
  }

  function handleSubstitute(slotId: string, replacement: ExerciseWithTags) {
    setSlots((prev) =>
      prev.map((s) =>
        s.id === slotId
          ? {
              ...s,
              exerciseId: replacement.id,
              exerciseName: replacement.name,
              previousSet: null,
              nextSetIndex: 1,
              loggedSets: [],
              showSubstituteOptions: false,
            }
          : s,
      ),
    );
  }

  function handleAddExercise(exercise: ExerciseWithTags) {
    setSlots((prev) => [
      ...prev,
      {
        id: `added-${exercise.id}`,
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        targetSets: 3,
        targetRepsMin: 8,
        targetRepsMax: 12,
        targetWeightKg: null,
        skipped: false,
        nextSetIndex: 1,
        loggedSets: [],
        showSubstituteOptions: false,
      },
    ]);
    setShowAddExercise(false);
  }

  // Exercises still in the plan for today that have nothing logged —
  // completing now records them as missed for progression purposes.
  const untouchedSlots = slots.filter((slot) => !slot.skipped && slot.loggedSets.length === 0);

  function handleCompletePress() {
    if (untouchedSlots.length > 0 && !confirmingIncomplete) {
      setConfirmingIncomplete(true);
      return;
    }
    void handleCompleteSession();
  }

  async function handleCompleteSession() {
    if (!workoutSessionId) return;
    setConfirmingIncomplete(false);
    setCompleting(true);
    const result = await completeWorkoutSession(client, userId, workoutSessionId);
    if (result.error) {
      setCompleting(false);
      setError(result.error);
      return;
    }
    notifyAvatarDataChanged();

    // FR-6.1: evaluate each prescribed, non-skipped, non-added exercise
    // against its confirmed (synced) logs, and persist a suggestion for
    // the ones with something to evaluate.
    const logsRes = await getSetLogsForSession(client, userId, workoutSessionId);
    const confirmedLogs = logsRes.data ?? [];
    const evaluableSlots = slots.filter((slot) => !slot.skipped && !slot.id.startsWith('added-'));

    const cards: SuggestionCardState[] = [];
    for (const slot of evaluableSlots) {
      const evaluation = evaluateExercisePerformance(
        {
          exerciseId: slot.exerciseId,
          targetSets: slot.targetSets,
          targetRepsMin: slot.targetRepsMin,
          targetRepsMax: slot.targetRepsMax,
          targetWeightKg: slot.targetWeightKg,
        },
        confirmedLogs.filter((log) => log.exerciseId === slot.exerciseId),
      );
      if (!evaluation) continue;

      const createRes = await createProgressionSuggestion(client, userId, {
        exerciseId: slot.exerciseId,
        sourceWorkoutSessionId: workoutSessionId,
        action: evaluation.action,
        suggestedWeightKg: evaluation.suggestedWeightKg,
        suggestedReps: evaluation.suggestedReps,
        rationale: evaluation.rationale,
      });
      if (createRes.data) {
        cards.push({
          suggestionId: createRes.data.id,
          exerciseId: slot.exerciseId,
          exerciseName: slot.exerciseName,
          action: createRes.data.action,
          suggestedWeightKg: createRes.data.suggestedWeightKg,
          suggestedReps: createRes.data.suggestedReps,
          rationale: createRes.data.rationale,
          status: 'pending',
        });
      }
    }

    // FR-8.2/AC-11/NFR-4: derive new PRs from the same confirmed logs, for
    // every non-skipped exercise (including added ones — unlike
    // progression suggestions, a PR needs no prescription row). Reads
    // prior history through the same api-client fetch Phase 8 established
    // for confirmed logs, never a separate/divergent query path.
    const touchedExerciseIds = [...new Set(slots.filter((slot) => !slot.skipped).map((slot) => slot.exerciseId))];
    const allLogsRes = await getSetLogsForExercises(client, userId, touchedExerciseIds);
    const priorLogs = (allLogsRes.data ?? []).filter((log) => log.workoutSessionId !== workoutSessionId);
    const newPrs = deriveNewPersonalRecords(confirmedLogs, priorLogs);

    const prCards: NewPrCardState[] = [];
    const newPrIds: string[] = [];
    for (const pr of newPrs) {
      const createRes = await createPersonalRecord(client, userId, pr);
      if (createRes.data) {
        newPrIds.push(createRes.data.id);
        const slot = slots.find((s) => s.exerciseId === pr.exerciseId);
        prCards.push({
          exerciseId: pr.exerciseId,
          exerciseName: slot?.exerciseName ?? pr.exerciseId,
          repCount: pr.repCount,
          weightKg: pr.weightKg,
          estimatedOneRm: pr.estimatedOneRm,
        });
      }
    }

    // FR-8.4: the summary is shown after every session, whether or not
    // there are PRs or suggestions to review.
    const built = await buildSummaryForSession({
      client,
      userId,
      sessionName: sessionMeta.name,
      startedAt: sessionMeta.startedAt,
      goal: profileGoal?.goal ?? null,
      fitnessLevel: profileGoal?.fitnessLevel ?? null,
      unitPreference,
      exerciseLibrary,
      exercises: slots.map((slot) => ({
        exerciseId: slot.exerciseId,
        name: slot.exerciseName,
        targetSets: slot.targetSets,
        targetRepsMin: slot.targetRepsMin,
        targetRepsMax: slot.targetRepsMax,
        skipped: slot.skipped,
      })),
      logs: confirmedLogs,
      priorLogs,
      newPrs: prCards.map((pr) => ({ exerciseName: pr.exerciseName, repCount: pr.repCount, weightKg: pr.weightKg })),
      progression: cards.map((card) => ({
        exerciseName: card.exerciseName,
        action: card.action,
        suggestedWeightKg: card.suggestedWeightKg,
        suggestedReps: card.suggestedReps,
      })),
      completedPlannedSessionId: plannedSessionId,
    });

    // FR-10.5/AC-23: Campaign rewards for the planned work only (prescribed
    // sets, capped). Best-effort and skipped when the Campaign is off.
    const loggedSetsByExercise = new Map<string, number>();
    for (const log of confirmedLogs) loggedSetsByExercise.set(log.exerciseId, (loggedSetsByExercise.get(log.exerciseId) ?? 0) + 1);
    const reward = await awardCampaignForSession({
      client,
      userId,
      workoutSessionId,
      plannedSessionId,
      exercises: slots.map((slot) => ({
        exerciseId: slot.exerciseId,
        targetSets: slot.id.startsWith('added-') ? null : slot.targetSets,
        loggedSets: slot.skipped ? 0 : (loggedSetsByExercise.get(slot.exerciseId) ?? 0),
        primaryMuscleKeys: musclesByExerciseId.get(slot.exerciseId)?.primary ?? [],
        secondaryMuscleKeys: musclesByExerciseId.get(slot.exerciseId)?.secondary ?? [],
      })),
      newPrIds,
    });

    setCompleting(false);
    setSuggestionCards(cards);
    setNewPrCards(prCards);
    setCampaignReward(reward);
    setCompletedSummary(built);
  }

  async function handleAcceptSuggestion(suggestionId: string) {
    await updateProgressionSuggestionStatus(client, userId, suggestionId, { status: 'accepted' });
    setSuggestionCards((prev) =>
      prev.map((c) => (c.suggestionId === suggestionId ? { ...c, status: 'accepted' } : c)),
    );
  }

  async function handleDeclineSuggestion(suggestionId: string) {
    await updateProgressionSuggestionStatus(client, userId, suggestionId, { status: 'declined' });
    setSuggestionCards((prev) =>
      prev.map((c) => (c.suggestionId === suggestionId ? { ...c, status: 'declined' } : c)),
    );
  }

  async function handleOverrideSuggestion(
    suggestionId: string,
    overriddenWeightKg: number | null,
    overriddenReps: number | null,
  ) {
    await updateProgressionSuggestionStatus(client, userId, suggestionId, {
      status: 'overridden',
      overriddenWeightKg,
      overriddenReps,
    });
    setSuggestionCards((prev) =>
      prev.map((c) => (c.suggestionId === suggestionId ? { ...c, status: 'overridden' } : c)),
    );
  }

  function handleDoneReviewingSuggestions() {
    setSuggestionCards([]);
    setNewPrCards([]);
    setCompletedSummary(null);
    onSessionCompleted?.();
  }

  if (!loaded) {
    return (
      <View style={[s.screen, styles.loading]}>
        <ActivityIndicator color={c.accent} />
        <Text testID="session-screen-loading" style={styles.loadingText}>
          Loading...
        </Text>
      </View>
    );
  }

  if (completedSummary) {
    return (
      <SessionSummary
        client={client}
        summary={completedSummary.summary}
        aiFacts={completedSummary.aiFacts}
        unitPreference={unitPreference}
        onDone={handleDoneReviewingSuggestions}
        campaignSection={campaignReward ? <CampaignRewardCard reward={campaignReward} /> : undefined}
        newPrCount={newPrCards.length}
        prSection={
          newPrCards.length > 0
            ? newPrCards.map((card) => (
                <NewPersonalRecordCard
                  key={`${card.exerciseId}-${card.repCount}`}
                  exerciseName={card.exerciseName}
                  repCount={card.repCount}
                  weightKg={card.weightKg}
                  estimatedOneRm={card.estimatedOneRm}
                  unitPreference={unitPreference}
                />
              ))
            : undefined
        }
        progressionSection={
          suggestionCards.length > 0
            ? suggestionCards.map((card) => (
                <ProgressionSuggestionCard
                  key={card.suggestionId}
                  exerciseId={card.exerciseId}
                  exerciseName={card.exerciseName}
                  action={card.action}
                  suggestedWeightKg={card.suggestedWeightKg}
                  suggestedReps={card.suggestedReps}
                  rationale={card.rationale}
                  status={card.status}
                  onAccept={() => handleAcceptSuggestion(card.suggestionId)}
                  onDecline={() => handleDeclineSuggestion(card.suggestionId)}
                  onOverride={(weightKg, reps) => handleOverrideSuggestion(card.suggestionId, weightKg, reps)}
                />
              ))
            : undefined
        }
      />
    );
  }

  const addableExercises = filterByEquipmentSubset(exerciseLibrary, availableEquipmentKeys);

  function musclesForExercise(exerciseId: string) {
    return musclesByExerciseId.get(exerciseId) ?? null;
  }

  function toggleDemo(slotId: string) {
    setHiddenDemoSlotIds((prev) => {
      const next = new Set(prev);
      if (next.has(slotId)) next.delete(slotId);
      else next.add(slotId);
      return next;
    });
  }

  const substituteSlot = slots.find((slot) => slot.showSubstituteOptions && !slot.skipped) ?? null;
  const activeSlots = slots.filter((slot) => !slot.skipped);
  const targetSetTotal = activeSlots.reduce((sum, slot) => sum + slot.targetSets, 0);
  const loggedSetTotal = activeSlots.reduce((sum, slot) => sum + Math.min(slot.loggedSets.length, slot.targetSets || Infinity), 0);

  return (
    <View style={s.screen}>
      <ScrollView ref={scrollRef} style={s.screen} contentContainerStyle={s.content} testID="session-screen">
        <SessionHeader
          name={sessionMeta.name}
          startedAt={sessionMeta.startedAt}
          loggedSets={loggedSetTotal}
          targetSets={targetSetTotal}
          exerciseCount={activeSlots.length}
        />

        {error ? (
          <View style={styles.errorBox}>
            <Text testID="session-screen-error" style={styles.errorText} accessibilityRole="alert">
              {error}
            </Text>
          </View>
        ) : null}

        {slots.map((slot, index) => {
          const label = labelBySlotId.get(slot.id) ?? null;
          const partner = supersetPartnerOf(slot.id);
          // FR-5.6: half rest while the partner still has sets to alternate with; full rest once it is done.
          const alternating = partner !== null && partner.loggedSets.length < partner.targetSets;
          const mechanic = exerciseLibrary.find((e) => e.id === slot.exerciseId)?.mechanic ?? null;
          const rest = alternating
            ? supersetRest(profileGoal?.goal, mechanic)
            : (restByExerciseId.get(slot.exerciseId) ?? restBetweenSets(profileGoal?.goal, null));
          return (
          <Animated.View
            key={slot.id}
            entering={staggerIn(index, reduced)}
            onLayout={(e) => slotOffsetsRef.current.set(slot.id, e.nativeEvent.layout.y)}
          >
            {slot.skipped ? (
              <View style={[s.card, styles.skippedCard]}>
                <View testID={`session-slot-${slot.id}-skipped`} style={styles.skippedRow}>
                  <SessionIcon name="skip" color={c.faint} size={16} />
                  <Text style={styles.skippedText} numberOfLines={1}>
                    {slot.exerciseName}
                  </Text>
                  <Text style={styles.skippedTag}>Skipped</Text>
                </View>
                <ActionPill
                  testID={`session-slot-${slot.id}-skip`}
                  icon="undo"
                  label="Unskip"
                  onPress={() => handleSkip(slot.id)}
                />
              </View>
            ) : (
              <Animated.View
                key={slot.exerciseId}
                entering={reduced ? undefined : FadeIn.duration(320)}
                style={[s.card, label !== null && styles.supersetCard, upNextSlotId === slot.id && styles.upNextCard]}
                testID={upNextSlotId === slot.id ? `session-slot-${slot.id}-up-next` : undefined}
              >
                <SetLogger
                  exerciseId={slot.exerciseId}
                  exerciseName={slot.exerciseName}
                  eyebrow={`${upNextSlotId === slot.id ? 'Up next · ' : ''}${label ? `Superset ${label} · ` : ''}Exercise ${index + 1} of ${slots.length}`}
                  superset={label && partner ? { label, partnerName: partner.exerciseName } : undefined}
                  loggedSets={slot.loggedSets}
                  onLogSet={(input) => handleLogSet(slot.id, input)}
                  onRetrySet={handleRetrySet}
                  onDeleteSet={(id) => void handleDeleteSet(slot.id, id)}
                  previousSet={slot.previousSet ?? undefined}
                  rest={rest}
                  headerAccessory={
                    <>
                      <View style={styles.actionBar}>
                        <ActionPill
                          testID={`session-slot-${slot.id}-substitute-toggle`}
                          icon="swap"
                          label="Swap"
                          accent
                          onPress={() => toggleSubstituteOptions(slot.id)}
                          accessibilityLabel={`Swap ${slot.exerciseName} for another exercise`}
                          accessibilityState={{ expanded: slot.showSubstituteOptions }}
                        />
                        <ActionPill
                          testID={`session-slot-${slot.id}-demo-toggle`}
                          icon={hiddenDemoSlotIds.has(slot.id) ? 'eye' : 'eye-off'}
                          label={hiddenDemoSlotIds.has(slot.id) ? 'Show demo' : 'Hide demo'}
                          onPress={() => toggleDemo(slot.id)}
                          accessibilityLabel={`${hiddenDemoSlotIds.has(slot.id) ? 'Show' : 'Hide'} how to do ${slot.exerciseName}`}
                          accessibilityState={{ expanded: !hiddenDemoSlotIds.has(slot.id) }}
                        />
                        <ActionPill
                          testID={`session-slot-${slot.id}-skip`}
                          icon="skip"
                          label="Skip"
                          onPress={() => handleSkip(slot.id)}
                        />
                      </View>
                      {hiddenDemoSlotIds.has(slot.id) ? null : (
                        <ExerciseDemoPanel
                          exerciseName={slot.exerciseName}
                          muscles={musclesForExercise(slot.exerciseId)}
                          testID={`session-slot-${slot.id}-demo`}
                          variant="dark"
                        />
                      )}
                    </>
                  }
                  target={
                    slot.targetSets > 0
                      ? {
                          sets: slot.targetSets,
                          repsMin: slot.targetRepsMin,
                          repsMax: slot.targetRepsMax,
                          weightKg: slot.targetWeightKg,
                          rir: slot.rir ?? null,
                        }
                      : undefined
                  }
                />
              </Animated.View>
            )}
          </Animated.View>
          );
        })}

        <PressableScale
          testID="session-add-exercise-toggle"
          style={styles.addCard}
          onPress={() => setShowAddExercise((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ expanded: showAddExercise }}
        >
          <View style={styles.addIcon}>
            <SessionIcon name={showAddExercise ? 'close' : 'plus'} color={c.accent} size={18} />
          </View>
          <Text style={styles.addText}>{showAddExercise ? 'Close' : 'Add exercise'}</Text>
        </PressableScale>
        {showAddExercise ? (
          <Animated.View entering={reduced ? undefined : FadeIn.duration(200)} testID="session-add-exercise-options" style={s.card}>
            <ExercisePicker
              exercises={addableExercises}
              onSelect={handleAddExercise}
              testIDPrefix="session-add-exercise"
              autoFocus
              variant="dark"
            />
          </Animated.View>
        ) : null}

        {slots.some((slot) => !slot.skipped && !hiddenDemoSlotIds.has(slot.id)) ? <DemoModelCredit variant="dark" /> : null}
      </ScrollView>

      <View style={styles.footer} pointerEvents="box-none">
        <LinearGradient colors={['rgba(11,13,16,0)', 'rgba(11,13,16,0.92)', c.bg]} style={StyleSheet.absoluteFill} pointerEvents="none" />
        <View style={styles.footerInner}>
          {confirmingIncomplete ? (
            <Animated.View
              entering={reduced ? undefined : FadeIn.duration(200)}
              testID="session-complete-warning"
              style={styles.warningBox}
              accessibilityRole="alert"
            >
              <Text style={styles.warningText}>
                {untouchedSlots.length === 1
                  ? `${untouchedSlots[0].exerciseName} has no sets logged.`
                  : `${untouchedSlots.length} exercises have no sets logged.`}{' '}
                Skip them or log sets first, or complete anyway and they will count as missed.
              </Text>
              <View style={styles.warningActions}>
                <ActionPill testID="session-complete-keep-training" label="Keep training" onPress={() => setConfirmingIncomplete(false)} />
                <ActionPill testID="session-complete-confirm" label="Complete anyway" warn onPress={handleCompleteSession} />
              </View>
            </Animated.View>
          ) : null}
          <SessionButton
            testID="session-complete-button"
            label={completing ? 'Completing…' : 'Complete session'}
            disabled={completing}
            onPress={handleCompletePress}
            haptic="impact"
            icon={<SessionIcon name="flag" color={c.accentInk} size={18} />}
          />
        </View>
      </View>

      <SubstituteSheet
        visible={substituteSlot !== null}
        slotId={substituteSlot?.id ?? ''}
        exerciseName={substituteSlot?.exerciseName ?? ''}
        candidates={substituteSlot ? substituteOptionsFor(substituteSlot) : []}
        onSelect={(candidate) => substituteSlot && handleSubstitute(substituteSlot.id, candidate)}
        onClose={() => substituteSlot && toggleSubstituteOptions(substituteSlot.id)}
      />
    </View>
  );
}

function formatElapsed(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const sec = totalSeconds % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(sec).padStart(2, '0')}`;
}

/** Elapsed time since the session started; ticks on its own so the screen doesn't re-render every second. */
function ElapsedTime({ startedAt }: { startedAt: string | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  const started = startedAt ? Date.parse(startedAt) : NaN;
  const seconds = Number.isFinite(started) ? Math.max(0, Math.floor((now - started) / 1000)) : 0;
  return (
    <Text testID="session-elapsed" style={styles.elapsed}>
      {formatElapsed(seconds)}
    </Text>
  );
}

function SessionHeader({
  name,
  startedAt,
  loggedSets,
  targetSets,
  exerciseCount,
}: {
  name: string;
  startedAt: string | null;
  loggedSets: number;
  targetSets: number;
  exerciseCount: number;
}) {
  const fraction = targetSets > 0 ? Math.min(1, loggedSets / targetSets) : 0;
  return (
    <View testID="session-header" style={styles.header}>
      <LinearGradient colors={['rgba(198,255,61,0.10)', 'rgba(198,255,61,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={styles.headerTop}>
        <View style={styles.liveBadge}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>Live</Text>
        </View>
        <ElapsedTime startedAt={startedAt} />
      </View>
      <Text style={styles.headerTitle} numberOfLines={2}>
        {name}
      </Text>
      <View style={styles.headerStats}>
        <Text style={styles.headerStat}>
          <Text style={styles.headerStatValue}>{loggedSets}</Text>
          {targetSets > 0 ? `/${targetSets}` : ''} sets
        </Text>
        <Text style={styles.headerStat}>
          <Text style={styles.headerStatValue}>{exerciseCount}</Text> exercises
        </Text>
      </View>
      {targetSets > 0 ? (
        <View
          style={styles.progressTrack}
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: targetSets, now: loggedSets }}
        >
          <View style={[styles.progressFill, { width: `${fraction * 100}%` }]} />
        </View>
      ) : null}
    </View>
  );
}

function ActionPill({
  testID,
  icon,
  label,
  onPress,
  accent = false,
  warn = false,
  accessibilityLabel,
  accessibilityState,
}: {
  testID: string;
  icon?: SessionIconName;
  label: string;
  onPress: () => void;
  accent?: boolean;
  warn?: boolean;
  accessibilityLabel?: string;
  accessibilityState?: { expanded?: boolean };
}) {
  const color = accent ? c.accent : warn ? c.warn : c.text;
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
      hitSlop={4}
      style={[s.pill, accent && styles.pillAccent, warn && styles.pillWarn]}
    >
      {icon ? <SessionIcon name={icon} color={color} size={15} /> : null}
      <Text style={[s.pillText, { color }]}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: c.muted, fontSize: 14, fontWeight: '600' },
  header: {
    borderRadius: 24,
    padding: 18,
    marginBottom: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.bgRaised,
  },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: c.accentDim,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: c.accent },
  liveText: { color: c.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  elapsed: { color: c.text, fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  headerTitle: { color: c.text, fontSize: 26, fontWeight: '900', marginTop: 12, letterSpacing: -0.3 },
  headerStats: { flexDirection: 'row', gap: 16, marginTop: 6 },
  headerStat: { color: c.muted, fontSize: 13, fontWeight: '600' },
  headerStatValue: { color: c.text, fontWeight: '800' },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.08)', marginTop: 14, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3, backgroundColor: c.accent },
  errorBox: { backgroundColor: c.dangerDim, borderRadius: 14, padding: 12, marginBottom: 14, borderWidth: 1, borderColor: 'rgba(255,92,92,0.3)' },
  errorText: { color: c.danger, fontWeight: '600' },
  supersetCard: { borderLeftWidth: 3, borderLeftColor: c.accent },
  upNextCard: { borderColor: c.accent, borderWidth: 1.5 },
  skippedCard: { opacity: 0.6, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  skippedRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  skippedText: { color: c.muted, fontSize: 15, fontWeight: '700', textDecorationLine: 'line-through', flexShrink: 1 },
  skippedTag: { color: c.faint, fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1 },
  actionBar: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  pillAccent: { backgroundColor: c.accentDim, borderColor: 'rgba(198,255,61,0.3)' },
  pillWarn: { backgroundColor: c.warnDim, borderColor: 'rgba(255,181,71,0.3)' },
  addCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: 20,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(198,255,61,0.35)',
    paddingVertical: 18,
    marginBottom: 14,
  },
  addIcon: { width: 30, height: 30, borderRadius: 15, backgroundColor: c.accentDim, alignItems: 'center', justifyContent: 'center' },
  addText: { color: c.accent, fontSize: 15, fontWeight: '800' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 28 },
  footerInner: { paddingHorizontal: 16, paddingBottom: 16, width: '100%', maxWidth: 720, alignSelf: 'center', gap: 10 },
  warningBox: { backgroundColor: '#2a2110', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: 'rgba(255,181,71,0.35)' },
  warningText: { color: '#ffd9a0', marginBottom: 10, lineHeight: 19 },
  warningActions: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
});
