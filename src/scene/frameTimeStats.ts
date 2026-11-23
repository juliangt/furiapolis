/**
 * Time-windowed rolling average for frame-time/perf sampling (issue #5, phase 6).
 *
 * Pure, dependency-free and unit-testable: the StatsSampler pushes each
 * ~0.5 s sampled value with the elapsed window time, and consumers read a
 * rolling average over the last `windowS` seconds — used to split the frame
 * cost into "vision ON" vs "vision OFF" so the +8 ms budget is legible in
 * the DebugPanel. No GPU timing happens here; this only averages numbers
 * already measured by the sampler.
 */
interface Sample {
  /** Cumulative timestamp (seconds, monotonic from the sampler's clock). */
  timeS: number;
  value: number;
}

export class TimeWindowAverage {
  private readonly samples: Sample[] = [];
  private sum = 0;
  private lastTimeS = 0;

  constructor(private readonly windowS: number) {}

  /**
   * Adds a sample measured over `durationS` seconds ending at cumulative
   * time `endTimeS` (e.g. average frame ms over the sampling window).
   * Time and value are kept separate so the window slides on TIME, not on
   * sample count — frame rate hiccups don't skew the horizon.
   */
  push(value: number, endTimeS: number): void {
    if (!Number.isFinite(value)) return;
    this.lastTimeS = Math.max(this.lastTimeS, endTimeS);
    this.samples.push({ timeS: endTimeS, value });
    this.sum += value;
    this.trim();
  }

  /** Drops samples older than the window horizon. */
  private trim(): void {
    const cutoff = this.lastTimeS - this.windowS;
    let index = 0;
    while (index < this.samples.length && this.samples[index].timeS <= cutoff) {
      this.sum -= this.samples[index].value;
      index += 1;
    }
    if (index > 0) this.samples.splice(0, index);
  }

  /** Rolling average over the window; 0 when there is no data yet. */
  get average(): number {
    return this.samples.length === 0 ? 0 : this.sum / this.samples.length;
  }

  get sampleCount(): number {
    return this.samples.length;
  }

  reset(): void {
    this.samples.length = 0;
    this.sum = 0;
    this.lastTimeS = 0;
  }
}

/** Rounds a millisecond average for display, matching the panel's 1-decimal style. */
export function formatMs(value: number): string {
  return Number(value.toFixed(1)).toString();
}
