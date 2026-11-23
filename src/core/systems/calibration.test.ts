import { describe, expect, it } from 'vitest';
import {
  advanceCalibrationChannel,
  startCalibrationChannel,
  type CalibrationChannel,
} from './calibration';

describe('advanceCalibrationChannel', () => {
  const start = () => startCalibrationChannel('st-n1-01');

  it('channels with monotone progress until the duration elapses', () => {
    let channel: CalibrationChannel | null = start();
    // 3 × 0.5 s = 1.5 s: still channeling, progress monotone.
    for (let i = 0; i < 3; i += 1) {
      const result = advanceCalibrationChannel(channel!, 0.5, { dead: false }, 2);
      channel = result.channel;
      expect(result.step.kind).toBe('channeling');
      expect(result.step.kind === 'channeling' && result.step.progress).toBe((i + 1) * 0.25);
    }
    // 4 × 0.5 s = 2 s exactly → completed (no extra channeling frame).
    const result = advanceCalibrationChannel(channel!, 0.5, { dead: false }, 2);
    expect(result.channel).toBeNull();
    expect(result.step).toEqual({ kind: 'completed' });
  });

  it('does NOT cancel when the interact button is released mid-channel (press-and-leave)', () => {
    // The pure system never sees the button at all: releasing E is not an
    // input to advance(), so the channel runs to completion regardless.
    const result = advanceCalibrationChannel(start(), 2, { dead: false }, 2);
    expect(result.step).toEqual({ kind: 'completed' });
  });

  it('cancels on death mid-channel and never completes in the same frame', () => {
    const channel = startCalibrationChannel('st-n1-01');
    // Advance almost to the end, then die: cancel wins over completion.
    const late = advanceCalibrationChannel(channel, 1.99, { dead: false }, 2);
    const result = advanceCalibrationChannel(late.channel!, 0.5, { dead: true }, 2);
    expect(result.channel).toBeNull();
    expect(result.step).toEqual({ kind: 'cancelled', reason: 'dead' });
  });

  it('death before any progress also cancels cleanly', () => {
    const result = advanceCalibrationChannel(start(), 0.016, { dead: true }, 2);
    expect(result.step).toEqual({ kind: 'cancelled', reason: 'dead' });
  });
});
