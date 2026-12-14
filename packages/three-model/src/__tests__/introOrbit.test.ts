import {
  DEFAULT_CAMERA_STATE,
  INTRO_ORBIT_DURATION_SECONDS,
  PITCH_MAX,
  defaultInteractionState,
  interactionReducer,
  introOrbitCamera,
  introOrbitFinished,
} from '../interactionContract';
import { MUSCLE_REGION_IDS } from '../muscleRegions';

describe('intro orbit', () => {
  test('starts wide and ends exactly on the default camera', () => {
    const start = introOrbitCamera(0);
    expect(start.zoom).toBeGreaterThan(DEFAULT_CAMERA_STATE.zoom);
    expect(start.pitch).toBeGreaterThan(0);
    expect(introOrbitCamera(INTRO_ORBIT_DURATION_SECONDS)).toEqual({ ...DEFAULT_CAMERA_STATE });
    expect(introOrbitCamera(Number.POSITIVE_INFINITY)).toEqual({ ...DEFAULT_CAMERA_STATE });
  });

  test('shows the back of the body half way through', () => {
    expect(introOrbitCamera(INTRO_ORBIT_DURATION_SECONDS / 2).yaw).toBeCloseTo(0.5, 10);
  });

  test('every sampled pose is within the camera limits', () => {
    for (let t = 0; t <= INTRO_ORBIT_DURATION_SECONDS; t += 0.1) {
      const camera = introOrbitCamera(t);
      expect(camera.yaw).toBeGreaterThanOrEqual(0);
      expect(camera.yaw).toBeLessThan(1);
      expect(camera.pitch).toBeLessThanOrEqual(PITCH_MAX);
    }
  });

  test('introOrbitFinished flips at the duration', () => {
    expect(introOrbitFinished(INTRO_ORBIT_DURATION_SECONDS - 0.01)).toBe(false);
    expect(introOrbitFinished(INTRO_ORBIT_DURATION_SECONDS)).toBe(true);
  });

  test('setCamera clamps the handed-over pose and keeps the selection', () => {
    const selected = interactionReducer(defaultInteractionState(), { type: 'select', regionId: 'chest' }, MUSCLE_REGION_IDS, 1);
    const next = interactionReducer(
      selected,
      { type: 'setCamera', camera: { yaw: 1.25, pitch: 3, zoom: -1 } },
      MUSCLE_REGION_IDS,
      2,
    );
    expect(next.camera).toEqual({ yaw: 0.25, pitch: PITCH_MAX, zoom: 0 });
    expect(next.selection).toEqual(selected.selection);
  });
});
