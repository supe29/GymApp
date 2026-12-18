import {
  completeWorkoutSession,
  createPersonalRecord,
  getExercisesWithTags,
  getProfile,
  getSetLogsForExercises,
  getSetLogsForSession,
  getUserEquipmentIds,
  listEquipmentItems,
  startWorkoutSession,
  type GymSupabaseClient,
} from 'api-client';
import {
  deriveNewPersonalRecords,
  filterByEquipmentSubset,
  restBetweenSets,
  type ExerciseWithTags,
  type FitnessLevel,
  type Goal,
  type SessionAiFacts,
  type SessionSummary as SessionSummaryData,
  type UnitPreference,
} from 'core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import ExerciseDemoPanel, { DemoModelCredit } from '../../components/ExerciseDemoPanel';
import ExercisePicker from '../../components/ExercisePicker';
import { getSupabaseClient } from '../../lib/supabaseClient';
import NewPersonalRecordCard from '../progress/NewPersonalRecordCard';
import { createOfflineQueue, generateLocalId, type OfflineQueueHandle } from './offlineQueue';
import SetLogger, { type LoggedSetDisplay } from './SetLogger';
import CampaignRewardCard from '../campaign/CampaignRewardCard';
import { awardCampaignForSession, type CampaignSessionReward } from '../campaign/campaignData';
import { buildSummaryForSession } from './buildSummaryForSession';
import SessionButton from './SessionButton';
import SessionIcon from './SessionIcon';
import SessionSummary from './SessionSummary';
import { sessionColors as c, sessionStyles as s } from './sessionTheme';
import { notifyAvatarDataChanged } from '../avatar-world/avatarSettings';

export interface FreeformSessionScreenProps {
  client?: GymSupabaseClient;
  userId: string;
  onSessionCompleted?: () => void;
}

interface FreeformSlot {
  exerciseId: string;
  exerciseName: string;
  nextSetIndex: number;
  loggedSets: LoggedSetDisplay[];
}

interface NewPrCardState {
  exerciseId: string;
  exerciseName: string;
  repCount: number;
  weightKg: number;
  estimatedOneRm: number;
}

/**
 * FR-5.2/FR-5.4/UX-4/NFR-3/AC-8: a freeform workout session — no plan
 * attachment (spec.md Flow 2.3). The user adds exercises one at a time
 * and logs sets exactly as in the plan-attached flow (SetLogger,
 * per-exercise rest countdown, the offline-sync queue), but there is no prescribed
 * structure to pre-fill, skip, or substitute against.
 */
