import { describe, expect, it } from 'vitest';
import { TimeWindowAverage, formatMs } from './frameTimeStats';

describe('TimeWindowAverage', () => {
  it('returns 0 with no samples', () => {
    expect(new TimeWindowAverage(1).average).toBe(0);
  });

  it('averages samples inside the window', () => {
    const avg = new TimeWindowAverage(1);
    avg.push(10, 0.5);
    avg.push(20, 1.0);
    expect(avg.average).toBeCloseTo(15, 10);
  });

  it('slides the window on time: drops samples older than windowS', () => {
    const avg = new TimeWindowAverage(1);
    avg.push(16, 0.5); // falls out of the window once t > 1.5
    avg.push(8, 1.0);
    expect(avg.average).toBeCloseTo(12, 10);
    avg.push(8, 1.6); // cutoff = 0.6 → the 16 ms sample is dropped
    expect(avg.average).toBeCloseTo(8, 10);
    expect(avg.sampleCount).toBe(2);
  });

  it('handles out-of-order / equal timestamps without corrupting the sum', () => {
    const avg = new TimeWindowAverage(2);
    avg.push(10, 1.0);
    avg.push(10, 0.5); // older end time: still counted, horizon stays at 1.0
    avg.push(10, 1.0);
    expect(avg.average).toBe(10);
  });

  it('ignores non-finite values', () => {
    const avg = new TimeWindowAverage(1);
    avg.push(Number.NaN, 0.5);
    avg.push(Number.POSITIVE_INFINITY, 0.75);
    expect(avg.average).toBe(0);
    expect(avg.sampleCount).toBe(0);
  });

  it('reset clears all state', () => {
    const avg = new TimeWindowAverage(1);
    avg.push(5, 0.5);
    avg.reset();
    expect(avg.average).toBe(0);
    expect(avg.sampleCount).toBe(0);
  });
});

describe('formatMs', () => {
  it('formats with one decimal, no trailing zero', () => {
    expect(formatMs(16.666)).toBe('16.7');
    expect(formatMs(8)).toBe('8');
    expect(formatMs(0)).toBe('0');
  });
});
