import type { ExerciseWithTags } from 'core';
import { LinearGradient } from 'expo-linear-gradient';
import { useRef, useState } from 'react';
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';

import ExerciseDemoPanel, { DemoModelCredit } from '../../components/ExerciseDemoPanel';
import { haptic } from '../../components/fx/haptics';
import { useMotion } from '../../components/fx/motion';
import PressableScale from '../../components/fx/PressableScale';
import SessionButton from './SessionButton';
import SessionIcon from './SessionIcon';
import { formatKey, sessionColors as c, sessionGradients, sessionStyles as s } from './sessionTheme';

export interface SubstituteSheetProps {
  visible: boolean;
  /** The session slot being swapped; prefixes every testID (`session-slot-${slotId}-substitute-…`). */
  slotId: string;
  /** The exercise currently in the slot. */
  exerciseName: string;
  candidates: readonly ExerciseWithTags[];
  onSelect: (candidate: ExerciseWithTags) => void;
  onClose: () => void;
}

/** Cards either side of the one in view that also run a live demo. */
const LIVE_NEIGHBOURS = 1;
const CARD_GAP = 12;
const SHEET_MAX_WIDTH = 720;
const DEMO_HEIGHT = 230;

/**
 * FR-5.3: the mid-session substitute picker — a sheet of large swipeable
 * cards, one per alternative (same main muscle, the user's equipment), each
 * with its movement demo, muscles worked and equipment.
 *
 * Every demo is its own WebGL context and browsers allow only ~16 at once
 * (see ExerciseDemoPanel), so only the card in view and its neighbours get a
 * live figure; the rest show a still placeholder until swiped to.
 */
