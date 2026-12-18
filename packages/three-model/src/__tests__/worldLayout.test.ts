import {
  CAMERA_EASE_SECONDS,
  cameraPoseFromEmpties,
  easeInOutCubic,
  LOOK_HEIGHT,
  MAX_FRAME_DELTA_SECONDS,
  PLACEHOLDER_EMPTIES,
  RIM_LIGHT_ABOVE,
  RIM_LIGHT_BEHIND,
  rimLightPosition,
  startCameraTransition,
  stepCameraTransition,
  visibleZones,
  ZONE_CENTERS,
  ZONE_COLORS,
  ZONE_PROPS,
  ROOM_SIZE,
  zoneRotationY,
  type CameraPose,
  type CameraTransition,
} from '../world/worldLayout';
import { camEmptyName, frameloopFor, spotEmptyName, ZONE_IDS } from '../world/worldTypes';

const A: CameraPose = { position: [0, 2, 0], target: [0, 1, -5] };
const B: CameraPose = { position: [10, 2, 0], target: [10, 1, -5] };

/** Steps a transition at `fps` until done; returns the seconds it took. */
function runToEnd(
  transition: CameraTransition,
  fps: number,
): { seconds: number; last: CameraPose } {
  let t = transition;
  let seconds = 0;
  let last = t.from;
  for (let i = 0; i < 10_000; i++) {
    const step = stepCameraTransition(t, 1 / fps);
    seconds += 1 / fps;
    last = step.pose;
    if (step.done) return { seconds, last };
    t = step.transition;
  }
  throw new Error('transition never finished');
}

describe('world contract (worldTypes)', () => {
  it('names the empties like world.glb (World & camera sheet)', () => {
    expect(ZONE_IDS.map(camEmptyName)).toEqual([
      'Cam_Workout',
      'Cam_Planning',
      'Cam_Nutrition',
      'Cam_Progress',
    ]);
    expect(ZONE_IDS.map(spotEmptyName)).toEqual([
      'Spot_Workout',
      'Spot_Planning',
      'Spot_Nutrition',
      'Spot_Progress',
    ]);
  });

  it('maps render modes to frame loops (NFR-9)', () => {
    expect(frameloopFor('live')).toBe('always');
    expect(frameloopFor('paused')).toBe('demand');
    expect(frameloopFor('hidden')).toBe('never');
  });
});

describe('placeholder layout', () => {
  it('gives every zone a centre, props and both empties', () => {
    for (const zone of ZONE_IDS) {
      expect(ZONE_CENTERS[zone]).toHaveLength(3);
      expect(ZONE_PROPS[zone].length).toBeGreaterThan(0);
      expect(PLACEHOLDER_EMPTIES[zone].cam).toHaveLength(3);
      expect(PLACEHOLDER_EMPTIES[zone].spot).toHaveLength(3);
    }
  });

  it('stands the avatar spot on its zone, and the camera nearer the room centre', () => {
    for (const zone of ZONE_IDS) {
      const [cx, , cz] = ZONE_CENTERS[zone];
      const { cam, spot } = PLACEHOLDER_EMPTIES[zone];
      expect([spot[0], spot[2]]).toEqual([cx, cz]);
      expect(Math.hypot(cam[0], cam[2])).toBeLessThan(Math.hypot(cx, cz));
      expect(cam[1]).toBeGreaterThan(spot[1]);
    }
  });

  it('looks at the spot, LOOK_HEIGHT above the floor', () => {
    const pose = cameraPoseFromEmpties({ cam: [1, 2, 3], spot: [4, 0.1, 6] });
    expect(pose.position).toEqual([1, 2, 3]);
    expect(pose.target).toEqual([4, 0.1 + LOOK_HEIGHT, 6]);
  });
});

