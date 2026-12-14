import { getSessionInsights, type GymSupabaseClient } from 'api-client';
import {
  formatWeight,
  musclesWorkedIntensity,
  type SessionAiFacts,
  type SessionSummary as SessionSummaryData,
  type SummaryText,
  type UnitPreference,
} from 'core';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { BodyModel, type BodyModelHandle } from 'three-model';

import { DemoModelCredit } from '../../components/ExerciseDemoPanel';
import ThreeErrorBoundary from '../../components/ThreeErrorBoundary';
import { haptic } from '../../components/fx/haptics';
import { useMotion } from '../../components/fx/motion';
import { useBodyVariant } from '../profile/BodyVariantContext';
import { colors } from '../../theme/theme';

export interface SessionSummaryProps {
  client: GymSupabaseClient;
  summary: SessionSummaryData;
  aiFacts: SessionAiFacts;
  unitPreference: UnitPreference;
  /** New-PR cards, rendered under "New personal records". */
  prSection?: ReactNode;
  /** How many new PRs this session set; above 0 the 3D body celebrates them after its intro. */
  newPrCount?: number;
  /** Progression suggestion cards (accept/decline), rendered under "Next session". */
  progressionSection?: ReactNode;
  /** FR-10.5: the Campaign reward card, only when the Campaign is on. */
  campaignSection?: ReactNode;
  onDone: () => void;
  testID?: string;
  doneTestID?: string;
}

type AiState = { status: 'loading' } | { status: 'ready'; text: SummaryText } | { status: 'fallback' };

function signedWeight(kg: number, unit: UnitPreference): string {
  return `${kg > 0 ? '+' : '−'}${formatWeight(Math.abs(kg), unit)}`;
}

