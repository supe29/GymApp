import { formatRest, type RestBetweenSets } from 'core';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { haptic } from '../../components/fx/haptics';
import { useMotion } from '../../components/fx/motion';
import NumberStepper from '../../components/NumberStepper';
import SessionButton from './SessionButton';
import SessionIcon from './SessionIcon';
import { sessionColors as c, sessionStyles as s } from './sessionTheme';

export type SetSyncStatus = 'pending' | 'syncing' | 'synced' | 'failed';

export interface LoggedSetDisplay {
  id: string;
  setIndex: number;
  weightKg: number | null;
  reps: number | null;
  rpe: number | null;
  syncStatus: SetSyncStatus;
}

export interface SetLoggerProps {
  exerciseId: string;
  exerciseName: string;
  loggedSets: LoggedSetDisplay[];
  onLogSet: (input: { weightKg: number | null; reps: number | null; rpe: number | null }) => void;
  onRetrySet?: (id: string) => void;
  /** FR-5.1: deletes a set logged by mistake (after an inline confirm). */
  onDeleteSet?: (id: string) => void;
  /** The plan's prescription for this exercise, when there is one (plan-attached sessions). */
  target?: SetTarget;
  /** The user's most recent set of this exercise from an earlier session. */
  previousSet?: PreviousSet;
  /** Shown under the exercise name and target, above the inputs (the session screen's movement demo). */
  headerAccessory?: ReactNode;
  /** FR-5.4: this exercise's rest between sets; logging a set starts it counting down. */
  rest?: RestBetweenSets;
  /** Small caps line above the name, e.g. "Exercise 2 of 5". */
  eyebrow?: string;
  /** FR-2.10/FR-5.6: set when this exercise alternates with a partner; `rest` is then the superset rest. */
  superset?: SupersetInfo;
}

/**
 * FR-5.4: counts down to `endsAt` (ms since epoch) from the wall clock, so it
 * stays right if the app is backgrounded; vibrates once when the rest is over.
 */
function useRestCountdown(endsAt: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (endsAt === null) return;
    setNow(Date.now());
    const interval = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= endsAt) clearInterval(interval);
    }, 250);
    return () => clearInterval(interval);
  }, [endsAt]);
  const remaining = endsAt === null ? null : Math.max(0, (endsAt - now) / 1000);
  const over = remaining === 0;
  useEffect(() => {
    if (over) Vibration.vibrate(400);
  }, [over]);
  return remaining;
}

export interface PreviousSet {
  weightKg: number | null;
  reps: number | null;
}

export interface SetTarget {
  sets: number;
  repsMin: number;
  repsMax: number | null;
  weightKg: number | null;
  /** FR-2.9: reps in reserve, e.g. "1–2 RIR" (absent on plans that predate it). */
  rir?: string | null;
}

/** FR-2.10: this exercise is half of a superset. */
export interface SupersetInfo {
  /** e.g. "A1". */
  label: string;
  partnerName: string;
}

function formatTarget(target: SetTarget): string {
  const reps = target.repsMax != null && target.repsMax !== target.repsMin ? `${target.repsMin}–${target.repsMax}` : `${target.repsMin}`;
  const weight = target.weightKg != null ? ` @ ${target.weightKg} kg` : '';
  const rir = target.rir ? ` · ${target.rir}` : '';
  return `Target: ${target.sets} × ${reps} reps${weight}${rir}`;
}

const WEIGHT_STEP_KG = 2.5;
const REPS_STEP = 1;
const RPE_STEP = 0.5;

const SYNC_STATUS_COLOR: Record<SetSyncStatus, string> = {
  pending: c.warn,
  syncing: c.warn,
  synced: c.success,
  failed: c.danger,
};

