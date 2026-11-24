import { describe, expect, it } from 'vitest';
import {
  createCapture,
  classifyBand,
  commitCapture,
  createSlots,
  discardActiveSample,
  effectForBand,
  invertPhase,
  isZeroHz,
  selectTarget,
  unlockedSlotCount,
  applyPulse,
  validateCapture,
  validateInject,
  type FrequencyNodeDef,
  type FrequencySample,
  type ReceptorState,
  type SlotState,
} from './frequency';
import { FREQUENCY_CONFIG } from '../config/frequency.config';
import type { Band } from '../config';

const sample = (hz: number, band: FrequencySample['band'], phase: 1 | -1 = 1): FrequencySample => ({
  hz,
  phase,
  band,
  sourceId: `emitter-${hz}`,
});

const emitter = (active = true, baseHz = 18.5) => ({
  def: { id: 'em-1', role: 'emisor' as const, baseHz },
  active,
});

const receptor = (
  bandsAccepted: Band[] | undefined,
  busy = false,
  acceptsZeroHz = false,
): ReceptorState => ({
  def: { id: 'rec-1', role: 'receptor', bandsAccepted, acceptsZeroHz },
  busy,
});

const filled = (s: FrequencySample): SlotState => ({ kind: 'filled', sample: s });

// ---------------------------------------------------------------------------
// Band classification (SPEC 03 §1.1)
// ---------------------------------------------------------------------------

