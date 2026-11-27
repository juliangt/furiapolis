import { describe, expect, it } from 'vitest';
import {
  advanceCooldown,
  advanceInjectCast,
  isCooldownReady,
  startInjectCast,
  type InjectFrameInput,
} from './inject';
import { effectForBand, validateInject, type FrequencyNodeDef } from './frequency';

const CAST_TIME = 0.3; // SPEC 03 §3.2 initial cast time.
const COOLDOWN = 0.5; // SPEC 03 §3.2 initial cooldown.

const input = (overrides: Partial<InjectFrameInput> = {}): InjectFrameInput => ({
  sameTarget: true,
  busy: false,
  ...overrides,
});

// §7 case 2 / §7 case 6 fixtures.
const receiverDef: FrequencyNodeDef = {
  id: 'rx.1',
  role: 'receptor',
  bandsAccepted: ['baja'],
};
const multiBandDef: FrequencyNodeDef = {
  id: 'rx.multi',
  role: 'receptor',
  bandsAccepted: ['media', 'alta'],
  effectByBand: {
    media: { speedScale: 2 },
    alta: { targetState: 'gate.open' },
  },
};
const filledBaja = {
  kind: 'filled' as const,
  sample: { hz: 18.5, phase: 1 as const, band: 'baja' as const, sourceId: 'em.1' },
};
const filledMedia = {
  kind: 'filled' as const,
  sample: { hz: 45, phase: 1 as const, band: 'media' as const, sourceId: 'em.2' },
};

describe('inject cast (SPEC 03 §3.2)', () => {
  it('starts a cast at elapsed 0', () => {
    expect(startInjectCast('rx.1')).toEqual({ receiverId: 'rx.1', elapsed: 0 });
  });

  it('progresses 0→1 over the configured cast time', () => {
    const cast = startInjectCast('rx.1');
    const half = advanceInjectCast(cast, 0.15, input(), CAST_TIME);
    expect(half.step).toEqual({ kind: 'casting', progress: 0.5 });
    expect(half.cast).not.toBeNull();

    const done = advanceInjectCast(half.cast!, 0.15, input(), CAST_TIME);
    expect(done.step).toEqual({ kind: 'completed' });
    expect(done.cast).toBeNull();
  });

  it('completes when elapsed exceeds the cast time in one frame', () => {
    const cast = startInjectCast('rx.1');
    const result = advanceInjectCast(cast, 0.5, input(), CAST_TIME);
    expect(result.step).toEqual({ kind: 'completed' });
  });

  it('commits on press: releasing the button mid-cast does NOT cancel (issue #182 short click)', () => {
    // A normal mouse click (~80–150 ms) is far shorter than the 0.3 s cast:
    // the cast must complete even though `held` went false (commit-on-click).
    const shortClick = advanceInjectCast(startInjectCast('rx.1'), 0.1, input(), CAST_TIME);
    const released = advanceInjectCast(shortClick.cast!, 0.1, input(), CAST_TIME);
    expect(released.step.kind).toBe('casting');
    const done = advanceInjectCast(released.cast!, 0.1, input(), CAST_TIME);
    expect(done.step).toEqual({ kind: 'completed' });
  });

  it('cancels when the aim leaves the receiver (target lost)', () => {
    const result = advanceInjectCast(startInjectCast('rx.1'), 0.1, input({ sameTarget: false }), CAST_TIME);
    expect(result).toEqual({ cast: null, step: { kind: 'cancelled', reason: 'target-lost' } });
  });

  it('cancels with reason busy when the receiver turns busy mid-cast (§7 case 2)', () => {
    const result = advanceInjectCast(startInjectCast('rx.1'), 0.1, input({ busy: true }), CAST_TIME);
    expect(result).toEqual({ cast: null, step: { kind: 'cancelled', reason: 'busy' } });
  });

  it('ranks busy above completion: a busy receiver is never injected even on the completing frame (§7 case 2)', () => {
    const result = advanceInjectCast(
      startInjectCast('rx.1'),
      CAST_TIME, // would complete this frame if not busy
      input({ busy: true }),
      CAST_TIME,
    );
    expect(result.step).toEqual({ kind: 'cancelled', reason: 'busy' });
  });

  it('keeps accumulating elapsed across frames', () => {
    const a = advanceInjectCast(startInjectCast('rx.1'), 0.1, input(), CAST_TIME);
    const b = advanceInjectCast(a.cast!, 0.1, input(), CAST_TIME);
    expect(b.step).toEqual({ kind: 'casting', progress: expect.closeTo(2 / 3) });
    const c = advanceInjectCast(b.cast!, 0.1, input(), CAST_TIME);
    expect(c.step).toEqual({ kind: 'completed' });
  });
});