function Section({ title, children, testID }: { title: string; children: ReactNode; testID?: string }) {
  return (
    <View style={styles.section} testID={testID}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

/**
 * FR-8.4: the summary shown after every completed session. Facts (numbers,
 * exercises, muscles, goal fit, next session) come from core's
 * buildSessionSummary. The explanatory paragraphs come from the
 * session-insights AI function, labelled as AI (AI-4) with a not-medical-
 * advice line (AI-3/SR-5); until it answers, or if it can't, the
 * rule-based wording from the same facts is shown without the AI label.
 */
export default function SessionSummary({
  client,
  summary,
  aiFacts,
  unitPreference,
  prSection,
  newPrCount = 0,
  progressionSection,
  campaignSection,
  onDone,
  testID = 'session-suggestions-review',
  doneTestID = 'session-suggestions-done',
}: SessionSummaryProps) {
  const body = useBodyVariant();
  const { reduced } = useMotion();
  const [ai, setAi] = useState<AiState>({ status: 'loading' });
  const bodyModel = useRef<BodyModelHandle>(null);
  const regionIntensity = useMemo(() => musclesWorkedIntensity(summary.musclesWorked), [summary.musclesWorked]);
  // Under reduced motion there is no fly-around or burst (NFR-5): the PR
  // badge shows straight away instead of after the intro.
  const [celebrated, setCelebrated] = useState(reduced && newPrCount > 0);
  const handleIntroFinished = useCallback(() => {
    if (newPrCount <= 0) return;
    bodyModel.current?.celebrate();
    haptic('success');
    setCelebrated(true);
  }, [newPrCount]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(() => getSessionInsights(client, aiFacts))
      .then((result) => {
        if (!cancelled) setAi(result.data ? { status: 'ready', text: result.data } : { status: 'fallback' });
      })
      .catch(() => {
        if (!cancelled) setAi({ status: 'fallback' });
      });
    return () => {
      cancelled = true;
    };
  }, [client, aiFacts]);

  const text = ai.status === 'ready' ? ai.text : summary.fallbackText;
  const isAi = ai.status === 'ready';
  const { totals } = summary;
  const doneExercises = summary.exercises.filter((ex) => !ex.skipped);
  const skippedExercises = summary.exercises.filter((ex) => ex.skipped);
  const topMuscles = summary.musclesWorked.slice(0, 6);
  const maxWeighted = topMuscles[0]?.weightedSets ?? 1;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} testID={testID}>
      <Text style={styles.kicker}>Session complete</Text>
      <Text testID="session-summary-headline" style={styles.title}>
        {text.headline}
      </Text>

      <View style={styles.statsRow} testID="session-summary-totals">
        <Stat label="Sets" value={String(totals.sets)} />
        <Stat label="Reps" value={String(totals.reps)} />
        {totals.volumeKg > 0 ? <Stat label="Volume" value={formatWeight(totals.volumeKg, unitPreference)} /> : null}
        {summary.durationMinutes !== null ? (
          <Stat label="Time" value={summary.durationMinutes < 1 ? "<1 min" : `${summary.durationMinutes} min`} />
        ) : null}
      </View>
      {totals.volumeChangeKg !== null && totals.volumeChangeKg !== 0 ? (
        <Text testID="session-summary-volume-change" style={[styles.change, totals.volumeChangeKg > 0 ? styles.up : styles.down]}>
          {`${signedWeight(totals.volumeChangeKg, unitPreference)} volume vs last time`}
        </Text>
      ) : null}

      <Section title="What you did" testID="session-summary-exercises">
        <Text style={styles.paragraph}>{text.whatYouDid}</Text>
        {doneExercises.map((ex) => (
          <View key={ex.exerciseId} style={styles.exerciseRow} testID={`session-summary-exercise-${ex.exerciseId}`}>
            <View style={styles.exerciseMain}>
              <Text style={styles.exerciseName}>{ex.name}</Text>
              <Text style={styles.exerciseDetail}>
                {`${ex.setsDone}${ex.targetSets > 0 ? `/${ex.targetSets}` : ''} sets · ${ex.reps.join(', ')} reps${
                  ex.topWeightKg !== null ? ` · top ${formatWeight(ex.topWeightKg, unitPreference)}` : ''
                }`}
              </Text>
            </View>
            <View style={styles.exerciseSide}>
              {ex.targetMet === true ? <Text style={[styles.badge, styles.badgeGood]}>Target met</Text> : null}
              {ex.targetMet === false ? <Text style={[styles.badge, styles.badgeHold]}>Below target</Text> : null}
              {ex.volumeChangeKg !== null && ex.volumeChangeKg !== 0 ? (
                <Text style={[styles.changeSmall, ex.volumeChangeKg > 0 ? styles.up : styles.down]}>
                  {signedWeight(ex.volumeChangeKg, unitPreference)}
                </Text>
              ) : null}
            </View>
          </View>
        ))}
        {skippedExercises.length > 0 ? (
          <Text style={styles.skipped}>{`Skipped: ${skippedExercises.map((ex) => ex.name).join(', ')}`}</Text>
        ) : null}
      </Section>

      {topMuscles.length > 0 ? (
        <Section title="What it worked" testID="session-summary-muscles">
          <View style={styles.body}>
            <ThreeErrorBoundary label="SessionSummary" fallback={() => null}>
              <BodyModel
                ref={bodyModel}
                regionIntensity={regionIntensity}
                variant={body}
                introOrbit={!reduced}
                onIntroFinished={handleIntroFinished}
              />
            </ThreeErrorBoundary>
            {celebrated ? (
              <Animated.View
                entering={reduced ? undefined : ZoomIn.springify()}
                style={styles.prBadge}
                pointerEvents="none"
                testID="session-summary-pr-badge"
              >
                <Text style={styles.prBadgeText}>{`${newPrCount} new PR${newPrCount === 1 ? '' : 's'}`}</Text>
              </Animated.View>
            ) : null}
          </View>
          {topMuscles.map((m) => (
            <View key={m.key} style={styles.muscleRow} testID={`session-summary-muscle-${m.key}`}>
              <Text style={styles.muscleName}>{m.name}</Text>
              <View style={styles.muscleTrack}>
                <View style={[styles.muscleFill, { width: `${(m.weightedSets / maxWeighted) * 100}%` }]} />
              </View>
              <Text style={styles.muscleSets}>{`${m.weightedSets} ${m.weightedSets === 1 ? 'set' : 'sets'}`}</Text>
            </View>
          ))}
          <Text style={styles.paragraph}>{text.bodyImpact}</Text>
        </Section>
      ) : null}

      {prSection ? <Section title="New personal records">{prSection}</Section> : null}

      {campaignSection ? (
        <Section title="Campaign" testID="session-summary-campaign">
          {campaignSection}
        </Section>
      ) : null}

      <Section title="Why this helps your goal" testID="session-summary-goal">
        {ai.status === 'loading' ? (
          <Text testID="session-summary-ai-loading" style={styles.loading}>
            Writing your summary…
          </Text>
        ) : null}
        <Text testID="session-summary-goal-text" style={styles.paragraph}>
          {text.goalImpact}
        </Text>
      </Section>

      <Section title="Next session" testID="session-summary-next">
        <Text testID="session-summary-next-text" style={styles.paragraph}>
          {text.nextSession}
        </Text>
        {progressionSection}
      </Section>

      {isAi ? (
        <View testID="session-summary-ai-label" style={styles.aiLabel}>
          <Text style={styles.aiBadge}>AI-generated</Text>
          <Text style={styles.aiNote}>
            Explanations are written by AI from your logged sets. Numbers and suggestions come from your plan&apos;s rules. Not medical
            advice.
          </Text>
        </View>
      ) : null}

      <Pressable testID={doneTestID} style={styles.button} onPress={onDone} accessibilityRole="button">
        <Text style={styles.buttonText}>Done</Text>
      </Pressable>
      {topMuscles.length > 0 ? <DemoModelCredit /> : null}
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: colors.bg },
  content: { paddingBottom: 40, width: '100%', maxWidth: 720, alignSelf: 'center' },
  kicker: { fontSize: 11, fontWeight: '800', color: colors.accent, textTransform: 'uppercase', letterSpacing: 1.4 },
  title: { fontSize: 28, fontWeight: '900', marginTop: 6, marginBottom: 16, color: colors.text, letterSpacing: -0.4 },
  statsRow: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, borderRadius: 18, paddingVertical: 14, alignItems: 'center', backgroundColor: colors.accentDim, borderWidth: 1, borderColor: 'rgba(198,255,61,0.25)' },
  statValue: { color: colors.text, fontSize: 20, fontWeight: '900', fontVariant: ['tabular-nums'] },
  statLabel: { color: colors.muted, fontSize: 11, marginTop: 4, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  change: { fontSize: 13, fontWeight: '700', marginTop: 10 },
  changeSmall: { fontSize: 12, fontWeight: '700', marginTop: 2 },
  up: { color: colors.success },
  down: { color: colors.warn },
  section: { borderRadius: 20, padding: 16, marginTop: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  sectionTitle: { fontSize: 11, fontWeight: '800', color: colors.muted, textTransform: 'uppercase', letterSpacing: 1.2, marginBottom: 10 },
  paragraph: { fontSize: 14, lineHeight: 21, color: colors.text, marginBottom: 6 },
  loading: { fontSize: 12, color: colors.muted, fontStyle: 'italic', marginBottom: 4 },
  exerciseRow: { flexDirection: 'row', paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  exerciseMain: { flex: 1 },
  exerciseSide: { alignItems: 'flex-end', justifyContent: 'center' },
  exerciseName: { fontSize: 14, fontWeight: '700', color: colors.text },
  exerciseDetail: { fontSize: 12, color: colors.muted, marginTop: 2 },
  badge: { fontSize: 10, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden', textTransform: 'uppercase', letterSpacing: 0.6 },
  badgeGood: { backgroundColor: colors.successDim, color: colors.success },
  badgeHold: { backgroundColor: colors.warnDim, color: colors.warn },
  skipped: { fontSize: 12, color: colors.faint, marginTop: 6 },
  body: { height: 340, marginBottom: 8, borderRadius: 16, overflow: 'hidden', backgroundColor: '#161a20' },
  prBadge: {
    position: 'absolute',
    top: 12,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.accent,
  },
  prBadgeText: { color: colors.accentInk, fontWeight: '900', fontSize: 13, letterSpacing: 0.4, textTransform: 'uppercase' },
  muscleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  muscleName: { width: 100, fontSize: 13, color: colors.text, fontWeight: '600' },
  muscleTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden', marginHorizontal: 8 },
  muscleFill: { height: 8, borderRadius: 4, backgroundColor: '#e0442f' },
  muscleSets: { width: 52, fontSize: 12, color: colors.muted, textAlign: 'right' },
  aiLabel: { marginTop: 14, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(167,139,250,0.35)', backgroundColor: 'rgba(167,139,250,0.1)' },
  aiBadge: { fontSize: 11, fontWeight: '800', color: '#a78bfa', marginBottom: 4 },
  aiNote: { fontSize: 12, color: colors.muted, lineHeight: 17 },
  button: { backgroundColor: colors.accent, borderRadius: 16, height: 56, alignItems: 'center', justifyContent: 'center', marginTop: 20 },
  buttonText: { color: colors.accentInk, fontWeight: '800', fontSize: 16 },
});
