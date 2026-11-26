import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  advancePulseReveal,
  beginPulseReveal,
  createPulseRevealTracker,
  getRevealedIds,
  getPulseRevealIntensity,
  isPulseRevealActive,
  notifyPulseReveal,
  pulseRevealIntensityAt,
  pulseRevealWindowCount,
  prunePulseReveal,
  resetPulseReveal,
  selectPulseRevealHits,
  tickPulseReveal,
  type PulseRevealCandidate,
} from './pulseReveal';

const ORIGIN = { x: 0, y: 0, z: 0 };
const HOLD = 1.5;
const FADE = 0.35;

const makeCandidates = (
  entries: Array<[string, number, number]>,
): PulseRevealCandidate[] =>
  entries.map(([id, x, z]) => ({ id, position: [x, 0, z] as [number, number, number] }));

describe('selectPulseRevealHits', () => {
  it('selects candidates within the XZ radius', () => {
    const hits = selectPulseRevealHits(
      ORIGIN,
      10,
      makeCandidates([
        ['near', 3, 4],
        ['edge', 0, 10],
        ['far', 0, 12],
      ]),
    );
    expect(hits).toEqual(['near', 'edge']);
  });

  it('ignores the Y axis (ground-plane radius, RF-057 convention)', () => {
    const hits = selectPulseRevealHits(
      ORIGIN,
      10,
      makeCandidates([
        ['high', 0, 5],
        ['far-xz-high', 9, 0],
      ]),
    );
    expect(hits).toEqual(['high', 'far-xz-high']);
  });

  it('accepts the exact boundary distance', () => {
    const hits = selectPulseRevealHits(ORIGIN, 10, makeCandidates([['boundary', 6, 8]]));
    expect(hits).toEqual(['boundary']);
  });

  it('rejects just past the boundary', () => {
    const hits = selectPulseRevealHits(ORIGIN, 10, makeCandidates([['out', 6.1, 8]]));
    expect(hits).toEqual([]);
  });

  it('returns empty for no candidates', () => {
    expect(selectPulseRevealHits(ORIGIN, 10, [])).toEqual([]);
  });

  it('offsets the origin against candidate positions', () => {
    const hits = selectPulseRevealHits({ x: 100, y: 0, z: 100 }, 5, makeCandidates([['near', 102, 98]]));
    expect(hits).toEqual(['near']);
  });
});