describe('one connected room (fix 2)', () => {
  const half = ROOM_SIZE / 2;

  it('puts every zone, spot and camera inside the one room', () => {
    for (const zone of ZONE_IDS) {
      for (const [x, , z] of [
        ZONE_CENTERS[zone],
        PLACEHOLDER_EMPTIES[zone].cam,
        PLACEHOLDER_EMPTIES[zone].spot,
      ]) {
        expect(Math.abs(x)).toBeLessThan(half);
        expect(Math.abs(z)).toBeLessThan(half);
      }
    }
  });

  it('keeps camera paths short: every camera is within 1 m of the room centre', () => {
    for (const zone of ZONE_IDS) {
      const [x, , z] = PLACEHOLDER_EMPTIES[zone].cam;
      expect(Math.hypot(x, z)).toBeLessThan(1);
    }
  });

  it('turns each zone so its props stand towards its corner, away from the camera', () => {
    for (const zone of ZONE_IDS) {
      const theta = zoneRotationY(zone);
      // Local -z after the turn, in world space.
      const back = [-Math.sin(theta), -Math.cos(theta)];
      const [cx, , cz] = ZONE_CENTERS[zone];
      const outward = [cx / Math.hypot(cx, cz), cz / Math.hypot(cx, cz)];
      expect(back[0]).toBeCloseTo(outward[0]);
      expect(back[1]).toBeCloseTo(outward[1]);
    }
  });
});

describe('visibleZones (NFR-9: hide far zones)', () => {
  it('shows the active zone and its two neighbours, hiding the diagonal one', () => {
    expect(visibleZones('workout').sort()).toEqual(['planning', 'progress', 'workout']);
    expect(visibleZones('planning').sort()).toEqual(['nutrition', 'planning', 'workout']);
    expect(visibleZones('nutrition')).not.toContain('workout');
    expect(visibleZones('progress')).not.toContain('planning');
  });

  it('keeps the zone being left visible until the camera arrives, even a diagonal one', () => {
    expect(visibleZones('nutrition', 'workout').sort()).toEqual([
      'nutrition',
      'planning',
      'progress',
      'workout',
    ]);
    expect(visibleZones('nutrition', 'planning')).toHaveLength(3);
  });
});

describe('camera easing (FR-11.2, UX-14)', () => {
  it('eases in and out, from 0 to 1', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.1)).toBeLessThan(0.1);
    expect(easeInOutCubic(0.9)).toBeGreaterThan(0.9);
  });

  it('cuts on the first show (no current pose)', () => {
    expect(startCameraTransition(null, B, false)).toEqual({ from: B, to: B, progress: 1 });
  });

  it('cuts under reduced motion', () => {
    expect(startCameraTransition(A, B, true).progress).toBe(1);
  });

  it('reaches the zone pose in about 1 s at 60 fps and at 30 fps', () => {
    for (const fps of [60, 30]) {
      const { seconds, last } = runToEnd(startCameraTransition(A, B, false), fps);
      expect(seconds).toBeCloseTo(CAMERA_EASE_SECONDS, 1);
      expect(last).toEqual(B);
    }
  });

  it('moves monotonically towards the target', () => {
    let t = startCameraTransition(A, B, false);
    let x = A.position[0];
    for (let i = 0; i < 60; i++) {
      const step = stepCameraTransition(t, 1 / 60);
      expect(step.pose.position[0]).toBeGreaterThanOrEqual(x);
      x = step.pose.position[0];
      t = step.transition;
    }
  });

  it('caps a long frame (after a pause) so the move does not jump to the end', () => {
    const step = stepCameraTransition(startCameraTransition(A, B, false), 5);
    expect(step.transition.progress).toBeCloseTo(MAX_FRAME_DELTA_SECONDS / CAMERA_EASE_SECONDS, 10);
    expect(step.done).toBe(false);
  });
});

describe('theme (fix 1)', () => {
  it('keeps zone floors dark and near-neutral', () => {
    for (const zone of ZONE_IDS) {
      const hex = ZONE_COLORS[zone].slice(1);
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
      expect(Math.max(r, g, b)).toBeLessThan(0x40);
      expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(0x10);
    }
  });

  it('puts the rim light behind and above what the camera looks at', () => {
    const [x, y, z] = rimLightPosition({ position: [0, 2, 0], target: [0, 1, -5] });
    expect(x).toBeCloseTo(0);
    expect(y).toBeCloseTo(1 + RIM_LIGHT_ABOVE);
    expect(z).toBeCloseTo(-5 - RIM_LIGHT_BEHIND);
  });
});
