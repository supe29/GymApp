import { useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Dimensions, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { DemoFigure } from 'three-model';

import { DEMO_MODEL_CREDIT, demoForExercise } from '../features/exercise-demo/prototypeDemoClips';
import ThreeErrorBoundary from './ThreeErrorBoundary';
import { useBodyVariant } from '../features/profile/BodyVariantContext';

export interface ExerciseDemoPanelProps {
  exerciseName: string;
  /** Muscle-group keys to light up on the figure; null shows the figure without highlights. */
  muscles?: { primary: readonly string[]; secondary: readonly string[] } | null;
  testID?: string;
  /** 'dark' matches the workout session (dark panel, glass play/pause pill). */
  variant?: 'light' | 'dark';
  /** Figure height in px. */
  height?: number;
}

/** How far outside the viewport a figure starts (and keeps) running, so it is ready as it scrolls in. */
const NEAR_VIEWPORT_MARGIN = '300px';
const NEAR_VIEWPORT_MARGIN_PX = 300;
/** How often native re-checks where the panel is (no IntersectionObserver there). */
const NATIVE_PRESENCE_POLL_MS = 250;

/**
 * Whether the panel is near the screen, and whether it is on it. Each demo
 * figure is its own WebGL context and browsers allow only about 16 at
 * once: past that, Chrome drops the oldest and Firefox fails to create the
 * new one, which throws during render. A session lists every exercise with
 * its demo, so only the figures near the viewport get a live canvas, and
 * of those only the ones actually on screen keep animating: a phone
 * drawing several figures at once while the user scrolls stutters.
 * Native has no IntersectionObserver, so there the panel's window position is
 * polled instead. Where that never reports (tests), every figure stays mounted
 * and running.
 */
function useViewportPresence(): [RefObject<ComponentRef<typeof View> | null>, { near: boolean; visible: boolean }] {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const observable = Platform.OS === 'web' && typeof IntersectionObserver !== 'undefined';
  const [near, setNear] = useState(!observable);
  const [visible, setVisible] = useState(!observable);

  // Native has no IntersectionObserver: poll the panel's on-screen position
  // instead. Without this every demo on a session/plan screen kept its own GL
  // context drawing every frame, and the phone stuttered. A View whose
  // measureInWindow never calls back (the Jest mock) keeps the defaults:
  // mounted and running.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let cancelled = false;
    const check = () => {
      const node = ref.current as unknown as {
        measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void;
      } | null;
      node?.measureInWindow?.((_x, y, _w, h) => {
        if (cancelled || h === 0) return;
        const screenH = Dimensions.get('window').height;
        setNear(y + h > -NEAR_VIEWPORT_MARGIN_PX && y < screenH + NEAR_VIEWPORT_MARGIN_PX);
        setVisible(y + h > 0 && y < screenH);
      });
    };
    check();
    const timer = setInterval(check, NATIVE_PRESENCE_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!observable) return;
    // On react-native-web a View's ref is its DOM element.
    const node = ref.current as unknown as Element | null;
    if (!node) return;
    const nearObserver = new IntersectionObserver((entries) => setNear(entries.some((e) => e.isIntersecting)), {
      rootMargin: NEAR_VIEWPORT_MARGIN,
    });
    const visibleObserver = new IntersectionObserver((entries) => setVisible(entries.some((e) => e.isIntersecting)));
    nearObserver.observe(node);
    visibleObserver.observe(node);
    return () => {
      nearObserver.disconnect();
      visibleObserver.disconnect();
    };
  }, [observable]);

  return [ref, { near, visible }];
}

/**
 * The animated exercise demo shown on the plan and session screens: the
 * same rigged figure and clip map as the Muscle Explorer, with
 * play/pause, and a note only where the clip differs from the exercise.
 * The licence credit is not repeated per panel: the screen shows
 * DemoModelCredit once.
 */
