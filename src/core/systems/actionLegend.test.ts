import { describe, expect, it } from 'vitest';
import { resolveActionLegend, type ActionLegendInput } from './actionLegend';

/** Baseline input: idle reticle, unlocked tool, nothing in progress. */
const base: ActionLegendInput = {
  targetingState: 'idle',
  targetKind: null,
  toolLocked: false,
  capturing: false,
  injecting: false,
  pulseCharging: false,
  activeSlotFilled: false,
  pulseReady: false,
};

const statesOf = (input: ActionLegendInput) =>
  Object.fromEntries(resolveActionLegend(input).map((entry) => [entry.id, entry.state])) as Record<
    string,
    string
  >;

describe('resolveActionLegend (issue #185)', () => {
  it('starts everything idle when nothing applies', () => {
    expect(statesOf(base)).toEqual({
      absorb: 'idle',
      inject: 'idle',
      invert: 'idle',
      pulse: 'idle',
    });
  });

  it('returns the four entries in display order absorb → inject → invert → pulse', () => {
    expect(resolveActionLegend(base).map((entry) => entry.id)).toEqual([
      'absorb',
      'inject',
      'invert',
      'pulse',
    ]);
  });

  it('highlights absorb only while hovering an emitter', () => {
    expect(statesOf({ ...base, targetingState: 'hovering', targetKind: 'emitter' }).absorb).toBe(
      'ready',
    );
    // Hovering a receiver must NOT highlight absorb (it highlights inject).
    expect(statesOf({ ...base, targetingState: 'hovering', targetKind: 'receiver' }).absorb).toBe(
      'idle',
    );
    // A hovering emitter in a rejected / locked-in-range reticle state is not "ready".
    expect(
      statesOf({ ...base, targetingState: 'rejected', targetKind: 'emitter' }).absorb,
    ).toBe('idle');
    // targetKind without the hovering state is not enough either.
    expect(statesOf({ ...base, targetKind: 'emitter' }).absorb).toBe('idle');
  });

  it('highlights inject only while hovering a receiver', () => {
    expect(statesOf({ ...base, targetingState: 'hovering', targetKind: 'receiver' }).inject).toBe(
      'ready',
    );
    expect(statesOf({ ...base, targetingState: 'hovering', targetKind: 'emitter' }).inject).toBe(
      'idle',
    );
  });

  it('marks in-progress actions active regardless of the reticle', () => {
    expect(statesOf({ ...base, capturing: true }).absorb).toBe('active');
    expect(statesOf({ ...base, injecting: true }).inject).toBe('active');
    expect(statesOf({ ...base, pulseCharging: true }).pulse).toBe('active');
  });

  it('highlights invert only when the active slot holds a sample', () => {
    expect(statesOf({ ...base, activeSlotFilled: true }).invert).toBe('ready');
    expect(statesOf(base).invert).toBe('idle');
  });

  it('shows pulse ready only when charged and available', () => {
    expect(statesOf({ ...base, pulseReady: true }).pulse).toBe('ready');
    expect(statesOf({ ...base, pulseReady: false }).pulse).toBe('idle');
    // Charging overrides the ready/idle resolution.
    expect(statesOf({ ...base, pulseCharging: true, pulseReady: true }).pulse).toBe('active');
  });

  it('locks the whole legend under the Diapasón shriek lock (SPEC 03 §5)', () => {
    const locked = statesOf({
      ...base,
      toolLocked: true,
      targetingState: 'hovering',
      targetKind: 'emitter',
      capturing: true,
      activeSlotFilled: true,
      pulseReady: true,
    });
    expect(locked).toEqual({
      absorb: 'locked',
      inject: 'locked',
      invert: 'locked',
      pulse: 'locked',
    });
  });

  it('combines several contextual highlights at once', () => {
    const legend = resolveActionLegend({
      ...base,
      targetingState: 'hovering',
      targetKind: 'receiver',
      activeSlotFilled: true,
      pulseReady: true,
    });
    const byId = Object.fromEntries(legend.map((entry) => [entry.id, entry.state]));
    expect(byId.inject).toBe('ready');
    expect(byId.invert).toBe('ready');
    expect(byId.pulse).toBe('ready');
    expect(byId.absorb).toBe('idle');
  });
});