const RING_SIZE = 72;
const RING_STROKE = 6;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/** FR-5.4: the rest countdown as a draining ring (redrawn on each countdown tick). */
function RestRing({ remaining, total }: { remaining: number; total: number }) {
  const fraction = total > 0 ? Math.min(1, Math.max(0, remaining / total)) : 0;
  const center = RING_SIZE / 2;
  return (
    <Svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}>
      <Circle cx={center} cy={center} r={RING_RADIUS} stroke="rgba(255,255,255,0.1)" strokeWidth={RING_STROKE} fill="none" />
      <Circle
        cx={center}
        cy={center}
        r={RING_RADIUS}
        stroke={c.accent}
        strokeWidth={RING_STROKE}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
        strokeDashoffset={RING_CIRCUMFERENCE * (1 - fraction)}
        transform={`rotate(-90 ${center} ${center})`}
      />
    </Svg>
  );
}

const SYNC_STATUS_LABEL: Record<SetSyncStatus, string> = {
  pending: 'Pending sync…',
  syncing: 'Syncing…',
  synced: 'Synced',
  failed: "Couldn't sync",
};

/**
 * FR-5.1/UX-4: logs sets for one exercise within a session, with large
 * +/- steppers whose values can also be typed (one-handed/glanceable gym
 * use, without dozens of taps for a big change). Purely presentational/orchestration — persistence and the
 * offline-sync queue are owned by the parent screen (SessionScreen /
 * FreeformSessionScreen), which supplies the already-logged sets
 * (including their sync status) and receives new entries via onLogSet.
 */
