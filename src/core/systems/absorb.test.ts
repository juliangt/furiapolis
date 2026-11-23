import { describe, expect, it } from 'vitest';
import {
  advanceAbsorbChannel,
  startAbsorbChannel,
  type AbsorbFrameInput,
} from './absorb';

const DURATION = 0.8; // SPEC 03 §3.1 initial channeling time.

const input = (overrides: Partial<AbsorbFrameInput> = {}): AbsorbFrameInput => ({
  held: true,
  emitterActive: true,
  sameTarget: true,
  dead: false,
  ...overrides,
});

describe('absorb channel (SPEC 03 §3.1, §7 cases 1 & 5)', () => {
  it('starts a channel at elapsed 0', () => {
    const channel = startAbsorbChannel('em.baja.1');
    expect(channel).toEqual({ emitterId: 'em.baja.1', elapsed: 0 });
  });

  it('progresses 0→1 over the configured duration', () => {
    const channel = startAbsorbChannel('em.1');
    const half = advanceAbsorbChannel(channel, 0.4, input(), DURATION);
    expect(half.step).toEqual({ kind: 'channeling', progress: 0.5 });
    expect(half.channel).not.toBeNull();

    const done = advanceAbsorbChannel(half.channel!, 0.4, input(), DURATION);
    expect(done.step).toEqual({ kind: 'completed' });
    expect(done.channel).toBeNull();
  });

  it('completes when elapsed exceeds the duration in one frame', () => {
    const channel = startAbsorbChannel('em.1');
    const result = advanceAbsorbChannel(channel, 1.0, input(), DURATION);
    expect(result.step).toEqual({ kind: 'completed' });
  });

  it('cancels on button release (path 1)', () => {
    const channel = startAbsorbChannel('em.1');
    const result = advanceAbsorbChannel(channel, 0.3, input({ held: false }), DURATION);
    expect(result.step).toEqual({ kind: 'cancelled', reason: 'released' });
    expect(result.channel).toBeNull();
  });

  it('cancels when the emitter goes inactive mid-channel (§7 case 1, path 2)', () => {
    const channel = startAbsorbChannel('em.1');
    const result = advanceAbsorbChannel(channel, 0.3, input({ emitterActive: false }), DURATION);
    expect(result.step).toEqual({ kind: 'cancelled', reason: 'inactive-emitter' });
    expect(result.channel).toBeNull();
  });

  it('cancels when the aim leaves the emitter (target lost)', () => {
    const channel = startAbsorbChannel('em.1');
    const result = advanceAbsorbChannel(channel, 0.3, input({ sameTarget: false }), DURATION);
    expect(result.step).toEqual({ kind: 'cancelled', reason: 'target-lost' });
    expect(result.channel).toBeNull();
  });

  it('cancels on death mid-channel (§7 case 5, path 3)', () => {
    const channel = startAbsorbChannel('em.1');
    const result = advanceAbsorbChannel(channel, 0.3, input({ dead: true }), DURATION);
    expect(result.step).toEqual({ kind: 'cancelled', reason: 'dead' });
    expect(result.channel).toBeNull();
  });

  it('ranks death above release: death always wins the frame', () => {
    const channel = startAbsorbChannel('em.1');
    const result = advanceAbsorbChannel(
      channel,
      DURATION, // would complete this frame if not dead
      input({ dead: true, held: false }),
      DURATION,
    );
    expect(result.step).toEqual({ kind: 'cancelled', reason: 'dead' });
  });

  it('ranks release above an inactive emitter', () => {
    const channel = startAbsorbChannel('em.1');
    const result = advanceAbsorbChannel(
      channel,
      0.3,
      input({ held: false, emitterActive: false }),
      DURATION,
    );
    expect(result.step).toEqual({ kind: 'cancelled', reason: 'released' });
  });

  it('keeps accumulating elapsed across frames', () => {
    const channel = startAbsorbChannel('em.1');
    const a = advanceAbsorbChannel(channel, 0.3, input(), DURATION);
    const b = advanceAbsorbChannel(a.channel!, 0.3, input(), DURATION);
    expect(b.step).toEqual({ kind: 'channeling', progress: expect.closeTo(0.75) });
    const c = advanceAbsorbChannel(b.channel!, 0.3, input(), DURATION);
    expect(c.step).toEqual({ kind: 'completed' });
  });
});
