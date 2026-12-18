import {
  animPose,
  BODY,
  blendPoses,
  CLIP_FADE_SECONDS,
  clipPose,
  DEFAULT_MORPHS,
  HIP_HEIGHT,
  initialAnimState,
  JOINTS,
  MORPH_BLEND_SECONDS,
  morphScales,
  playClip,
  REST_POSE,
  stepAnim,
  stepMorphs,
  type AvatarAnimState,
} from '../world/avatarClips';
import { AVATAR_CLIPS, clipForZone, ZONE_CLIPS, ZONE_IDS } from '../world/worldTypes';

function run(state: AvatarAnimState, seconds: number, fps = 60): AvatarAnimState {
  let s = state;
  for (let i = 0; i < Math.round(seconds * fps); i++) s = stepAnim(s, 1 / fps);
  return s;
}

describe('zone clips (FR-11.1, UX-14)', () => {
  it('plays Squat / Write / Eat / Idle in Workout / Planning / Nutrition / Progress', () => {
    expect(ZONE_CLIPS).toEqual({
      workout: 'Squat',
      planning: 'Write',
      nutrition: 'Eat',
      progress: 'Idle',
    });
  });

  it('plays Idle everywhere under reduced motion', () => {
    for (const zone of ZONE_IDS) expect(clipForZone(zone, true)).toBe('Idle');
  });
});

describe('clip poses', () => {
  it('gives every clip a finite value for every joint, at any time', () => {
    for (const clip of AVATAR_CLIPS) {
      for (const t of [0, 0.37, 1.2, 2.4, 9.9]) {
        const pose = clipPose(clip, t);
        for (const j of JOINTS) expect(Number.isFinite(pose[j])).toBe(true);
      }
    }
  });

  it('squats down and back up once every 2.4 s, keeping the feet under the hips', () => {
    const top = clipPose('Squat', 0);
    const bottom = clipPose('Squat', 1.2);
    expect(top.hipsDrop).toBeCloseTo(0);
    expect(bottom.hipsDrop).toBeGreaterThan(0.3);
    expect(bottom.hipsDrop).toBeLessThan(HIP_HEIGHT);
    expect(clipPose('Squat', 2.4).hipsDrop).toBeCloseTo(0);
    // Feet stay put: knee forward from the hips minus the shin's lean equals how far the hips move back.
    const thigh = -bottom.lHip;
    const shin = thigh - bottom.lKnee;
    const ankleForward = BODY.thigh * Math.sin(thigh) - BODY.shin * Math.sin(shin);
    expect(ankleForward).toBeCloseTo(bottom.hipsBack);
  });

  it('brings the spoon up and back down every 3 s while eating', () => {
    expect(clipPose('Eat', 1.5).rElbow).toBeLessThan(clipPose('Eat', 0).rElbow - 0.8);
    expect(clipPose('Eat', 3).rElbow).toBeCloseTo(clipPose('Eat', 0).rElbow);
  });

  it('holds the clipboard arm still while writing', () => {
    expect(clipPose('Write', 0.3).lElbow).toBe(clipPose('Write', 1.7).lElbow);
  });

  it('stays close to rest in Idle', () => {
    for (const t of [0, 1, 2, 3]) {
      const pose = clipPose('Idle', t);
      for (const j of JOINTS) expect(Math.abs(pose[j] - REST_POSE[j])).toBeLessThan(0.15);
    }
  });
});

describe('cross-fades (FR-11.3)', () => {
  it('blends linearly between poses', () => {
    const a = { ...REST_POSE, spine: 0 };
    const b = { ...REST_POSE, spine: 1 };
    expect(blendPoses(a, b, 0.25).spine).toBeCloseTo(0.25);
    expect(blendPoses(a, b, 2).spine).toBe(1);
  });

  it('starts from the pose that was showing: no jump on a clip change', () => {
    const squatting = run(initialAnimState('Squat'), 1.1);
    const before = animPose(squatting);
    const switched = playClip(squatting, 'Write');
    expect(animPose(switched)).toEqual(before);
  });

  it('lands fully on the new clip after CLIP_FADE_SECONDS', () => {
    const switched = playClip(run(initialAnimState('Squat'), 1), 'Eat');
    const done = run(switched, CLIP_FADE_SECONDS + 0.05);
    expect(done.fadeFrom).toBeNull();
    expect(animPose(done)).toEqual(clipPose('Eat', done.time));
  });

  it('is part-way through half-way into the fade', () => {
    const from = run(initialAnimState('Squat'), 1.2);
    const mid = run(playClip(from, 'Idle'), CLIP_FADE_SECONDS / 2);
    const hips = animPose(mid).hipsDrop;
    expect(hips).toBeLessThan(animPose(from).hipsDrop);
    expect(hips).toBeGreaterThan(clipPose('Idle', mid.time).hipsDrop);
  });

  it('does not jump when the clip changes again mid-fade', () => {
    const mid = run(playClip(run(initialAnimState('Squat'), 1), 'Write'), 0.15);
    const before = animPose(mid);
    expect(animPose(playClip(mid, 'Eat'))).toEqual(before);
  });

  it('ignores a request for the clip already playing', () => {
    const state = run(initialAnimState('Eat'), 0.5);
    expect(playClip(state, 'Eat')).toBe(state);
  });

  it('caps a long frame after a pause', () => {
    const switched = playClip(initialAnimState('Idle'), 'Squat');
    expect(stepAnim(switched, 5).fadeFrom).not.toBeNull();
  });
});

describe('shape keys (FR-11.4)', () => {
  it('blends to a new target in about MORPH_BLEND_SECONDS, not instantly', () => {
    const target = { Fat: 1, Muscular: 1 };
    let m = { Fat: 0, Muscular: 0 };
    m = stepMorphs(m, target, 1 / 60);
    expect(m.Fat).toBeLessThan(0.05);
    for (let i = 0; i < Math.round(MORPH_BLEND_SECONDS * 60); i++)
      m = stepMorphs(m, target, 1 / 60);
    expect(m).toEqual(target);
  });

  it('shows the default shape at scale 1, with no belly', () => {
    expect(morphScales(DEFAULT_MORPHS)).toEqual({
      torsoWidth: 1,
      torsoDepth: 1,
      belly: 0,
      shoulders: 1,
      yoke: 1,
      arms: 1,
      legs: 1,
    });
  });

  it('visibly changes the silhouette: a wider waist with Fat, broader shoulders with Muscular', () => {
    const heavy = morphScales({ Fat: 1, Muscular: 0 });
    expect(heavy.torsoWidth).toBeGreaterThanOrEqual(1.3);
    expect(heavy.belly).toBe(1);
    const lean = morphScales({ Fat: 0, Muscular: 0 });
    expect(lean.torsoWidth).toBeLessThanOrEqual(0.7);
    const strong = morphScales({ Fat: 0.5, Muscular: 1 });
    expect(strong.shoulders).toBeGreaterThanOrEqual(1.5);
    expect(strong.arms).toBeGreaterThanOrEqual(1.8);
  });
});
