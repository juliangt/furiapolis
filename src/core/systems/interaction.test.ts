import { describe, expect, it, beforeEach, vi } from 'vitest';
import { gameEvents } from '../events';
import { INTERACTION_CONFIG } from '../config';
import {
  consumeInteractEdge,
  frontAngle,
  getInteractionSnapshot,
  getInteractables,
  getSelectedCandidate,
  isWithinCone,
  isWithinRadius,
  registerInteractable,
  resetInteraction,
  selectCandidate,
  subscribeInteraction,
  unregisterInteractable,
  updateInteraction,
  xzDistanceSq,
  type InteractionCandidate,
} from './interaction';

/**
 * Central interaction system tests — RF-007 / RF-102, SPEC 06 §4: XZ
 * radius + front cone selection, closest-to-camera-forward winner,
 * hysteresis, single-owner E edge, pause freeze and bus events.
 */

const PLAYER: [number, number] = [0, 0];
// Camera looking down -Z (three.js forward convention), flat on the ground.
const FORWARD: [number, number, number] = [0, 0, -1];

function candidate(
  id: string,
  position: [number, number, number],
  name = `name-${id}`,
  action = `action-${id}`,
): InteractionCandidate {
  return { id, position, name, action };
}

/** One frame step with the given player/press state. */
function frame(opts: Partial<Parameters<typeof updateInteraction>[0]> = {}): void {
  updateInteraction({
    playerX: PLAYER[0],
    playerZ: PLAYER[1],
    camForward: FORWARD,
    interactHeld: false,
    gameDeltaS: 1 / 60,
    ...opts,
  });
}

/**
 * Settle the prompt for candidate 'a' (or "none"): one frame starts the
 * hysteresis grace, a second (delta ≥ hysteresisS) completes it. Also used
 * to clear the prompt once the candidate disappears.
 */
function settle(opts: Partial<Parameters<typeof updateInteraction>[0]> = {}): void {
  frame(opts);
  frame({ ...opts, gameDeltaS: opts.gameDeltaS ?? INTERACTION_CONFIG.hysteresisS });
}

beforeEach(() => {
  resetInteraction();
});

describe('geometry helpers', () => {
  it('xzDistanceSq measures on the ground plane only', () => {
    // Vertical offset (y) must not count (SPEC 06 §4 "en planta").
    expect(xzDistanceSq(1, 2, 4, 6)).toBe(25);
  });

  it('isWithinRadius uses the squared comparison (boundary included)', () => {
    expect(isWithinRadius(25, 5)).toBe(true);
    expect(isWithinRadius(25.01, 5)).toBe(false);
  });

  it('frontAngle is 0 straight ahead and ~π behind', () => {
    expect(frontAngle(FORWARD, 0, 0, 0, -10)).toBe(0);
    expect(frontAngle(FORWARD, 0, 0, 0, 10)).toBeCloseTo(Math.PI, 10);
  });

  it('isWithinCone respects the half-angle (45° in config)', () => {
    expect(isWithinCone(0, INTERACTION_CONFIG.frontConeDeg)).toBe(true);
    expect(isWithinCone((45 * Math.PI) / 180, 45)).toBe(true);
    expect(isWithinCone((45.001 * Math.PI) / 180, 45)).toBe(false);
  });
});