export default function FreeformSessionScreen({
  client = getSupabaseClient(),
  userId,
  onSessionCompleted,
}: FreeformSessionScreenProps) {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [workoutSessionId, setWorkoutSessionId] = useState<string | null>(null);
  const [slots, setSlots] = useState<FreeformSlot[]>([]);
  const [exerciseLibrary, setExerciseLibrary] = useState<ExerciseWithTags[]>([]);
  const [availableEquipmentKeys, setAvailableEquipmentKeys] = useState<string[]>([]);
  const [showAddExercise, setShowAddExercise] = useState(false);
  // Stable per-exercise objects, so each demo figure isn't handed a new muscles prop on every render.
  const musclesByExerciseId = useMemo(
    () =>
      new Map(
        exerciseLibrary.map((e) => [e.id, { primary: e.primaryMuscleKeys, secondary: e.secondaryMuscleKeys }] as const),
      ),
    [exerciseLibrary],
  );
  const [completing, setCompleting] = useState(false);
  const [newPrCards, setNewPrCards] = useState<NewPrCardState[]>([]);
  const [campaignReward, setCampaignReward] = useState<CampaignSessionReward | null>(null);
  const [unitPreference, setUnitPreference] = useState<UnitPreference>('metric');
  const [profileGoal, setProfileGoal] = useState<{ goal: Goal; fitnessLevel: FitnessLevel } | null>(null);
  // FR-5.4: each exercise's rest between sets, from the user's goal and the exercise's mechanic.
  const restByExerciseId = useMemo(
    () => new Map(exerciseLibrary.map((e) => [e.id, restBetweenSets(profileGoal?.goal, e.mechanic)] as const)),
    [exerciseLibrary, profileGoal],
  );
  const [startedAt, setStartedAt] = useState<string | null>(null);
  const [completedSummary, setCompletedSummary] = useState<{ summary: SessionSummaryData; aiFacts: SessionAiFacts } | null>(null);
  const queueRef = useRef<OfflineQueueHandle | null>(null);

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
      const [sessionResult, equipmentIdsResult, equipmentItemsResult, exercisesResult, profileResult] = await Promise.all([
        startWorkoutSession(client, userId),
        getUserEquipmentIds(client, userId),
        listEquipmentItems(client),
        getExercisesWithTags(client),
        getProfile(client, userId),
      ]);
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
      setStartedAt(sessionResult.data.startedAt || null);

      setExerciseLibrary(exercisesResult.data ?? []);
      const equipmentIds = new Set(equipmentIdsResult.data ?? []);
      const keys = (equipmentItemsResult.data ?? [])
        .filter((item) => equipmentIds.has(item.id))
        .map((item) => item.key);
      setAvailableEquipmentKeys(keys);
      setLoaded(true);
    }
    load();
  }, [client, userId]);

  function handleAddExercise(exercise: ExerciseWithTags) {
    setSlots((prev) => [
      ...prev,
      { exerciseId: exercise.id, exerciseName: exercise.name, nextSetIndex: 1, loggedSets: [] },
    ]);
    setShowAddExercise(false);
  }

  function handleLogSet(exerciseId: string, input: { weightKg: number | null; reps: number | null; rpe: number | null }) {
    if (!workoutSessionId || !queueRef.current) return;
    const slot = slots.find((s) => s.exerciseId === exerciseId);
    if (!slot) return;

    const setIndex = slot.nextSetIndex;
    const id = generateLocalId();

    setSlots((prev) =>
      prev.map((s) =>
        s.exerciseId === exerciseId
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
      exerciseId,
      setIndex,
      weightKg: input.weightKg,
      reps: input.reps,
      rpe: input.rpe,
    });
  }

  function handleRetrySet(id: string) {
    queueRef.current?.retryNow(id);
  }

  // FR-5.1: removes a mistakenly logged set right away; if the server
  // delete fails, the set comes back so the user can try again.
  async function handleDeleteSet(exerciseId: string, id: string) {
    const queue = queueRef.current;
    const slot = slots.find((s) => s.exerciseId === exerciseId);
    const removed = slot?.loggedSets.find((s) => s.id === id);
    if (!queue || !removed) return;
    setSlots((prev) =>
      prev.map((s) =>
        s.exerciseId === exerciseId ? { ...s, loggedSets: s.loggedSets.filter((set) => set.id !== id) } : s,
      ),
    );
    const { error: deleteError } = await queue.remove(id);
    if (deleteError) {
      setSlots((prev) =>
        prev.map((s) =>
          s.exerciseId === exerciseId
            ? { ...s, loggedSets: [...s.loggedSets, removed].sort((a, b) => a.setIndex - b.setIndex) }
            : s,
        ),
      );
      setError(`Couldn't delete that set. ${deleteError}`);
    }
  }

  async function handleCompleteSession() {
    if (!workoutSessionId) return;
    setCompleting(true);
    const result = await completeWorkoutSession(client, userId, workoutSessionId);
    if (result.error) {
      setCompleting(false);
      setError(result.error);
      return;
    }
    notifyAvatarDataChanged();

    // FR-8.2/AC-11/NFR-4: unlike Phase 8's progression suggestions (which
    // need a prescription row freeform sessions don't have), PR derivation
    // only needs raw set logs, so it applies here too.
    const logsRes = await getSetLogsForSession(client, userId, workoutSessionId);
    const confirmedLogs = logsRes.data ?? [];
    const touchedExerciseIds = [...new Set(slots.map((slot) => slot.exerciseId))];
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

    // FR-8.4: a summary after every session; freeform has no prescriptions,
    // so no targets or progression, and the next session comes from the plan.
    const built = await buildSummaryForSession({
      client,
      userId,
      sessionName: 'Freeform workout',
      startedAt,
      goal: profileGoal?.goal ?? null,
      fitnessLevel: profileGoal?.fitnessLevel ?? null,
      unitPreference,
      exerciseLibrary,
      exercises: slots.map((slot) => ({
        exerciseId: slot.exerciseId,
        name: slot.exerciseName,
        targetSets: 0,
        targetRepsMin: 0,
        targetRepsMax: null,
        skipped: false,
      })),
      logs: confirmedLogs,
      priorLogs,
      newPrs: prCards.map((pr) => ({ exerciseName: pr.exerciseName, repCount: pr.repCount, weightKg: pr.weightKg })),
      progression: [],
      completedPlannedSessionId: null,
    });

    // FR-10.2: freeform sessions earn only PR Relics in the Campaign.
    const reward = await awardCampaignForSession({
      client,
      userId,
      workoutSessionId,
      plannedSessionId: null,
      exercises: [],
      newPrIds,
    });

    setCompleting(false);
    setNewPrCards(prCards);
    setCampaignReward(reward);
    setCompletedSummary(built);
  }

  function handleDoneReviewingPrs() {
    setNewPrCards([]);
    setCompletedSummary(null);
    onSessionCompleted?.();
  }

  if (!loaded) {
    return (
      <View style={[s.screen, styles.loading]}>
        <ActivityIndicator color={c.accent} />
        <Text testID="freeform-session-loading" style={styles.loadingText}>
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
        onDone={handleDoneReviewingPrs}
        testID="freeform-session-pr-review"
        doneTestID="freeform-session-pr-review-done"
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
      />
    );
  }

  const addedExerciseIds = new Set(slots.map((slot) => slot.exerciseId));
  const addableExercises = filterByEquipmentSubset(exerciseLibrary, availableEquipmentKeys).filter(
    (e) => !addedExerciseIds.has(e.id),
  );

  return (
    <View style={s.screen}>
      <ScrollView style={s.screen} contentContainerStyle={[s.content, styles.content]} testID="freeform-session-screen">
        <View style={styles.header}>
          <Text style={s.eyebrow}>Freeform workout</Text>
          <Text style={styles.headerTitle}>Build as you go</Text>
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text testID="freeform-session-error" style={styles.errorText} accessibilityRole="alert">
              {error}
            </Text>
          </View>
        ) : null}

        {slots.length === 0 ? (
          <Text testID="freeform-session-empty" style={styles.empty}>
            Add an exercise to get started.
          </Text>
        ) : null}

        {slots.map((slot, index) => (
          <View key={slot.exerciseId} style={s.card}>
            <SetLogger
              exerciseId={slot.exerciseId}
              exerciseName={slot.exerciseName}
              eyebrow={`Exercise ${index + 1}`}
              loggedSets={slot.loggedSets}
              onLogSet={(input) => handleLogSet(slot.exerciseId, input)}
              onRetrySet={handleRetrySet}
              onDeleteSet={(id) => void handleDeleteSet(slot.exerciseId, id)}
              rest={restByExerciseId.get(slot.exerciseId) ?? restBetweenSets(profileGoal?.goal, null)}
              headerAccessory={
                <ExerciseDemoPanel
                  exerciseName={slot.exerciseName}
                  muscles={musclesByExerciseId.get(slot.exerciseId) ?? null}
                  testID={`freeform-slot-${slot.exerciseId}-demo`}
                  variant="dark"
                />
              }
            />
          </View>
        ))}

        <SessionButton
          testID="freeform-add-exercise-toggle"
          variant="secondary"
          label={showAddExercise ? 'Close' : 'Add exercise'}
          onPress={() => setShowAddExercise((v) => !v)}
          accessibilityState={{ expanded: showAddExercise }}
          icon={<SessionIcon name={showAddExercise ? 'close' : 'plus'} color={c.accent} size={18} />}
        />
        {showAddExercise ? (
          <View testID="freeform-add-exercise-options" style={[s.card, styles.picker]}>
            <ExercisePicker
              exercises={addableExercises}
              onSelect={handleAddExercise}
              testIDPrefix="freeform-add-exercise"
              autoFocus
              variant="dark"
            />
          </View>
        ) : null}

        <SessionButton
          testID="freeform-complete-button"
          label={completing ? 'Completing…' : 'Complete session'}
          disabled={completing}
          onPress={handleCompleteSession}
          haptic="impact"
          icon={<SessionIcon name="flag" color={c.accentInk} size={18} />}
          style={styles.complete}
        />
        {slots.length > 0 ? <DemoModelCredit variant="dark" /> : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 40 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: c.muted, fontSize: 14, fontWeight: '600' },
  header: { marginBottom: 16, gap: 4 },
  headerTitle: { color: c.text, fontSize: 26, fontWeight: '900', letterSpacing: -0.3 },
  errorBox: { backgroundColor: c.dangerDim, borderRadius: 14, padding: 12, marginBottom: 14 },
  errorText: { color: c.danger, fontWeight: '600' },
  empty: { color: c.muted, marginBottom: 16, fontSize: 14 },
  picker: { marginTop: 12 },
  complete: { marginTop: 16 },
});
