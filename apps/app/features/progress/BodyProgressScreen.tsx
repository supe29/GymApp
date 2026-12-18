import type { GymSupabaseClient } from 'api-client';
import { localDateString, type MuscleCoverage } from 'core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BodyModel, type BodyModelHandle, type ModelSide } from 'three-model';

import { DemoModelCredit } from '../../components/ExerciseDemoPanel';
import ThreeErrorBoundary from '../../components/ThreeErrorBoundary';
import { useBodyVariant } from '../profile/BodyVariantContext';
import {
  addLocalDays,
  loadDayCoverage,
  loadWeekCoverage,
  parseLocalDate,
  weekStartOf,
  type DayCoverageData,
  type WeekCoverageData,
  type WeekDaySummary,
} from './bodyProgressData';
import { colors } from '../../theme/theme';
import { useCollapseAvatarWorldOnScroll } from '../avatar-world/pauseStore';

export interface BodyProgressScreenProps {
  client: GymSupabaseClient;
  userId: string;
  /** Injected for tests; defaults to the real clock. */
  now?: () => Date;
  /** Bumped by the navigator on focus, to reload after a workout. */
  refreshToken?: number;
}

function formatSets(value: number): string {
  return `${Number.isInteger(value) ? value : value.toFixed(1)}`;
}

/**
 * Text of each muscle's callout on the 3D model, in the list's order
 * (unfinished planned muscles first, which win when the columns are full):
 * the muscle's name with its percent done ("✓" once done) for a planned
 * muscle, or its set count for extra work.
 */
export function modelLabelsFor(muscles: readonly MuscleCoverage[]): Record<string, string> {
  const labels: Record<string, string> = {};
  for (const m of muscles) {
    if (m.percent !== null) labels[m.key] = `${m.name} ${m.percent >= 100 ? '✓' : `${m.percent}%`}`;
    else if (m.doneSets > 0) labels[m.key] = `${m.name} ${formatSets(m.doneSets)} ${m.doneSets === 1 ? 'set' : 'sets'}`;
  }
  return labels;
}