export default function SetLogger({
  exerciseId,
  exerciseName,
  loggedSets,
  onLogSet,
  onRetrySet,
  onDeleteSet,
  target,
  previousSet,
  headerAccessory,
  rest,
  eyebrow,
  superset,
}: SetLoggerProps) {
  const { reduced } = useMotion();
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  // Pre-filled from the prescription (else last time's weight) so a
  // typical set is just "Log set"; values persist after logging, so
  // repeat sets need no re-entry.
  const [weightKg, setWeightKg] = useState<number | null>(target?.weightKg ?? previousSet?.weightKg ?? null);
  const [reps, setReps] = useState<number | null>(target?.repsMin ?? null);
  const [rpe, setRpe] = useState<number | null>(null);

  const [restEndsAt, setRestEndsAt] = useState<number | null>(null);
  const [showRestWhy, setShowRestWhy] = useState(false);
  const restRemaining = useRestCountdown(restEndsAt);
  const setsLogged = loggedSets.length;
  const allTargetSetsDone = target ? setsLogged >= target.sets : false;

  function handleLogSet() {
    onLogSet({ weightKg, reps, rpe });
    haptic('success');
    // No rest to count once the prescribed sets are all done.
    const finished = target ? setsLogged + 1 >= target.sets : false;
    setRestEndsAt(rest && !finished ? Date.now() + rest.seconds * 1000 : null);
  }

  // After a delete: with no sets left there is nothing to rest from, so the
  // timer goes; otherwise the rest restarts from the full duration.
  function handleRestAfterDelete() {
    const remaining = setsLogged - 1;
    setRestEndsAt(rest && remaining > 0 ? Date.now() + rest.seconds * 1000 : null);
  }

  const tap = () => haptic('tap');

  return (
    <View style={styles.container} testID={`set-logger-${exerciseId}`}>
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          {eyebrow ? <Text style={s.eyebrow}>{eyebrow}</Text> : null}
          <Text style={s.title}>{exerciseName}</Text>
        </View>
        {target ? (
          <View
            style={styles.progressBadge}
            accessible
            accessibilityLabel={`${Math.min(setsLogged, target.sets)} of ${target.sets} sets done`}
          >
            <Text style={[styles.progressBig, allTargetSetsDone && { color: c.accent }]}>{Math.min(setsLogged, target.sets)}</Text>
            <Text style={styles.progressSmall}>/{target.sets}</Text>
          </View>
        ) : null}
      </View>

      {target ? (
        <>
          <Text testID={`set-logger-${exerciseId}-target`} style={styles.targetText}>
            {formatTarget(target)}
            {' · '}
            {Math.min(loggedSets.length, target.sets)}/{target.sets} sets done
          </Text>
          <View style={styles.setDots}>
            {Array.from({ length: target.sets }, (_, i) => (
              <View key={i} style={[styles.setDot, i < setsLogged && styles.setDotDone]} />
            ))}
          </View>
        </>
      ) : null}

      {previousSet?.weightKg != null || rest || superset ? (
        <View style={styles.chipRow}>
          {superset ? (
            <View style={[s.chip, styles.supersetChip]}>
              <SessionIcon name="swap" color={c.accent} size={13} />
              <Text testID={`set-logger-${exerciseId}-superset`} style={[s.chipText, styles.supersetChipText]}>
                {`${superset.label} · Superset with ${superset.partnerName}`}
              </Text>
            </View>
          ) : null}
          {previousSet?.weightKg != null ? (
            <View style={s.chip}>
              <SessionIcon name="undo" color={c.muted} size={13} />
              <Text testID={`set-logger-${exerciseId}-previous`} style={s.chipText}>
                Last time: {previousSet.weightKg} kg × {previousSet.reps ?? '-'}
              </Text>
            </View>
          ) : null}
          {rest ? (
            <View style={s.chip}>
              <SessionIcon name="clock" color={c.muted} size={13} />
              <Text testID={`set-logger-${exerciseId}-rest`} style={s.chipText}>
                {superset
                  ? `Rest ${formatRest(rest.seconds)}, then ${superset.partnerName}`
                  : `Rest ${formatRest(rest.seconds)} between sets`}
              </Text>
              <Pressable
                testID={`set-logger-${exerciseId}-rest-why-toggle`}
                onPress={() => setShowRestWhy((v) => !v)}
                accessibilityRole="button"
                accessibilityLabel={`Why rest ${formatRest(rest.seconds)} on ${exerciseName}?`}
                accessibilityState={{ expanded: showRestWhy }}
                hitSlop={8}
              >
                <Text style={styles.whyLink}>Why?</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}
      {rest && showRestWhy ? (
        <Animated.Text
          entering={reduced ? undefined : FadeIn.duration(200)}
          testID={`set-logger-${exerciseId}-rest-why`}
          style={styles.whyText}
        >
          {rest.reason}
        </Animated.Text>
      ) : null}

      {headerAccessory ? <View style={styles.accessory}>{headerAccessory}</View> : null}

      {loggedSets.length > 0 ? (
        <View style={styles.loggedList}>
          {loggedSets.map((set, position) => (
            <Animated.View
              key={set.id}
              entering={reduced ? undefined : FadeInDown.duration(260)}
              layout={reduced ? undefined : LinearTransition.duration(200)}
              testID={`set-logger-${exerciseId}-set-${set.setIndex}`}
              style={[styles.loggedRow, position > 0 && styles.loggedRowDivider]}
            >
              {/* Numbered by position, so deleting a set leaves no gap (set_index stays unique in the DB). */}
              <View style={styles.setNumber}>
                <Text style={styles.setNumberText}>{position + 1}</Text>
              </View>
              <View style={styles.loggedMain}>
                <Text testID={`set-logger-${exerciseId}-set-${set.setIndex}-label`} style={styles.loggedText}>
                  {`${set.weightKg ?? '-'} kg × ${set.reps ?? '-'}`}
                  {set.rpe != null ? <Text style={styles.rpeText}>{`  RPE ${set.rpe}`}</Text> : null}
                </Text>
                <View style={styles.statusRow}>
                  <View style={[styles.statusDot, { backgroundColor: SYNC_STATUS_COLOR[set.syncStatus] }]} />
                  <Text
                    testID={`set-logger-${exerciseId}-set-${set.setIndex}-status`}
                    style={[styles.statusText, set.syncStatus === 'failed' && styles.statusFailed]}
                  >
                    {SYNC_STATUS_LABEL[set.syncStatus]}
                  </Text>
                </View>
              </View>
              {set.syncStatus === 'failed' && onRetrySet ? (
                <Pressable
                  testID={`set-logger-${exerciseId}-set-${set.setIndex}-retry`}
                  onPress={() => onRetrySet(set.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Retry syncing set ${position + 1}`}
                  style={styles.iconPill}
                  hitSlop={6}
                >
                  <SessionIcon name="retry" color={c.text} size={14} />
                  <Text style={styles.iconPillText}>Retry</Text>
                </Pressable>
              ) : null}
              {onDeleteSet ? (
                confirmingDeleteId === set.id ? (
                  <View style={styles.deleteConfirmRow}>
                    <Pressable
                      testID={`set-logger-${exerciseId}-set-${set.setIndex}-delete-confirm`}
                      onPress={() => {
                        setConfirmingDeleteId(null);
                        onDeleteSet(set.id);
                        handleRestAfterDelete();
                        haptic('warning');
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Confirm delete set ${position + 1}`}
                      hitSlop={8}
                      style={[styles.iconPill, styles.dangerPill]}
                    >
                      <Text style={[styles.iconPillText, { color: c.danger }]}>Delete set</Text>
                    </Pressable>
                    <Pressable
                      testID={`set-logger-${exerciseId}-set-${set.setIndex}-delete-cancel`}
                      onPress={() => setConfirmingDeleteId(null)}
                      accessibilityRole="button"
                      hitSlop={8}
                      style={styles.iconPill}
                    >
                      <Text style={styles.iconPillText}>Cancel</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                    testID={`set-logger-${exerciseId}-set-${set.setIndex}-delete`}
                    onPress={() => setConfirmingDeleteId(set.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete set ${position + 1} of ${exerciseName}`}
                    hitSlop={8}
                    style={styles.trashButton}
                  >
                    <SessionIcon name="trash" color={c.muted} size={16} />
                  </Pressable>
                )
              ) : null}
            </Animated.View>
          ))}
        </View>
      ) : null}

      {restRemaining !== null && !allTargetSetsDone ? (
        restRemaining > 0 ? (
          <Animated.View
            entering={reduced ? undefined : FadeIn.duration(220)}
            testID={`set-logger-${exerciseId}-rest-countdown`}
            style={styles.restBox}
            accessibilityLiveRegion="polite"
          >
            <View style={styles.ringWrap}>
              <RestRing remaining={restRemaining} total={rest?.seconds ?? restRemaining} />
              <View style={styles.ringCenter}>
                <SessionIcon name="clock" color={c.accent} size={18} />
              </View>
            </View>
            <View style={styles.restTextCol}>
              <Text style={s.eyebrow}>Resting</Text>
              <Text testID={`set-logger-${exerciseId}-rest-remaining`} style={styles.restTime}>
                {formatRest(restRemaining)}
              </Text>
            </View>
            <Pressable
              testID={`set-logger-${exerciseId}-rest-skip`}
              onPress={() => setRestEndsAt(null)}
              accessibilityRole="button"
              accessibilityLabel="Skip rest"
              style={styles.iconPill}
              hitSlop={6}
            >
              <SessionIcon name="skip" color={c.text} size={14} />
              <Text style={styles.iconPillText}>Skip</Text>
            </Pressable>
          </Animated.View>
        ) : (
          <Animated.View entering={reduced ? undefined : FadeIn.duration(220)} style={[styles.restBox, styles.restOverBox]}>
            <SessionIcon name="check" color={c.success} size={20} />
            <View testID={`set-logger-${exerciseId}-rest-over`} accessibilityLiveRegion="polite">
              <Text style={styles.restOverText}>{`Rest over. Ready for set ${setsLogged + 1}.`}</Text>
            </View>
          </Animated.View>
        )
      ) : null}

      <View style={styles.inputPanel}>
        <View style={styles.stepperRow}>
          <View>
            <Text style={styles.stepperLabel}>Weight</Text>
            <Text style={styles.stepperUnit}>kg</Text>
          </View>
          <NumberStepper
            testID={`set-logger-${exerciseId}-weight`}
            label="weight"
            value={weightKg}
            onChange={setWeightKg}
            step={WEIGHT_STEP_KG}
            variant="dark"
            onStep={tap}
          />
        </View>

        <View style={[styles.stepperRow, styles.stepperDivider]}>
          <Text style={styles.stepperLabel}>Reps</Text>
          <NumberStepper
            testID={`set-logger-${exerciseId}-reps`}
            label="reps"
            value={reps}
            onChange={(v) => setReps(v == null ? null : Math.round(v))}
            step={REPS_STEP}
            variant="dark"
            onStep={tap}
          />
        </View>

        <View style={[styles.stepperRow, styles.stepperDivider]}>
          <View>
            <Text style={styles.stepperLabel}>RPE</Text>
            <Text style={styles.stepperUnit}>optional</Text>
          </View>
          <NumberStepper
            testID={`set-logger-${exerciseId}-rpe`}
            label="RPE"
            value={rpe}
            onChange={setRpe}
            step={RPE_STEP}
            min={RPE_STEP}
            max={10}
            clearable
            placeholder="-"
            variant="dark"
            onStep={tap}
          />
        </View>
      </View>

      <SessionButton
        testID={`set-logger-${exerciseId}-log-button`}
        label={`Log set ${setsLogged + 1}`}
        onPress={handleLogSet}
        haptic={null}
        icon={<SessionIcon name="check" color={c.accentInk} size={18} />}
        style={styles.logButton}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {},
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  supersetChip: { backgroundColor: c.accentDim },
  supersetChipText: { color: c.accent, fontWeight: '800' },
  headerText: { flex: 1, gap: 4 },
  progressBadge: { flexDirection: 'row', alignItems: 'baseline' },
  progressBig: { color: c.text, fontSize: 30, fontWeight: '800', fontVariant: ['tabular-nums'] },
  progressSmall: { color: c.muted, fontSize: 16, fontWeight: '700' },
  targetText: { fontSize: 13, color: c.muted, marginTop: 6 },
  setDots: { flexDirection: 'row', gap: 6, marginTop: 10 },
  setDot: { flex: 1, maxWidth: 48, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.1)' },
  setDotDone: { backgroundColor: c.accent },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  whyLink: { fontSize: 12, color: c.accent, fontWeight: '700' },
  whyText: { fontSize: 12, color: c.muted, marginTop: 8, lineHeight: 17 },
  accessory: { marginTop: 14 },
  loggedList: { marginTop: 14, backgroundColor: 'rgba(0,0,0,0.25)', borderRadius: 16, paddingHorizontal: 12 },
  loggedRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 10 },
  loggedRowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  setNumber: { width: 30, height: 30, borderRadius: 15, backgroundColor: c.accentDim, alignItems: 'center', justifyContent: 'center' },
  setNumberText: { color: c.accent, fontWeight: '800', fontSize: 13 },
  loggedMain: { flex: 1, gap: 2 },
  loggedText: { fontSize: 16, color: c.text, fontWeight: '700', fontVariant: ['tabular-nums'] },
  rpeText: { fontSize: 12, color: c.muted, fontWeight: '700' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 11, color: c.muted },
  statusFailed: { color: c.danger, fontWeight: '700' },
  iconPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: c.cardStrong,
  },
  iconPillText: { color: c.text, fontSize: 12, fontWeight: '700' },
  dangerPill: { backgroundColor: c.dangerDim },
  trashButton: { padding: 6, borderRadius: 999 },
  deleteConfirmRow: { flexDirection: 'row', gap: 6 },
  inputPanel: { marginTop: 14, backgroundColor: 'rgba(0,0,0,0.25)', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 4 },
  stepperRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
  stepperDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  stepperLabel: { fontSize: 15, fontWeight: '700', color: c.text },
  stepperUnit: { fontSize: 11, color: c.muted, marginTop: 1 },
  logButton: { marginTop: 14 },
  restBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: 'rgba(198,255,61,0.06)',
    borderColor: 'rgba(198,255,61,0.22)',
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    marginTop: 14,
  },
  ringWrap: { width: RING_SIZE, height: RING_SIZE },
  ringCenter: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  restTextCol: { flex: 1, gap: 2 },
  restTime: { color: c.text, fontSize: 34, fontWeight: '800', fontVariant: ['tabular-nums'] },
  restOverBox: { backgroundColor: c.successDim, borderColor: 'rgba(52,211,153,0.3)' },
  restOverText: { color: c.success, fontSize: 15, fontWeight: '800' },
});