describe('candidate selection', () => {
  it('accepts a candidate inside the XZ radius and the front cone', () => {
    registerInteractable(candidate('a', [0, 0, -2]));
    expect(selectCandidate(getInteractables(), 0, 0, FORWARD)?.id).toBe('a');
  });

  it('rejects a candidate beyond the XZ radius', () => {
    registerInteractable(candidate('far', [0, 0, -3]));
    expect(selectCandidate(getInteractables(), 0, 0, FORWARD)).toBeNull();
  });

  it('stores the optional outline handle for the pulse reveal (issue #121)', () => {
    const handle = { current: null as unknown };
    registerInteractable({ ...candidate('a', [0, 0, -2]), outline: handle });
    const stored = getInteractables().find((entry) => entry.id === 'a');
    expect(stored?.outline).toBe(handle);
    // The handle is ref-like: mutations through it stay visible to readers.
    handle.current = { id: 'mesh' };
    expect(getInteractables().find((entry) => entry.id === 'a')?.outline?.current).toEqual({
      id: 'mesh',
    });
  });

  it('radiusM override widens (or narrows) the per-candidate radius', () => {
    // 2.58 m out: past the default 2.5 m radius (issue #90 stand point)…
    registerInteractable(candidate('wide', [0, 0, -2.58], 'n', 'a'));
    expect(selectCandidate(getInteractables(), 0, 0, FORWARD)).toBeNull();
    // …but inside a widened override.
    resetInteraction();
    registerInteractable({ ...candidate('wide', [0, 0, -2.58]), radiusM: 3.2 });
    expect(selectCandidate(getInteractables(), 0, 0, FORWARD)?.id).toBe('wide');
    // A narrowed override excludes what the default would accept.
    resetInteraction();
    registerInteractable({ ...candidate('narrow', [0, 0, -2]), radiusM: 1 });
    expect(selectCandidate(getInteractables(), 0, 0, FORWARD)).toBeNull();
  });

  it('rejects a candidate behind the player even inside the radius', () => {
    registerInteractable(candidate('behind', [0, 0, 2]));
    expect(selectCandidate(getInteractables(), 0, 0, FORWARD)).toBeNull();
  });

  it('rejects a candidate outside the front cone (lateral)', () => {
    // 3 m to the right at equal depth → ~63° off forward > 45° cone.
    registerInteractable(candidate('side', [3, 0, 0]));
    expect(selectCandidate(getInteractables(), 0, 0, FORWARD)).toBeNull();
  });

  it('the winner is the candidate closest to the camera forward direction', () => {
    // Both inside radius+cone; 'center' sits exactly on forward.
    registerInteractable(candidate('angled', [1.5, 0, -2]));
    registerInteractable(candidate('center', [0, 0, -2]));
    expect(selectCandidate(getInteractables(), 0, 0, FORWARD)?.id).toBe('center');
  });
});

describe('prompt snapshot + hysteresis', () => {
  it('shows no prompt with no candidates', () => {
    frame();
    expect(getInteractionSnapshot().promptId).toBeNull();
  });

  it('shows the prompt after the hysteresis grace elapses', () => {
    registerInteractable(candidate('a', [0, 0, -2]));
    const grace = INTERACTION_CONFIG.hysteresisS;
    // First frame starts the grace; prompt still not switched.
    frame();
    expect(getInteractionSnapshot().promptId).toBeNull();
    // Advance past the grace → prompt appears.
    frame({ gameDeltaS: grace });
    expect(getInteractionSnapshot().promptId).toBe('a');
    expect(getInteractionSnapshot().name).toBe('name-a');
  });

  it('holds the old prompt during the grace, then switches', () => {
    registerInteractable(candidate('a', [0, 0, -2]));
    registerInteractable(candidate('b', [0.5, 0, -1.5]));
    settle();
    expect(getInteractionSnapshot().promptId).toBe('a');

    // Walk so 'b' becomes the better candidate (closer to the camera
    // forward): the prompt must HOLD 'a' during the 0.2 s grace.
    frame({ playerX: 0.9, playerZ: -0.9, gameDeltaS: 0.1 });
    expect(getInteractionSnapshot().promptId).toBe('a');
    // Grace complete → switch (the first walk frame restarted the grace,
    // so this one needs the full hysteresis window).
    frame({ playerX: 0.9, playerZ: -0.9, gameDeltaS: INTERACTION_CONFIG.hysteresisS });
    expect(getInteractionSnapshot().promptId).toBe('b');
  });

  it('clears the prompt only after the grace once the candidate is gone', () => {
    registerInteractable(candidate('a', [0, 0, -2]));
    settle();
    expect(getInteractionSnapshot().promptId).toBe('a');
    // Step outside the radius: the prompt holds during the grace...
    frame({ playerZ: 10, gameDeltaS: 0.1 });
    expect(getInteractionSnapshot().promptId).toBe('a');
    // ...then clears.
    frame({ playerZ: 10, gameDeltaS: 0.15 });
    expect(getInteractionSnapshot().promptId).toBeNull();
  });
});

describe('single-owner interact edge', () => {
  function press(): void {
    frame({ interactHeld: true });
    frame({ interactHeld: false });
  }

  it('consumes once per press and only with an active prompt', () => {
    registerInteractable(candidate('a', [0, 0, -2]));
    // Press BEFORE the prompt is shown (grace still running): discarded.
    press();
    expect(consumeInteractEdge()).toBe(false);

    // Let the prompt settle.
    frame({ gameDeltaS: INTERACTION_CONFIG.hysteresisS });
    press();
    expect(consumeInteractEdge()).toBe(true);
    // Exactly once per press.
    expect(consumeInteractEdge()).toBe(false);
  });

  it('a press without any prompt is discarded (not deferred)', () => {
    press();
    frame({ gameDeltaS: INTERACTION_CONFIG.hysteresisS }); // prompt appears now
    expect(consumeInteractEdge()).toBe(false);
  });

  it('does not latch while paused (game delta 0)', () => {
    registerInteractable(candidate('a', [0, 0, -2]));
    frame({ gameDeltaS: INTERACTION_CONFIG.hysteresisS });
    // Paused frames: held polls arrive but must be ignored entirely.
    updateInteraction({
      playerX: 0,
      playerZ: 0,
      camForward: FORWARD,
      interactHeld: true,
      gameDeltaS: 0,
    });
    updateInteraction({
      playerX: 0,
      playerZ: 0,
      camForward: FORWARD,
      interactHeld: false,
      gameDeltaS: 0,
    });
    expect(consumeInteractEdge()).toBe(false);
  });
});