export default function ExerciseDemoPanel({
  exerciseName,
  muscles = null,
  testID = 'exercise-demo',
  variant = 'dark',
  height = 260,
}: ExerciseDemoPanelProps) {
  const dark = variant === 'dark';
  const body = useBodyVariant();
  const [paused, setPaused] = useState(false);
  const [containerRef, { near: nearViewport, visible }] = useViewportPresence();
  const demo = demoForExercise(exerciseName);

  return (
    <View ref={containerRef} testID={testID} style={[styles.container, dark && styles.containerDark]}>
      <View style={[styles.figure, { height }]}>
        {nearViewport ? (
          <ThreeErrorBoundary
            label="ExerciseDemoPanel"
            fallback={(error) => (
              <View testID={`${testID}-unavailable`}>
                <Text style={[styles.placeholderText, dark && styles.placeholderDark]}>The 3D demo couldn&apos;t start on this device.</Text>
                {/* Development builds only: the underlying reason, for diagnosis. */}
                {__DEV__ ? (
                  <Text testID={`${testID}-unavailable-reason`} style={styles.errorDetail} selectable>
                    {error.message || String(error)}
                  </Text>
                ) : null}
              </View>
            )}
          >
            <DemoFigure clip={demo?.clip ?? null} muscles={muscles} paused={paused} variant={body} active={visible} />
          </ThreeErrorBoundary>
        ) : (
          <Text testID={`${testID}-placeholder`} style={[styles.placeholderText, dark && styles.placeholderDark]}>
            Loading demo…
          </Text>
        )}
        {demo ? (
          <Pressable
            testID={`${testID}-pause`}
            style={[styles.pauseButton, dark && styles.pauseButtonDark]}
            onPress={() => setPaused((value) => !value)}
            accessibilityRole="button"
            accessibilityLabel={paused ? `Play ${exerciseName} demo` : `Pause ${exerciseName} demo`}
          >
            <Text style={[styles.pauseText, dark && styles.pauseTextDark]}>{paused ? 'Play' : 'Pause'}</Text>
          </Pressable>
        ) : null}
      </View>
      {/* Only a note that says something about this exercise: where the clip differs from it, or that it has none. */}
      {!demo || demo.note ? (
        <Text testID={`${testID}-note`} style={[styles.note, dark && styles.noteDark]}>
          {demo ? demo.note : NO_DEMO_NOTE}
        </Text>
      ) : null}
    </View>
  );
}

const NO_DEMO_NOTE = 'No movement demo for this exercise yet. Worked muscles are highlighted.';

/**
 * The mesh licence credit (CC BY-SA, docs/licensing/anatomical-mesh-license.md).
 * It must be visible wherever the figure is shown, so a screen that renders
 * any ExerciseDemoPanel also renders this once, rather than under every demo.
 */
export function DemoModelCredit({ testID = 'demo-model-credit', variant = 'dark' }: { testID?: string; variant?: 'light' | 'dark' }) {
  return (
    <Text testID={testID} style={[styles.credit, variant === 'dark' && styles.creditDark]}>
      {DEMO_MODEL_CREDIT}
    </Text>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: 8, borderRadius: 8, backgroundColor: '#f5f5f5', overflow: 'hidden' },
  figure: { height: 260, position: 'relative', justifyContent: 'center' },
  placeholderText: { textAlign: 'center', color: '#777', fontSize: 13, paddingHorizontal: 16 },
  errorDetail: { textAlign: 'center', color: '#b00020', fontSize: 11, paddingHorizontal: 16, marginTop: 6 },
  pauseButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: '#111',
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  pauseText: { color: '#fff', fontWeight: '600', fontSize: 12 },
  note: { fontSize: 12, color: '#444', textAlign: 'center', paddingHorizontal: 8, paddingVertical: 6 },
  containerDark: { backgroundColor: '#161a20', borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  placeholderDark: { color: '#8b93a1' },
  pauseButtonDark: {
    backgroundColor: 'rgba(11,13,16,0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    borderRadius: 999,
    paddingHorizontal: 14,
  },
  pauseTextDark: { color: '#f5f7fa' },
  noteDark: { color: '#8b93a1' },
  credit: { fontSize: 10, color: '#888', textAlign: 'center', paddingHorizontal: 8, paddingVertical: 12 },
  creditDark: { color: '#5b6270' },
});