function dayLabel(date: string, today: string): string {
  if (date === today) return 'Today';
  if (date === addLocalDays(today, -1)) return 'Yesterday';
  return parseLocalDate(date).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

function weekLabel(weekStart: string, todayWeekStart: string): string {
  if (weekStart === todayWeekStart) return 'This week';
  if (weekStart === addLocalDays(todayWeekStart, -7)) return 'Last week';
  const fmt = (d: string) => parseLocalDate(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  return `${fmt(weekStart)} – ${fmt(addLocalDays(weekStart, 6))}`;
}

type Mode = 'day' | 'week';
type Loaded = { mode: 'day'; data: DayCoverageData } | { mode: 'week'; data: WeekCoverageData };

/**
 * FR-8.5/AC-20: for one day, how much of the work planned for each muscle
 * has been done and what is left, shown on the 3D body as a heatmap and as
 * a list (the list is also the non-visual fallback, UX-5 style). Every
 * number comes from core's buildDayMuscleCoverage (AI-1).
 *
 * FR-8.6: a Week mode shows the same view for a Monday-to-Sunday week
 * (the sum of each day's target against everything logged that week),
 * plus a strip of each day's percent that opens that day.
 */
export default function BodyProgressScreen({ client, userId, now = () => new Date(), refreshToken = 0 }: BodyProgressScreenProps) {
  const collapseWorldOnScroll = useCollapseAvatarWorldOnScroll();
  const body = useBodyVariant();
  const today = localDateString(now());
  const todayWeekStart = weekStartOf(today);
  const [mode, setMode] = useState<Mode>('day');
  const [date, setDate] = useState(today);
  const weekStart = weekStartOf(date);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [side, setSide] = useState<ModelSide>('front');
  const modelRef = useRef<BodyModelHandle>(null);

  // Only the latest request may update state, so a slow earlier load can't overwrite it.
  const requestRef = useRef(0);
  const load = useCallback(async () => {
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const next: Loaded =
        mode === 'week'
          ? { mode, data: await loadWeekCoverage({ client, userId, weekStart, today }) }
          : { mode, data: await loadDayCoverage({ client, userId, date }) };
      if (request === requestRef.current) setLoaded(next);
    } catch (e) {
      if (request === requestRef.current) {
        setError(e instanceof Error ? e.message : mode === 'week' ? 'Could not load this week.' : 'Could not load this day.');
      }
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, [client, userId, mode, date, weekStart, today]);

  useEffect(() => {
    load();
  }, [load, refreshToken]);

  function toggleSide() {
    const next: ModelSide = side === 'front' ? 'back' : 'front';
    setSide(next);
    modelRef.current?.showSide(next);
  }

  const isWeek = mode === 'week';
  const dayData = loaded?.mode === 'day' && !isWeek && loaded.data.date === date ? loaded.data : null;
  const weekData = loaded?.mode === 'week' && isWeek && loaded.data.weekStart === weekStart ? loaded.data : null;
  const coverage = (isWeek ? weekData?.coverage : dayData?.coverage) ?? null;
  const hasPlan = coverage !== null && coverage.overallPercent !== null;
  const modelLabels = useMemo(() => (coverage ? modelLabelsFor(coverage.muscles) : null), [coverage]);
  const label = isWeek ? weekLabel(weekStart, todayWeekStart) : dayLabel(date, today);
  const atLatest = isWeek ? weekStart >= todayWeekStart : date >= today;

  let headline: string;
  if (!coverage) headline = '';
  else if (isWeek) {
    const isThisWeek = weekStart === todayWeekStart;
    if (hasPlan) headline = `${coverage.overallPercent}% of ${isThisWeek ? "this week's" : "the week's"} planned work done`;
    else if (coverage.muscles.length > 0) headline = 'Nothing planned this week. Here is what you did.';
    else headline = isThisWeek ? 'Nothing planned this week.' : 'Nothing planned or logged this week.';
  } else if (hasPlan) headline = `${coverage.overallPercent}% of ${label === 'Today' ? "today's" : 'the'} planned work done`;
  else if (coverage.muscles.length > 0) headline = 'Rest day. Here is what you did.';
  else headline = date === today ? 'Rest day. Nothing planned today.' : 'Rest day. Nothing planned or logged.';

  const plannedSessionNames = (isWeek ? weekData?.plannedSessionNames : dayData?.plannedSessionNames) ?? [];
  const planLine = isWeek
    ? `${plannedSessionNames.length} planned ${plannedSessionNames.length === 1 ? 'session' : 'sessions'} · ${weekData?.loggedSessionCount ?? 0} logged`
    : `Plan: ${plannedSessionNames.join(' + ')}`;

  function step(direction: -1 | 1) {
    const days = isWeek ? 7 * direction : direction;
    setDate((d) => {
      const next = addLocalDays(d, days);
      return next > today ? today : next;
    });
  }

  function switchMode(next: Mode) {
    if (next === mode) return;
    // Day mode opens today when it is in the shown week, else that week's Monday.
    if (next === 'day') setDate(weekStart === todayWeekStart ? today : weekStart);
    setMode(next);
  }

  function openDay(day: string) {
    setDate(day);
    setMode('day');
  }

  const targeted = coverage?.muscles.filter((m) => !m.extra) ?? [];
  const extras = coverage?.muscles.filter((m) => m.extra) ?? [];
  const remaining = targeted.filter((m) => m.remainingSets > 0);

  return (
    <ScrollView style={styles.container} testID="body-progress-screen" {...collapseWorldOnScroll}>
      <View style={styles.modeRow} accessibilityRole="tablist">
        {(['day', 'week'] as const).map((m) => (
          <Pressable
            key={m}
            testID={`body-progress-mode-${m}`}
            onPress={() => switchMode(m)}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === m }}
            style={[styles.modeButton, mode === m && styles.modeButtonActive]}
          >
            <Text style={[styles.modeText, mode === m && styles.modeTextActive]}>{m === 'day' ? 'Day' : 'Week'}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.dateRow}>
        <Pressable
          testID={isWeek ? 'body-progress-prev-week' : 'body-progress-prev-day'}
          onPress={() => step(-1)}
          accessibilityRole="button"
          accessibilityLabel={isWeek ? 'Previous week' : 'Previous day'}
          style={styles.dateButton}
        >
          <Text style={styles.dateArrow}>‹</Text>
        </Pressable>
        <Text testID="body-progress-date" style={styles.dateLabel}>
          {label}
        </Text>
        <Pressable
          testID={isWeek ? 'body-progress-next-week' : 'body-progress-next-day'}
          onPress={() => {
            if (!atLatest) step(1);
          }}
          disabled={atLatest}
          accessibilityRole="button"
          accessibilityLabel={isWeek ? 'Next week' : 'Next day'}
          accessibilityState={{ disabled: atLatest }}
          style={[styles.dateButton, atLatest && styles.disabled]}
        >
          <Text style={styles.dateArrow}>›</Text>
        </Pressable>
      </View>

      {error ? (
        <Text testID="body-progress-error" style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}

      {loading && !coverage ? <Text testID="body-progress-loading" style={styles.muted}>Loading...</Text> : null}

      {coverage ? (
        <>
          <Text testID="body-progress-headline" style={styles.headline}>
            {headline}
          </Text>
          {plannedSessionNames.length > 0 ? <Text style={styles.subtle}>{planLine}</Text> : null}
          {hasPlan ? (
            <View
              style={styles.overallTrack}
              accessible
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: 100, now: coverage.overallPercent ?? 0 }}
            >
              <View style={[styles.overallFill, { width: `${coverage.overallPercent ?? 0}%` }]} />
            </View>
          ) : null}

          {weekData ? <WeekDayStrip days={weekData.days} today={today} onOpenDay={openDay} /> : null}

          {coverage.muscles.length > 0 ? (
            <>
              <View style={styles.body}>
                <ThreeErrorBoundary label="BodyProgress" fallback={() => null}>
                  <BodyModel
                    ref={modelRef}
                    variant={body}
                    regionIntensity={coverage.regionIntensity}
                    regionLabels={modelLabels}
                    onSelectionChange={setSelectedKey}
                  />
                </ThreeErrorBoundary>
              </View>
              <View style={styles.modelControls}>
                <Pressable testID="body-progress-flip" onPress={toggleSide} accessibilityRole="button" style={styles.smallButton}>
                  <Text style={styles.smallButtonText}>{side === 'front' ? 'Show back' : 'Show front'}</Text>
                </Pressable>
                <View style={styles.legend}>
                  <View style={[styles.legendSwatch, styles.legendLow]} />
                  <Text style={styles.subtle}>started</Text>
                  <View style={[styles.legendSwatch, styles.legendHigh]} />
                  <Text style={styles.subtle}>{hasPlan ? 'target done' : 'most worked'}</Text>
                </View>
              </View>
            </>
          ) : null}

          {targeted.length > 0 ? (
            <View testID="body-progress-targeted">
              <Text style={styles.sectionTitle}>
                {remaining.length > 0 ? `Left to do: ${remaining.length} ${remaining.length === 1 ? 'muscle' : 'muscles'}` : 'Every target done'}
              </Text>
              {targeted.map((m) => (
                <MuscleRow key={m.key} muscle={m} selected={m.key === selectedKey} />
              ))}
            </View>
          ) : null}

          {extras.length > 0 ? (
            <View testID="body-progress-extras">
              <Text style={styles.sectionTitle}>{hasPlan ? 'Also worked' : 'Worked'}</Text>
              {extras.map((m) => (
                <MuscleRow key={m.key} muscle={m} selected={m.key === selectedKey} maxDone={Math.max(...extras.map((e) => e.doneSets))} />
              ))}
            </View>
          ) : null}

          <Text style={styles.footnote}>
            Sets count once for each muscle an exercise mainly works and half for muscles that help.
          </Text>
          {coverage.muscles.length > 0 ? <DemoModelCredit /> : null}
        </>
      ) : null}
    </ScrollView>
  );
}

function WeekDayStrip({ days, today, onOpenDay }: { days: WeekDaySummary[]; today: string; onOpenDay: (date: string) => void }) {
  return (
    <View testID="body-progress-week-strip" style={styles.strip}>
      {days.map((d) => {
        const future = d.date > today;
        const local = parseLocalDate(d.date);
        const value = d.overallPercent !== null ? `${d.overallPercent}%` : d.loggedSessionCount > 0 ? '✓' : 'rest';
        const status =
          d.overallPercent !== null ? `${d.overallPercent}% done` : d.loggedSessionCount > 0 ? 'unplanned workout' : 'rest day';
        return (
          <Pressable
            key={d.date}
            testID={`body-progress-week-day-${d.date}`}
            onPress={() => onOpenDay(d.date)}
            disabled={future}
            accessibilityRole="button"
            accessibilityState={{ disabled: future }}
            accessibilityLabel={`${local.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}, ${status}`}
            style={[styles.stripDay, d.date === today && styles.stripToday, future && styles.stripFuture]}
          >
            <Text style={styles.stripWeekday}>{local.toLocaleDateString(undefined, { weekday: 'narrow' })}</Text>
            <Text testID={`body-progress-week-day-${d.date}-value`} style={[styles.stripValue, d.overallPercent !== null && d.overallPercent >= 100 && styles.stripDone]}>
              {value}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function MuscleRow({ muscle, selected, maxDone }: { muscle: MuscleCoverage; selected: boolean; maxDone?: number }) {
  const fill = muscle.percent !== null ? muscle.percent : maxDone ? (muscle.doneSets / maxDone) * 100 : 0;
  const detail =
    muscle.percent !== null
      ? `${formatSets(muscle.doneSets)} / ${formatSets(muscle.plannedSets)} sets${
          muscle.remainingSets > 0 ? ` · ${formatSets(muscle.remainingSets)} left` : ''
        }`
      : `${formatSets(muscle.doneSets)} ${muscle.doneSets === 1 ? 'set' : 'sets'}`;
  return (
    <View
      testID={`body-progress-muscle-${muscle.key}`}
      style={[styles.muscleRow, selected && styles.muscleRowSelected]}
      accessible
      accessibilityLabel={`${muscle.name}: ${detail}${muscle.percent !== null ? `, ${muscle.percent}%` : ''}`}
    >
      <View style={styles.muscleHeader}>
        <Text style={styles.muscleName}>{muscle.name}</Text>
        {muscle.percent !== null && muscle.percent >= 100 ? <Text style={[styles.badge, styles.badgeDone]}>✓ Done</Text> : null}
        {muscle.percent !== null && muscle.percent < 100 ? <Text style={styles.percent}>{`${muscle.percent}%`}</Text> : null}
      </View>
      <View style={styles.muscleTrack}>
        <View style={[styles.muscleFill, muscle.extra && styles.muscleFillExtra, { width: `${fill}%` }]} />
      </View>
      <Text testID={`body-progress-muscle-${muscle.key}-detail`} style={styles.subtle}>
        {detail}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: colors.bg },
  muted: { color: colors.muted },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    padding: 4,
  },
  modeRow: {
    flexDirection: 'row',
    marginBottom: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    padding: 4,
  },
  modeButton: { flex: 1, paddingVertical: 8, borderRadius: 999, alignItems: 'center' },
  modeButtonActive: { backgroundColor: colors.cardStrong },
  modeText: { fontSize: 13, fontWeight: '700', color: colors.muted },
  modeTextActive: { color: colors.text },
  strip: { flexDirection: 'row', gap: 6, marginTop: 4, marginBottom: 8 },
  stripDay: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  stripToday: { borderColor: colors.borderStrong },
  stripFuture: { opacity: 0.5 },
  stripWeekday: { fontSize: 11, fontWeight: '700', color: colors.muted },
  stripValue: { fontSize: 12, fontWeight: '800', color: colors.text, marginTop: 2, fontVariant: ['tabular-nums'] },
  stripDone: { color: colors.success },
  dateButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cardStrong },
  dateArrow: { fontSize: 22, fontWeight: '700', color: colors.text, lineHeight: 24 },
  dateLabel: { fontSize: 15, fontWeight: '800', color: colors.text },
  disabled: { opacity: 0.3 },
  error: { color: colors.danger, marginBottom: 12, fontWeight: '600' },
  headline: { fontSize: 24, fontWeight: '900', marginBottom: 4, color: colors.text },
  subtle: { fontSize: 12, color: colors.muted },
  overallTrack: { height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden', marginVertical: 12 },
  overallFill: { height: '100%', backgroundColor: colors.accent, borderRadius: 5 },
  body: { height: 360, marginVertical: 8, backgroundColor: '#161a20', borderRadius: 20, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  modelControls: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, marginTop: 4 },
  smallButton: { borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.cardStrong, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  smallButtonText: { fontSize: 13, fontWeight: '700', color: colors.text },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendSwatch: { width: 12, height: 12, borderRadius: 3, marginLeft: 6 },
  legendLow: { backgroundColor: '#d0a7a0' },
  legendHigh: { backgroundColor: '#e0442f' },
  sectionTitle: { fontSize: 17, fontWeight: '800', marginTop: 16, marginBottom: 10, color: colors.text },
  muscleRow: { paddingVertical: 12, paddingHorizontal: 14, marginBottom: 8, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16 },
  muscleRowSelected: { borderColor: 'rgba(224,68,47,0.6)', backgroundColor: 'rgba(224,68,47,0.08)' },
  muscleHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  muscleName: { fontSize: 14, fontWeight: '700', color: colors.text },
  percent: { fontSize: 13, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  badge: { fontSize: 10, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden', textTransform: 'uppercase', letterSpacing: 0.6 },
  badgeDone: { backgroundColor: colors.successDim, color: colors.success },
  muscleTrack: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden', marginVertical: 6 },
  muscleFill: { height: '100%', backgroundColor: '#e0442f', borderRadius: 3 },
  muscleFillExtra: { backgroundColor: '#f0a33a' },
  footnote: { fontSize: 11, color: colors.faint, marginTop: 16, marginBottom: 8 },
});