describe('inject cooldown (SPEC 03 §3.2)', () => {
  it('counts down and clamps at 0', () => {
    expect(advanceCooldown(COOLDOWN, 0.2)).toBeCloseTo(0.3);
    expect(advanceCooldown(COOLDOWN, 1)).toBe(0);
  });

  it('gates injections until the cooldown expires', () => {
    let remaining = COOLDOWN;
    expect(isCooldownReady(remaining)).toBe(false);
    remaining = advanceCooldown(remaining, 0.25);
    expect(isCooldownReady(remaining)).toBe(false);
    remaining = advanceCooldown(remaining, 0.25);
    expect(isCooldownReady(remaining)).toBe(true);
  });
});

describe('validateInject ordering (SPEC 03 §3.2, §7 case 2)', () => {
  it('rejects a busy receiver with reason busy — rejection happens BEFORE any effect call', () => {
    // §7 case 2: the validator is pure and returns before effects run, so a
    // busy receiver's running animation is never touched.
    const result = validateInject({ def: receiverDef, busy: true }, filledBaja, true);
    expect(result).toEqual({ ok: false, reason: 'busy' });
  });

  it('rejects an empty active slot', () => {
    expect(validateInject({ def: receiverDef, busy: false }, { kind: 'empty' }, true))
      .toEqual({ ok: false, reason: 'empty-slot' });
  });

  it('rejects a band outside bandsAccepted', () => {
    expect(validateInject({ def: receiverDef, busy: false }, filledMedia, true))
      .toEqual({ ok: false, reason: 'band-mismatch' });
  });

  it('rejects a non-receptor target', () => {
    const emitterDef: FrequencyNodeDef = { id: 'em.1', role: 'emisor', baseHz: 45 };
    expect(validateInject({ def: emitterDef, busy: false }, filledMedia, true))
      .toEqual({ ok: false, reason: 'not-receptor' });
  });

  it('rejects when out of range (range is checked before the slot)', () => {
    expect(validateInject({ def: receiverDef, busy: false }, { kind: 'empty' }, false))
      .toEqual({ ok: false, reason: 'out-of-range' });
  });

  it('accepts a matching band on an idle receiver', () => {
    expect(validateInject({ def: receiverDef, busy: false }, filledBaja, true)).toEqual({ ok: true });
  });
});

describe('multi-band receivers (SPEC 03 §7 case 6)', () => {
  it('accepts any listed band', () => {
    expect(validateInject({ def: multiBandDef, busy: false }, filledMedia, true)).toEqual({ ok: true });
    const alta = { ...filledMedia, sample: { ...filledMedia.sample, hz: 90, band: 'alta' as const } };
    expect(validateInject({ def: multiBandDef, busy: false }, alta, true)).toEqual({ ok: true });
  });

  it('effectForBand picks the per-band effect from the table', () => {
    expect(effectForBand(multiBandDef, 'media')).toEqual({ speedScale: 2 });
    expect(effectForBand(multiBandDef, 'alta')).toEqual({ targetState: 'gate.open' });
    expect(effectForBand(multiBandDef, 'baja')).toBeUndefined();
  });
});