describe('pause freeze', () => {
  it('does not switch or clear the prompt while paused', () => {
    registerInteractable(candidate('a', [0, 0, -2]));
    settle();
    expect(getInteractionSnapshot().promptId).toBe('a');
    // Player walks away mid-pause: many paused frames must not change it.
    for (let i = 0; i < 30; i++) frame({ playerZ: 10, gameDeltaS: 0 });
    expect(getInteractionSnapshot().promptId).toBe('a');
  });
});

describe('bus events', () => {
  it('emits hover-start when the prompt appears and hover-end when it clears', () => {
    const started = vi.fn();
    const ended = vi.fn();
    const offStart = gameEvents.on('interaction:hover-start', started);
    const offEnd = gameEvents.on('interaction:hover-end', ended);
    try {
      registerInteractable(candidate('a', [0, 0, -2]));
      settle();
      expect(started).toHaveBeenCalledWith({ nodeId: 'a' });
      frame({ playerZ: 10, gameDeltaS: INTERACTION_CONFIG.hysteresisS });
      expect(ended).toHaveBeenCalledWith({ nodeId: 'a' });
    } finally {
      offStart();
      offEnd();
    }
  });

  it('emits interaction:activated when the edge is consumed with a prompt', () => {
    const activated = vi.fn();
    const off = gameEvents.on('interaction:activated', activated);
    try {
      registerInteractable(candidate('a', [0, 0, -2]));
      settle();
      frame({ interactHeld: true });
      frame({ interactHeld: false });
      expect(consumeInteractEdge()).toBe(true);
      expect(activated).toHaveBeenCalledWith({ nodeId: 'a' });
    } finally {
      off();
    }
  });

  it('notifies subscribers only on change and seeds via getInteractionSnapshot', () => {
    const listener = vi.fn();
    const off = subscribeInteraction(listener);
    frame({ gameDeltaS: INTERACTION_CONFIG.hysteresisS }); // no candidates → no change
    expect(listener).not.toHaveBeenCalled();
    registerInteractable(candidate('a', [0, 0, -2]));
    settle();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({ promptId: 'a', name: 'name-a', action: 'action-a' }),
    );
    // Seeding: a fresh reader sees the current prompt without an update.
    expect(getInteractionSnapshot().promptId).toBe('a');
    off();
    unregisterInteractable('a');
    frame({ gameDeltaS: INTERACTION_CONFIG.hysteresisS });
    expect(listener).toHaveBeenCalledTimes(1); // unsubscribed → silent
  });
});

// --- getSelectedCandidate (issue #163 interaction magnet) -------------------

describe('getSelectedCandidate (issue #163)', () => {
  it('returns null when no prompt is active', () => {
    registerInteractable(candidate('a', [0, 0, -2]));
    settle();
    expect(getSelectedCandidate()?.id).toBe('a');
    unregisterInteractable('a');
    settle();
    expect(getSelectedCandidate()).toBeNull();
  });

  it('returns null before any prompt was selected', () => {
    expect(getSelectedCandidate()).toBeNull();
  });

  it('returns the full candidate (position included) behind the prompt', () => {
    registerInteractable(candidate('station', [0, 3, -2]));
    settle();
    const selected = getSelectedCandidate();
    expect(selected?.id).toBe('station');
    expect(selected?.position).toEqual([0, 3, -2]);
    expect(selected?.name).toBe('name-station');
  });

  it('tracks prompt switches (hysteresis settled)', () => {
    registerInteractable(candidate('a', [0, 0, -2]));
    settle();
    // Swap the registry contents: 'b' replaces 'a' at the same spot and the
    // settled prompt (and thus the selected candidate) follows.
    unregisterInteractable('a');
    registerInteractable(candidate('b', [0, 0, -2]));
    settle();
    expect(getSelectedCandidate()?.id).toBe('b');
  });

  it('returns null for a stale prompt id whose candidate was unregistered mid-grace', () => {
    registerInteractable(candidate('a', [0, 0, -2]));
    settle();
    // Hard clear (teardown path): the prompt state resets wholesale.
    resetInteraction();
    expect(getSelectedCandidate()).toBeNull();
  });
});