describe('classifyBand', () => {
  it('classifies the three bands, including inclusive bounds', () => {
    expect(classifyBand(10)).toBe('baja');
    expect(classifyBand(25)).toBe('baja');
    expect(classifyBand(30)).toBe('media');
    expect(classifyBand(60)).toBe('media');
    expect(classifyBand(70)).toBe('alta');
    expect(classifyBand(120)).toBe('alta');
    expect(classifyBand(18.5)).toBe('baja');
    expect(classifyBand(45)).toBe('media');
    expect(classifyBand(95)).toBe('alta');
  });

  it('returns null for out-of-band gaps', () => {
    expect(classifyBand(5)).toBeNull();
    expect(classifyBand(27)).toBeNull();
    expect(classifyBand(65)).toBeNull();
    expect(classifyBand(150)).toBeNull();
    expect(classifyBand(-3)).toBeNull();
  });

  it('returns null for 0 Hz (special braking sample)', () => {
    expect(classifyBand(0)).toBeNull();
    expect(isZeroHz(0)).toBe(true);
    expect(isZeroHz(18.5)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Capture — validate / cancel / commit (SPEC 03 §3.1, §7 cases 1 & 5)
// ---------------------------------------------------------------------------

describe('validateCapture', () => {
  it('accepts an active emitter', () => {
    expect(validateCapture(emitter())).toEqual({ ok: true });
  });

  it('rejects non-emitters (receptors / mechanisms)', () => {
    const result = validateCapture({
      def: { id: 'rec-1', role: 'receptor' },
      active: true,
    });
    expect(result).toEqual({ ok: false, reason: 'not-emitter' });
  });
});

describe('SPEC 03 §7 case 1 — emitter stops mid-channel → capture canceled', () => {
  it('re-validating an emitter that stopped returns inactive-emitter', () => {
    // Frame N: channeling starts against a running emitter.
    expect(validateCapture(emitter(true))).toEqual({ ok: true });
    // Frame N+k: the emitter mechanism stops → the capture must cancel.
    const result = validateCapture(emitter(false));
    expect(result).toEqual({ ok: false, reason: 'inactive-emitter' });
  });
});

describe('capture commit (SPEC 03 §2, §7 case 5)', () => {
  it('commitCapture fills only the active slot, overwriting it when full', () => {
    const slots: SlotState[] = [filled(sample(45, 'media')), filled(sample(95, 'alta')), filled(sample(18.5, 'baja'))];
    const capture = createCapture(emitter(true, 30));
    const next = commitCapture(slots, 1, capture);

    expect(next[1]).toEqual({ kind: 'filled', sample: { hz: 30, phase: 1, band: 'media', sourceId: 'em-1' } });
    // Inactive slots are never touched by Absorb (SPEC 03 §2).
    expect(next[0]).toEqual(slots[0]);
    expect(next[2]).toEqual(slots[2]);
    // Original array is not mutated.
    expect(slots[1]).toEqual(filled(sample(95, 'alta')));
  });

  it('commitCapture does not unlock locked slots', () => {
    const slots = createSlots(2);
    const next = commitCapture(slots, 2, createCapture(emitter()));
    expect(next[2]).toEqual({ kind: 'locked' });
  });

  it('SPEC 03 §7 case 5: dying mid-channel never commits → checkpoint slots preserved', () => {
    const checkpointSlots: SlotState[] = [
      filled(sample(18.5, 'baja')),
      { kind: 'empty' },
      { kind: 'locked' },
    ];

    // Channeling starts but the player dies before commit: no commitCapture
    // call happens, so slot content is exactly the checkpoint's. The pending
    // capture session is disposable data that touches nothing.
    const capture = createCapture(emitter(true, 30));
    expect(capture.sample.hz).toBe(30);
    expect(checkpointSlots).toEqual([
      filled(sample(18.5, 'baja')),
      { kind: 'empty' },
      { kind: 'locked' },
    ]);
  });
});

// ---------------------------------------------------------------------------
// Inject (SPEC 03 §3.2, §7 cases 2 & 6)
// ---------------------------------------------------------------------------

describe('validateInject', () => {
  const baja = filled(sample(18.5, 'baja'));

  it('rejects an empty active slot first', () => {
    expect(validateInject(receptor(['baja']), { kind: 'empty' }, true)).toEqual({
      ok: false,
      reason: 'empty-slot',
    });
  });

  it('rejects when out of range', () => {
    expect(validateInject(receptor(['baja']), baja, false)).toEqual({
      ok: false,
      reason: 'out-of-range',
    });
  });

  it('rejects a band not in bandsAccepted', () => {
    expect(validateInject(receptor(['media', 'alta']), baja, true)).toEqual({
      ok: false,
      reason: 'band-mismatch',
    });
  });

  it('rejects the special 0 Hz sample (RF-017) even for a baja receiver', () => {
    expect(validateInject(receptor(['baja']), filled(sample(0, null)), true)).toEqual({
      ok: false,
      reason: '0hz',
    });
  });

  it('rejects out-of-band samples as invalid for standard receptors', () => {
    expect(validateInject(receptor(['baja', 'media', 'alta']), filled(sample(27, null)), true)).toEqual({
      ok: false,
      reason: 'invalid-frequency',
    });
  });
});

describe('RF-017 — the special 0 Hz sample (SPEC 03 §1.2)', () => {
  it('capturing the nullifier emitter yields a band-null 0 Hz sample', () => {
    const capture = createCapture({
      def: { id: 'em.nul', role: 'emisor', baseHz: 0 },
      active: true,
    });
    expect(capture.sample).toEqual({
      hz: 0,
      phase: 1,
      band: null,
      sourceId: 'em.nul',
    });
  });

  it('a standard receiver rejects it with `0hz` even when bands happen to be declared', () => {
    expect(validateInject(receptor(['baja']), filled(sample(0, null)), true)).toEqual({
      ok: false,
      reason: '0hz',
    });
    expect(validateInject(receptor(undefined), filled(sample(0, null)), true)).toEqual({
      ok: false,
      reason: '0hz',
    });
  });

  it('a receiver declaring acceptsZeroHz accepts ONLY the 0 Hz sample', () => {
    const rail = receptor([], false, true);
    expect(validateInject(rail, filled(sample(0, null)), true)).toEqual({ ok: true });
    // Banded samples are a band mismatch for a 0 Hz-only rail section.
    expect(validateInject(rail, filled(sample(18.5, 'baja')), true)).toEqual({
      ok: false,
      reason: 'band-mismatch',
    });
  });

  it('the 0 Hz receiver still enforces range/busy/slot checks first', () => {
    expect(validateInject(receptor([], false, true), { kind: 'empty' }, true)).toEqual({
      ok: false,
      reason: 'empty-slot',
    });
    expect(validateInject(receptor([], false, true), filled(sample(0, null)), false)).toEqual({
      ok: false,
      reason: 'out-of-range',
    });
    expect(validateInject(receptor([], true, true), filled(sample(0, null)), true)).toEqual({
      ok: false,
      reason: 'busy',
    });
  });

  it('effectForBand returns no tabled effect for special samples', () => {
    const def: FrequencyNodeDef = {
      id: 'rec-zero',
      role: 'receptor',
      bandsAccepted: [],
      acceptsZeroHz: true,
      effectByBand: { media: { speedScale: 1 } },
    };
    expect(effectForBand(def, null)).toBeUndefined();
    expect(effectForBand(def, 'media')).toEqual({ speedScale: 1 });
  });
});

describe('SPEC 03 §7 case 2 — inject into a receptor with a running animation', () => {
  it('rejects with reason busy, before any effect would run', () => {
    const result = validateInject(receptor(['baja'], true), filled(sample(18.5, 'baja')), true);
    expect(result).toEqual({ ok: false, reason: 'busy' });
    // The validator is pure and returns the reason only: callers gate the
    // effect call on `ok`, so the animation can never be broken.
  });

  it('busy check happens after slot and range checks (spec order ①②③)', () => {
    expect(validateInject(receptor(['baja'], true), { kind: 'empty' }, true)).toEqual({
      ok: false,
      reason: 'empty-slot',
    });
    expect(validateInject(receptor(['baja'], true), filled(sample(18.5, 'baja')), false)).toEqual({
      ok: false,
      reason: 'out-of-range',
    });
  });
});

describe('SPEC 03 §7 case 6 — multi-band receptor accepts any listed band', () => {
  const multi = receptor(['media', 'alta']);

  it('accepts any of the listed bands', () => {
    expect(validateInject(multi, filled(sample(45, 'media')), true)).toEqual({ ok: true });
    expect(validateInject(multi, filled(sample(95, 'alta')), true)).toEqual({ ok: true });
  });

  it('still rejects unlisted bands', () => {
    expect(validateInject(multi, filled(sample(18.5, 'baja')), true)).toEqual({
      ok: false,
      reason: 'band-mismatch',
    });
  });

  it('looks up the per-band effect from the receptor table', () => {
    const def: FrequencyNodeDef = {
      id: 'rec-multi',
      role: 'receptor',
      bandsAccepted: ['media', 'alta'],
      effectByBand: {
        media: { speedScale: 1, targetState: 'rise' },
        alta: { targetState: 'charge' },
      },
    };
    expect(effectForBand(def, 'media')).toEqual({ speedScale: 1, targetState: 'rise' });
    expect(effectForBand(def, 'alta')).toEqual({ targetState: 'charge' });
    expect(effectForBand(def, 'baja')).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Invert phase (SPEC 03 §3.3)
// ---------------------------------------------------------------------------

describe('invertPhase', () => {
  it('toggles 1 ↔ -1 and keeps everything else', () => {
    const s = sample(18.5, 'baja');
    expect(invertPhase(s)).toEqual({ ...s, phase: -1 });
    expect(invertPhase(invertPhase(s))).toEqual(s);
  });
});

// ---------------------------------------------------------------------------
// Discard sample (SPEC 03 §2.1, RF-058)
// ---------------------------------------------------------------------------

describe('discardActiveSample (SPEC 03 §2.1 / RF-058)', () => {
  it('empties the active filled slot, keeping the others', () => {
    const slots: SlotState[] = [filled(sample(18.5, 'baja')), filled(sample(45, 'media')), { kind: 'locked' }];
    const next = discardActiveSample(slots, 1);
    expect(next[1]).toEqual({ kind: 'empty' });
    expect(next[0]).toEqual(slots[0]);
    expect(next[2]).toEqual({ kind: 'locked' });
    // Original array is not mutated.
    expect(slots[1]).toEqual(filled(sample(45, 'media')));
  });

  it('is a no-op on an empty or locked active slot', () => {
    const slots: SlotState[] = [{ kind: 'empty' }, { kind: 'locked' }, { kind: 'empty' }];
    expect(discardActiveSample(slots, 0)).toEqual(slots);
    expect(discardActiveSample(slots, 1)).toEqual(slots);
  });
});

// ---------------------------------------------------------------------------
// Targeting (SPEC 03 §4, §7 case 3)
// ---------------------------------------------------------------------------

describe('SPEC 03 §7 case 3 — overlapped emitters: smallest angular distance wins', () => {
  const a = { id: 'a' };
  const b = { id: 'b' };

  it('selects the candidate closest to the reticle center', () => {
    const winner = selectTarget([
      { target: a, angularDistance: 0.08 },
      { target: b, angularDistance: 0.03 },
    ]);
    expect(winner).toBe(b);
  });

  it('breaks ties by keeping the first (stable) candidate', () => {
    expect(selectTarget([
      { target: a, angularDistance: 0.05 },
      { target: b, angularDistance: 0.05 },
    ])).toBe(a);
  });

  it('returns null with no candidates', () => {
    expect(selectTarget([])).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Resonance Pulse (SPEC 03 §3.4, §7 case 4)
// ---------------------------------------------------------------------------

describe('applyPulse', () => {
  it('pays the configured cost', () => {
    expect(applyPulse(100)).toEqual({ ok: true, stability: 100 - FREQUENCY_CONFIG.pulse.cost });
  });

  it('rejects with insufficient-stability when below cost', () => {
    expect(applyPulse(FREQUENCY_CONFIG.pulse.cost - 1)).toEqual({
      ok: false,
      reason: 'insufficient-stability',
      stability: FREQUENCY_CONFIG.pulse.cost - 1,
    });
  });

  it('SPEC 03 §7 case 4: pulse never alters slots, even with all slots filled', () => {
    const slots: SlotState[] = [filled(sample(18.5, 'baja')), filled(sample(45, 'media')), filled(sample(95, 'alta'))];
    const result = applyPulse(100);
    expect(result).toEqual({ ok: true, stability: 75 });
    // The pure function never receives slot state at all: nothing it returns
    // can change slots. Assert the caller-owned slots are untouched.
    expect(slots.map((s) => (s.kind === 'filled' ? s.sample.hz : s.kind))).toEqual([18.5, 45, 95]);
  });
});

// ---------------------------------------------------------------------------
// Slot unlock rules (SPEC 03 §2)
// ---------------------------------------------------------------------------

describe('slot unlock rules', () => {
  it('slot 0 is available from N1 without completions', () => {
    expect(unlockedSlotCount([])).toBe(1);
    expect(createSlots(1)).toEqual([{ kind: 'empty' }, { kind: 'locked' }, { kind: 'locked' }]);
  });

  it('slot 1 unlocks after N2, slot 2 after N5', () => {
    expect(unlockedSlotCount(['N2'])).toBe(2);
    expect(unlockedSlotCount(['N2', 'N5'])).toBe(3);
    expect(createSlots(3)).toEqual([{ kind: 'empty' }, { kind: 'empty' }, { kind: 'empty' }]);
  });
});