describe('pulseRevealIntensityAt', () => {
  it('is full during the hold window (the 1.5 s reveal)', () => {
    expect(pulseRevealIntensityAt(0, HOLD, FADE)).toBe(1);
    expect(pulseRevealIntensityAt(HOLD, HOLD, FADE)).toBe(1);
    expect(pulseRevealIntensityAt(0.7, HOLD, FADE)).toBe(1);
  });

  it('is 0 before the window starts', () => {
    expect(pulseRevealIntensityAt(-1, HOLD, FADE)).toBe(0);
  });

  it('fades linearly over the fade tail', () => {
    expect(pulseRevealIntensityAt(HOLD + FADE / 2, HOLD, FADE)).toBeCloseTo(0.5);
    expect(pulseRevealIntensityAt(HOLD + FADE * 0.9, HOLD, FADE)).toBeCloseTo(0.1);
  });

  it('is 0 after the fade completes', () => {
    expect(pulseRevealIntensityAt(HOLD + FADE, HOLD, FADE)).toBe(0);
    expect(pulseRevealIntensityAt(HOLD + FADE + 5, HOLD, FADE)).toBe(0);
  });

  it('never exceeds 1 or drops below 0', () => {
    for (let t = -1; t <= HOLD + FADE + 1; t += 0.05) {
      const i = pulseRevealIntensityAt(t, HOLD, FADE);
      expect(i).toBeLessThanOrEqual(1);
      expect(i).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('isPulseRevealActive', () => {
  it('is active during hold and fade, inactive after', () => {
    expect(isPulseRevealActive(0, HOLD, FADE)).toBe(true);
    expect(isPulseRevealActive(HOLD + FADE - 0.01, HOLD, FADE)).toBe(true);
    expect(isPulseRevealActive(HOLD + FADE, HOLD, FADE)).toBe(false);
    expect(isPulseRevealActive(-0.01, HOLD, FADE)).toBe(false);
  });
});

describe('tracker lifecycle', () => {
  it('starts empty', () => {
    const tracker = createPulseRevealTracker();
    expect(tracker.elapsed.size).toBe(0);
  });

  it('beginPulseReveal latches hits at elapsed 0', () => {
    const tracker = createPulseRevealTracker();
    beginPulseReveal(tracker, ['a', 'b']);
    expect(tracker.elapsed.get('a')).toBe(0);
    expect(tracker.elapsed.get('b')).toBe(0);
  });

  it('advancePulseReveal accumulates injectable dt', () => {
    const tracker = createPulseRevealTracker();
    beginPulseReveal(tracker, ['a']);
    advancePulseReveal(tracker, 0.5);
    advancePulseReveal(tracker, 0.25);
    expect(tracker.elapsed.get('a')).toBeCloseTo(0.75);
  });

  it('a second pulse restarts only the hit ids (freshest pulse wins)', () => {
    const tracker = createPulseRevealTracker();
    beginPulseReveal(tracker, ['a', 'b']);
    advancePulseReveal(tracker, 1);
    beginPulseReveal(tracker, ['a']);
    expect(tracker.elapsed.get('a')).toBe(0);
    expect(tracker.elapsed.get('b')).toBeCloseTo(1);
  });

  it('prunePulseReveal drops only expired windows', () => {
    const tracker = createPulseRevealTracker();
    beginPulseReveal(tracker, ['fresh', 'done']);
    advancePulseReveal(tracker, HOLD + FADE);
    beginPulseReveal(tracker, ['fresh']);
    prunePulseReveal(tracker, HOLD, FADE);
    expect(tracker.elapsed.has('fresh')).toBe(true);
    expect(tracker.elapsed.has('done')).toBe(false);
  });
});

describe('singleton (notify / tick / read)', () => {
  beforeEach(() => resetPulseReveal());
  afterEach(() => resetPulseReveal());

  it('notifyPulseReveal selects and latches hits', () => {
    const hits = notifyPulseReveal(
      ORIGIN,
      10,
      makeCandidates([
        ['in', 1, 1],
        ['out', 50, 50],
      ]),
    );
    expect(hits).toEqual(['in']);
    expect(pulseRevealWindowCount()).toBe(1);
  });

  it('tick + read expose full intensity during hold, then fade to 0', () => {
    notifyPulseReveal(ORIGIN, 10, makeCandidates([['m1', 2, 2]]));
    tickPulseReveal(0.1, HOLD, FADE);
    expect(getPulseRevealIntensity('m1')).toBe(1);
    expect(getRevealedIds()).toEqual(['m1']);

    tickPulseReveal(1.3, HOLD, FADE); // 1.4 s elapsed — still inside hold
    expect(getPulseRevealIntensity('m1')).toBe(1);

    tickPulseReveal(0.2, HOLD, FADE); // 1.6 s — inside the fade tail
    const midFade = getPulseRevealIntensity('m1');
    expect(midFade).toBeGreaterThan(0);
    expect(midFade).toBeLessThan(1);
    expect(getRevealedIds()).toEqual(['m1']);

    tickPulseReveal(FADE + 0.5, HOLD, FADE); // past hold + fade
    expect(getPulseRevealIntensity('m1')).toBe(0);
    expect(getRevealedIds()).toEqual([]);
    expect(pulseRevealWindowCount()).toBe(0);
  });

  it('unread ids read 0', () => {
    notifyPulseReveal(ORIGIN, 10, makeCandidates([['m1', 2, 2]]));
    tickPulseReveal(0.1, HOLD, FADE);
    expect(getPulseRevealIntensity('other')).toBe(0);
  });

  it('advancing with dt 0 (paused) freezes the window', () => {
    notifyPulseReveal(ORIGIN, 10, makeCandidates([['m1', 2, 2]]));
    tickPulseReveal(0, HOLD, FADE);
    expect(getPulseRevealIntensity('m1')).toBe(1);
    expect(pulseRevealWindowCount()).toBe(1);
  });

  it('resetPulseReveal clears everything', () => {
    notifyPulseReveal(ORIGIN, 10, makeCandidates([['m1', 2, 2]]));
    resetPulseReveal();
    expect(pulseRevealWindowCount()).toBe(0);
    expect(getRevealedIds()).toEqual([]);
  });
});