export default function SubstituteSheet({ visible, slotId, exerciseName, candidates, onSelect, onClose }: SubstituteSheetProps) {
  const { reduced } = useMotion();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const listRef = useRef<FlatList<ExerciseWithTags>>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const sheetWidth = Math.min(windowWidth, SHEET_MAX_WIDTH);
  const cardWidth = Math.min(Math.round(sheetWidth * 0.82), 400);
  const sideInset = Math.max(16, Math.round((sheetWidth - cardWidth) / 2));
  const interval = cardWidth + CARD_GAP;
  const prefix = `session-slot-${slotId}-substitute`;

  function goTo(index: number) {
    const clamped = Math.max(0, Math.min(candidates.length - 1, index));
    setActiveIndex(clamped);
    listRef.current?.scrollToOffset({ offset: clamped * interval, animated: !reduced });
    haptic('tap');
  }

  function handleScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const index = Math.round(e.nativeEvent.contentOffset.x / interval);
    const clamped = Math.max(0, Math.min(candidates.length - 1, index));
    if (clamped !== activeIndex) setActiveIndex(clamped);
  }

  function handleSelect(candidate: ExerciseWithTags) {
    haptic('success');
    setActiveIndex(0);
    onSelect(candidate);
  }

  function handleClose() {
    setActiveIndex(0);
    onClose();
  }

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={handleClose} statusBarTranslucent>
      {visible ? (
        <View style={styles.root}>
          <Animated.View entering={reduced ? undefined : FadeIn.duration(200)} style={StyleSheet.absoluteFill}>
            <Pressable
              testID={`${prefix}-backdrop`}
              style={styles.backdrop}
              onPress={handleClose}
              accessibilityRole="button"
              accessibilityLabel="Close substitute options"
            />
          </Animated.View>

          <Animated.View
            testID={`${prefix}-options`}
            entering={reduced ? undefined : SlideInDown.springify().damping(20).stiffness(180)}
            style={[styles.sheet, { width: sheetWidth, maxHeight: windowHeight * 0.92 }]}
            accessibilityViewIsModal
          >
            <LinearGradient colors={sessionGradients.sheet} style={StyleSheet.absoluteFill} />
            <View style={styles.grabber} />

            <ScrollView bounces={false} contentContainerStyle={styles.sheetContent}>
              <View style={styles.header}>
                <View style={styles.headerText}>
                  <Text style={s.eyebrow}>Swap exercise</Text>
                  <Text style={s.title} numberOfLines={2}>
                    Replace {exerciseName}
                  </Text>
                  <Text style={styles.subtitle}>Same main muscle · your equipment</Text>
                </View>
                <Pressable
                  testID={`${prefix}-close`}
                  onPress={handleClose}
                  style={styles.closeButton}
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  hitSlop={8}
                >
                  <SessionIcon name="close" color={c.text} size={18} />
                </Pressable>
              </View>

              {candidates.length === 0 ? (
                <View testID={`${prefix}-empty`} style={styles.empty}>
                  <SessionIcon name="swap" color={c.muted} size={28} />
                  <Text style={styles.emptyTitle}>No alternatives for your equipment</Text>
                  <Text style={styles.emptyText}>
                    Nothing else in the library works the same main muscle with the equipment you have. Add equipment in your
                    profile to see more options.
                  </Text>
                </View>
              ) : (
                <>
                  <FlatList
                    ref={listRef}
                    data={candidates as ExerciseWithTags[]}
                    keyExtractor={(item) => item.id}
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    snapToInterval={interval}
                    snapToAlignment="start"
                    decelerationRate="fast"
                    disableIntervalMomentum
                    onScroll={handleScroll}
                    scrollEventThrottle={32}
                    // Equal insets either side, so the card at offset index × interval sits centred with its neighbours peeking in.
                    contentContainerStyle={{ paddingHorizontal: sideInset }}
                    style={styles.carousel}
                    ItemSeparatorComponent={CardGap}
                    initialNumToRender={4}
                    windowSize={5}
                    renderItem={({ item, index }) => (
                      <SubstituteCard
                        candidate={item}
                        prefix={prefix}
                        width={cardWidth}
                        active={index === activeIndex}
                        live={Math.abs(index - activeIndex) <= LIVE_NEIGHBOURS}
                        onFocus={() => goTo(index)}
                        onSelect={() => handleSelect(item)}
                      />
                    )}
                  />

                  <View style={styles.pager}>
                    {Platform.OS === 'web' ? (
                      <Pressable
                        testID={`${prefix}-prev`}
                        onPress={() => goTo(activeIndex - 1)}
                        disabled={activeIndex === 0}
                        style={[styles.arrow, activeIndex === 0 && styles.arrowDisabled]}
                        accessibilityRole="button"
                        accessibilityLabel="Previous alternative"
                      >
                        <SessionIcon name="chevron-left" color={c.text} size={18} />
                      </Pressable>
                    ) : null}
                    <View style={styles.dots}>
                      {candidates.map((candidate, i) => (
                        <View key={candidate.id} style={[styles.dot, i === activeIndex && styles.dotActive]} />
                      ))}
                    </View>
                    <Text testID={`${prefix}-counter`} style={styles.counter}>
                      {`${activeIndex + 1} / ${candidates.length}`}
                    </Text>
                    {Platform.OS === 'web' ? (
                      <Pressable
                        testID={`${prefix}-next`}
                        onPress={() => goTo(activeIndex + 1)}
                        disabled={activeIndex === candidates.length - 1}
                        style={[styles.arrow, activeIndex === candidates.length - 1 && styles.arrowDisabled]}
                        accessibilityRole="button"
                        accessibilityLabel="Next alternative"
                      >
                        <SessionIcon name="chevron-right" color={c.text} size={18} />
                      </Pressable>
                    ) : null}
                  </View>
                  <DemoModelCredit testID={`${prefix}-credit`} variant="dark" />
                </>
              )}
            </ScrollView>
          </Animated.View>
        </View>
      ) : null}
    </Modal>
  );
}

function CardGap() {
  return <View style={{ width: CARD_GAP }} />;
}

interface SubstituteCardProps {
  candidate: ExerciseWithTags;
  prefix: string;
  width: number;
  active: boolean;
  /** Whether this card runs a live 3D demo (only the one in view and its neighbours do). */
  live: boolean;
  onFocus: () => void;
  onSelect: () => void;
}

