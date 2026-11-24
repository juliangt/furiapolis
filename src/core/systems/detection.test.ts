import { describe, expect, it } from 'vitest';
import {
  evaluateDetection,
  hasLineOfSight,
  isInsideCone,
  isIlluminated,
  stepDetectionHysteresis,
  type OcclusionQuery,
} from './detection';
import { WATCHER_DETECTION_CONFIG, type LightFocusParams } from '@/core/config';

// Reference geometry (XZ plane, eye at height 2.2 — spec prototype room):
// watcher at origin facing +Z, cone 60° × 20 m.
const EYE = { x: 0, y: 2.2, z: 0 };
const FORWARD = { x: 0, y: 0, z: 1 };
const { coneAngle, coneDistance, hysteresisS } = WATCHER_DETECTION_CONFIG;

const NEVER_BLOCKED: OcclusionQuery = () => false;
const ALWAYS_BLOCKED: OcclusionQuery = () => true;

/** One broad focus lighting the +Z half of the room from above/south. */
const FOCUS_ACTIVE: LightFocusParams = {
  origin: [0, 4, -6],
  direction: [0, -0.4, 0.9],
  angle: (120 * Math.PI) / 180,
  distance: 30,
  active: true,
};
const FOCUS_INACTIVE: LightFocusParams = { ...FOCUS_ACTIVE, active: false };

describe('isInsideCone (condition 1)', () => {
  it('accepts a target straight ahead inside the reach', () => {
    expect(isInsideCone(EYE, FORWARD, { x: 0, y: 1, z: 8 }, coneAngle, coneDistance)).toBe(true);
  });

  it('accepts a target just inside the cone border (cos boundary)', () => {
    // 30° off-axis at eye height: the half-angle edge (nudged inside to
    // dodge float error). Same height as the eye keeps the slant in-plane.
    const k = 0.999;
    const x = Math.sin(coneAngle / 2) * 10 * k;
    const z = EYE.z + Math.cos(coneAngle / 2) * 10 * k;
    expect(isInsideCone(EYE, FORWARD, { x, y: EYE.y, z }, coneAngle, coneDistance)).toBe(true);
  });

  it('rejects a target just outside the cone border', () => {
    const a = (coneAngle / 2) * 1.001;
    const x = Math.sin(a) * 10;
    const z = EYE.z + Math.cos(a) * 10;
    expect(isInsideCone(EYE, FORWARD, { x, y: EYE.y, z }, coneAngle, coneDistance)).toBe(false);
  });

  it('rejects a target outside the half-angle', () => {
    const x = Math.sin((coneAngle / 2) * 1.5) * 10;
    const z = Math.cos((coneAngle / 2) * 1.5) * 10;
    expect(isInsideCone(EYE, FORWARD, { x, y: 1, z }, coneAngle, coneDistance)).toBe(false);
  });

  it('rejects a target beyond the cone distance', () => {
    expect(isInsideCone(EYE, FORWARD, { x: 0, y: 1, z: coneDistance + 0.1 }, coneAngle, coneDistance)).toBe(false);
  });

  it('rejects a target behind the watcher', () => {
    expect(isInsideCone(EYE, FORWARD, { x: 0, y: 1, z: -8 }, coneAngle, coneDistance)).toBe(false);
  });
});

describe('hasLineOfSight (condition 2)', () => {
  it('is true when the occlusion query reports a clear segment', () => {
    const t = { x: 0, y: 1, z: 8 };
    expect(hasLineOfSight(EYE, t, NEVER_BLOCKED)).toBe(true);
  });

  it('is false when geometry blocks the eye→target ray', () => {
    const t = { x: 0, y: 1, z: 8 };
    expect(hasLineOfSight(EYE, t, ALWAYS_BLOCKED)).toBe(false);
  });
});

