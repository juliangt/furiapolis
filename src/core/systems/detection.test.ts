import { describe, expect, it } from 'vitest';
import {
  capsuleSamplePoints,
  createHysteresisState,
  evaluateDetection,
  hasCapsuleLineOfSight,
  hasLineOfSight,
  isInsideCone,
  isIlluminated,
  stepDetectionHysteresis,
  type HysteresisState,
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

describe('hasLineOfSight (condition 2, point variant)', () => {
  it('is true when the occlusion query reports a clear segment', () => {
    const t = { x: 0, y: 1, z: 8 };
    expect(hasLineOfSight(EYE, t, NEVER_BLOCKED)).toBe(true);
  });

  it('is false when geometry blocks the eye→target ray', () => {
    const t = { x: 0, y: 1, z: 8 };
    expect(hasLineOfSight(EYE, t, ALWAYS_BLOCKED)).toBe(false);
  });
});

// --- E09 part 3: capsule-aware line of sight -------------------------------

const CAPSULE_CENTER = { x: 0, y: 1.0, z: 8 }; // capsule center (h 1.8)
const OFFSETS = WATCHER_DETECTION_CONFIG.capsuleSampleOffsetsM; // [0, 0.6]

/**
 * Occluder that blocks only rays ENTERING below `maxY` (a knee-high wall):
 * models a partial-height blocker without real geometry.
 */
function blockedBelow(maxY: number): OcclusionQuery {
  return (_from, to) => to.y < maxY;
}

describe('capsuleSamplePoints (E09 part 3)', () => {
  it('lifts each offset from the capsule center', () => {
    const samples = capsuleSamplePoints(CAPSULE_CENTER, [0, 0.6]);
    expect(samples).toEqual([
      { x: 0, y: 1.0, z: 8 },
      { x: 0, y: 1.6, z: 8 },
    ]);
  });
});

describe('hasCapsuleLineOfSight (condition 2, capsule-aware)', () => {
  it('passes when every sample ray is clear', () => {
    expect(hasCapsuleLineOfSight(EYE, CAPSULE_CENTER, OFFSETS, NEVER_BLOCKED)).toBe(true);
  });

  it('is hidden only when geometry blocks EVERY sample (full-height wall)', () => {
    expect(hasCapsuleLineOfSight(EYE, CAPSULE_CENTER, OFFSETS, ALWAYS_BLOCKED)).toBe(false);
  });

  it('a knee-high occluder cannot hide a standing capsule (head sample clear)', () => {
    // Blocks rays ending below 1.2 m: center (y 1.0) blocked, head (y 1.6) clear.
    expect(hasCapsuleLineOfSight(EYE, CAPSULE_CENTER, OFFSETS, blockedBelow(1.2))).toBe(true);
  });

  it('a chest-high occluder covering every sample DOES hide the capsule', () => {
    // Blocks rays ending below 1.7 m: center AND head (1.6) both blocked.
    expect(hasCapsuleLineOfSight(EYE, CAPSULE_CENTER, OFFSETS, blockedBelow(1.7))).toBe(false);
  });

  it('corner grazing: one sample grazing the corner keeps sight (shortest path wins)', () => {
    // A wall corner exactly at the head ray: only the head sample is blocked.
    const cornerGrazed: OcclusionQuery = (_from, to) => to.y > 1.5;
    expect(hasCapsuleLineOfSight(EYE, CAPSULE_CENTER, OFFSETS, cornerGrazed)).toBe(true);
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

  it('a knee-high occluder does NOT break LOS to a standing capsule (E09 part 3)', () => {
    // Same target, blocker below chest height: the head sample stays clear.
    const evalKneeHigh = evaluateDetection(EYE, FORWARD, CAPSULE_CENTER, [FOCUS_ACTIVE], blockedBelow(1.2), {
      coneAngle,
      coneDistance,
    });
    expect(evalKneeHigh.lineOfSight).toBe(true);
  });

  it('a full-height occluder breaks LOS to every capsule sample (E09 part 3)', () => {
    const evalWall = evaluateDetection(EYE, FORWARD, CAPSULE_CENTER, [FOCUS_ACTIVE], ALWAYS_BLOCKED, {
      coneAngle,
      coneDistance,
    });
    expect(evalWall.lineOfSight).toBe(false);
  });
});

describe('stepDetectionHysteresis (0.3 s confirm)', () => {
  let s: HysteresisState;
  const advance = (met: boolean, dt = 0.1, grace = 0): { state: HysteresisState; detected: boolean } => {
    const r = stepDetectionHysteresis(s, met, dt, hysteresisS, grace);
    s = r.state;
    return r;
  };

  it('does not confirm before the threshold elapses', () => {
    s = createHysteresisState();
    expect(advance(true).detected).toBe(false);
    expect(advance(true).detected).toBe(false); // 0.2 s accumulated
  });

  it('confirms once the conditions held continuously for the threshold', () => {
    s = createHysteresisState();
    advance(true);
    advance(true);
    expect(advance(true).detected).toBe(true); // 0.3 s accumulated
  });

  it('resets the accumulator when the conditions drop (no release grace)', () => {
    s = createHysteresisState();
    advance(true);
    const dropped = advance(false);
    expect(dropped.state.confirmedS).toBe(0);
    expect(dropped.detected).toBe(false);
    expect(advance(true).detected).toBe(false); // must rebuild the full 0.3 s
  });

  // --- E09 part 3: edge-stable release -----------------------------------

  it('HOLDS detection through single-frame dropouts within the release grace', () => {
    s = createHysteresisState();
    advance(true);
    advance(true);
    advance(true); // confirmed
    // One grazing frame out of the cone border: still detected, no reset.
    const held = advance(false, 1 / 60, 0.1);
    expect(held.detected).toBe(true);
    expect(held.state.confirmedS).toBeGreaterThanOrEqual(hysteresisS);
    // Back inside: continues as confirmed, no rebuild.
    expect(advance(true, 1 / 60, 0.1).detected).toBe(true);
  });

  it('releases only after the release grace elapses CONTINUOUSLY', () => {
    s = createHysteresisState();
    advance(true);
    advance(true);
    advance(true); // confirmed (0.3 s)
    advance(false, 0.06, 0.1); // inside grace → held
    advance(false, 0.06, 0.1); // still inside (0.12 s lost ≤ grace? 0.12 > 0.1 → releases)
    // 0.06 + 0.06 = 0.12 s > 0.1 s grace → released on this frame.
    const s2: HysteresisState = s;
    expect(s2.confirmedS).toBe(0);
    expect(advance(true, 0.1, 0.1).detected).toBe(false); // full re-confirm needed
  });

  it('releases IMMEDIATELY when the grace is exceeded in one frame', () => {
    s = createHysteresisState();
    advance(true);
    advance(true);
    advance(true); // confirmed
    const released = advance(false, 0.25, 0.1);
    expect(released.detected).toBe(false);
    expect(released.state.confirmedS).toBe(0);
  });

  it('a short dropout while NOT yet confirmed still resets (no free accumulation)', () => {
    s = createHysteresisState();
    advance(true);
    advance(true); // 0.2 s, not confirmed
    const r = advance(false, 0.01, 0.1);
    expect(r.state.confirmedS).toBe(0);
    expect(r.detected).toBe(false);
  });
});