function SubstituteCard({ candidate, prefix, width, active, live, onFocus, onSelect }: SubstituteCardProps) {
  const muscles = { primary: candidate.primaryMuscleKeys, secondary: candidate.secondaryMuscleKeys };
  const meta = [candidate.mechanic, candidate.difficulty].filter((v): v is string => Boolean(v)).map(formatKey);

  return (
    <PressableScale
      testID={`${prefix}-card-${candidate.id}`}
      onPress={active ? undefined : onFocus}
      haptic={null}
      pressedScale={active ? 1 : 0.98}
      accessibilityLabel={`${candidate.name}. Works ${candidate.primaryMuscleKeys.map(formatKey).join(', ') || 'no listed muscles'}.`}
      style={[styles.card, { width }, active && styles.cardActive]}
    >
      {live ? (
        <ExerciseDemoPanel
          exerciseName={candidate.name}
          muscles={muscles}
          variant="dark"
          height={DEMO_HEIGHT}
          testID={`${prefix}-demo-${candidate.id}`}
        />
      ) : (
        <View testID={`${prefix}-demo-${candidate.id}-still`} style={styles.still}>
          <SessionIcon name="eye" color={c.faint} size={26} />
          <Text style={styles.stillText}>Swipe here to play the demo</Text>
        </View>
      )}

      <View style={styles.cardBody}>
        <Text style={styles.cardTitle} numberOfLines={2}>
          {candidate.name}
        </Text>
        {meta.length > 0 ? <Text style={styles.cardMeta}>{meta.join(' · ')}</Text> : null}

        <Text style={[s.eyebrow, styles.sectionLabel]}>Works</Text>
        <View style={styles.chipWrap}>
          {candidate.primaryMuscleKeys.map((key) => (
            <View key={`p-${key}`} style={[s.chip, styles.primaryChip]}>
              <View style={[styles.chipDot, { backgroundColor: '#e0442f' }]} />
              <Text style={s.chipText}>{formatKey(key)}</Text>
            </View>
          ))}
          {candidate.secondaryMuscleKeys.map((key) => (
            <View key={`s-${key}`} style={s.chip}>
              <View style={[styles.chipDot, { backgroundColor: '#f0a33a' }]} />
              <Text style={s.chipMuted}>{formatKey(key)}</Text>
            </View>
          ))}
        </View>

        <Text style={[s.eyebrow, styles.sectionLabel]}>Equipment</Text>
        <View style={styles.chipWrap}>
          {candidate.requiredEquipmentKeys.length > 0 ? (
            candidate.requiredEquipmentKeys.map((key) => (
              <View key={key} style={s.chip}>
                <Text style={s.chipMuted}>{formatKey(key)}</Text>
              </View>
            ))
          ) : (
            <View style={s.chip}>
              <Text style={s.chipMuted}>No equipment</Text>
            </View>
          )}
        </View>

        <SessionButton
          testID={`${prefix}-option-${candidate.id}`}
          label="Swap in"
          onPress={onSelect}
          haptic={null}
          accessibilityLabel={`Swap in ${candidate.name}`}
          icon={<SessionIcon name="swap" color={c.accentInk} size={18} />}
          style={styles.swapButton}
        />
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  backdrop: { flex: 1, backgroundColor: c.scrim },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: c.borderStrong,
  },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.2)', marginTop: 10 },
  sheetContent: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
  // Cancels sheetContent's side padding, so the carousel spans the full sheet width.
  carousel: { marginHorizontal: -20 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 16 },
  headerText: { flex: 1, gap: 4 },
  subtitle: { color: c.muted, fontSize: 13 },
  closeButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.cardStrong, alignItems: 'center', justifyContent: 'center' },
  card: {
    backgroundColor: c.bgRaised,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: c.border,
    overflow: 'hidden',
    opacity: 0.7,
  },
  cardActive: { opacity: 1, borderColor: 'rgba(198,255,61,0.4)' },
  still: { height: DEMO_HEIGHT, alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#161a20' },
  stillText: { color: c.faint, fontSize: 12, fontWeight: '600' },
  cardBody: { padding: 16 },
  cardTitle: { color: c.text, fontSize: 19, fontWeight: '800' },
  cardMeta: { color: c.muted, fontSize: 12, marginTop: 4 },
  sectionLabel: { marginTop: 14, marginBottom: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  primaryChip: { backgroundColor: 'rgba(224,68,47,0.16)' },
  chipDot: { width: 6, height: 6, borderRadius: 3 },
  swapButton: { marginTop: 18 },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, marginTop: 16 },
  dots: { flexDirection: 'row', gap: 6, flexShrink: 1, flexWrap: 'wrap', justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.2)' },
  dotActive: { width: 20, backgroundColor: c.accent },
  counter: { color: c.muted, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  arrow: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.cardStrong, alignItems: 'center', justifyContent: 'center' },
  arrowDisabled: { opacity: 0.35 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 32, paddingHorizontal: 12 },
  emptyTitle: { color: c.text, fontSize: 16, fontWeight: '800', textAlign: 'center' },
  emptyText: { color: c.muted, fontSize: 13, textAlign: 'center', lineHeight: 19 },
});