describe('isIlluminated (condition 3)', () => {
  const target = { x: 0, y: 1, z: 4 };

  it('is true inside an active focus volume with clear line', () => {
    expect(isIlluminated(target, [FOCUS_ACTIVE], NEVER_BLOCKED)).toBe(true);
  });

  it('is false outside every focus volume', () => {
    const dark = { x: 25, y: 1, z: 4 }; // far off the focus axis
    expect(isIlluminated(dark, [FOCUS_ACTIVE], NEVER_BLOCKED)).toBe(false);
  });

  it('is false when the only active focus has no line of sight (occluder)', () => {
    expect(isIlluminated(target, [FOCUS_ACTIVE], ALWAYS_BLOCKED)).toBe(false);
  });

  it('is false when all foci are off — a dark corridor hides the target', () => {
    expect(isIlluminated(target, [FOCUS_INACTIVE], NEVER_BLOCKED)).toBe(false);
  });

  it('is true if any of several foci lights the target', () => {
    const narrow = { ...FOCUS_INACTIVE, angle: 0.01, distance: 1 };
    expect(isIlluminated(target, [narrow, FOCUS_ACTIVE], NEVER_BLOCKED)).toBe(true);
  });
});

describe('evaluateDetection (three-condition AND)', () => {
  const target = { x: 0, y: 1, z: 8 }; // in cone, clear line, lit

  it('detects only when cone + LOS + illumination all hold', () => {
    const evalOk = evaluateDetection(EYE, FORWARD, target, [FOCUS_ACTIVE], NEVER_BLOCKED, {
      coneAngle,
      coneDistance,
    });
    expect(evalOk).toEqual({ inCone: true, lineOfSight: true, illuminated: true, conditionsMet: true });
  });

  it('fails when the target is unlit (inside cone + clear line)', () => {
    const evalDark = evaluateDetection(EYE, FORWARD, target, [FOCUS_INACTIVE], NEVER_BLOCKED, {
      coneAngle,
      coneDistance,
    });
    expect(evalDark).toEqual({ inCone: true, lineOfSight: true, illuminated: false, conditionsMet: false });
  });

  it('fails when an occluder breaks line of sight', () => {
    const evalBlocked = evaluateDetection(EYE, FORWARD, target, [FOCUS_ACTIVE], ALWAYS_BLOCKED, {
      coneAngle,
      coneDistance,
    });
    expect(evalBlocked.conditionsMet).toBe(false);
    expect(evalBlocked.inCone).toBe(true);
    expect(evalBlocked.lineOfSight).toBe(false);
  });

  it('skips raycasts when the target is outside the cone (lazy conditions)', () => {
    let casts = 0;
    const counting: OcclusionQuery = () => {
      casts += 1;
      return false;
    };
    const behind = { x: 0, y: 1, z: -8 };
    const evalBehind = evaluateDetection(EYE, FORWARD, behind, [FOCUS_ACTIVE], counting, {
      coneAngle,
      coneDistance,
    });
    expect(evalBehind.inCone).toBe(false);
    expect(casts).toBe(0); // cone gate short-circuits the occlusion work
  });
});

describe('stepDetectionHysteresis (0.3 s confirm)', () => {
  it('does not confirm before the threshold elapses', () => {
    let r = stepDetectionHysteresis(0, true, 0.1, hysteresisS);
    expect(r.detected).toBe(false);
    r = stepDetectionHysteresis(r.elapsedS, true, 0.1, hysteresisS);
    expect(r.detected).toBe(false); // 0.2 s accumulated
  });

  it('confirms once the conditions held continuously for the threshold', () => {
    let r = stepDetectionHysteresis(0, true, 0.1, hysteresisS);
    r = stepDetectionHysteresis(r.elapsedS, true, 0.1, hysteresisS);
    r = stepDetectionHysteresis(r.elapsedS, true, 0.1, hysteresisS);
    expect(r.detected).toBe(true); // 0.3 s accumulated
  });

  it('resets the accumulator the first frame the conditions drop', () => {
    let r = stepDetectionHysteresis(0.1, true, 0.1, hysteresisS);
    expect(r.detected).toBe(false);
    r = stepDetectionHysteresis(r.elapsedS, false, 0.1, hysteresisS);
    expect(r.elapsedS).toBe(0);
    expect(r.detected).toBe(false);
    r = stepDetectionHysteresis(r.elapsedS, true, 0.1, hysteresisS);
    expect(r.detected).toBe(false); // must rebuild the full 0.3 s
  });
});
