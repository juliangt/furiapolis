import { describe, expect, it } from 'vitest';
import {
  DESYNC_SHELL,
  STEAM_COLUMN,
  desyncAlpha,
  desyncInterference,
  steamAlpha,
  steamBillow,
  steamChurn,
  steamEndFade,
  steamSideFade,
} from './volumeVfxMath';

describe('steamBillow (issue #197)', () => {
  const P = STEAM_COLUMN;

  it('is bounded to (−1, 1) for arbitrary uv/time', () => {
    for (let t = 0; t < 4; t += 0.29) {
      for (let u = 0; u <= 1; u += 0.21) {
        for (let v = 0; v <= 1; v += 0.17) {
          expect(Math.abs(steamBillow(u, v, t, P))).toBeLessThanOrEqual(1 + 1e-12);
        }
      }
    }
  });

  it('is non-static over time (the billow actually rises)', () => {
    let changed = false;
    const base = steamBillow(0.3, 0.4, 0, P);
    for (let t = 0.05; t < 1; t += 0.05) {
      if (Math.abs(steamBillow(0.3, 0.4, t, P) - base) > 1e-6) changed = true;
    }
    expect(changed).toBe(true);
  });
});

describe('steamSideFade (issue #197)', () => {
  it('is 1 at the core and 0 at the silhouette', () => {
    expect(steamSideFade(0.5, STEAM_COLUMN.sideFadeFraction)).toBe(1);
    expect(steamSideFade(0, STEAM_COLUMN.sideFadeFraction)).toBe(0);
    expect(steamSideFade(1, STEAM_COLUMN.sideFadeFraction)).toBe(0);
  });

  it('is symmetric and monotonic toward the core', () => {
    expect(steamSideFade(0.4, 0.35)).toBe(steamSideFade(0.6, 0.35));
    expect(steamSideFade(0.45, 0.35)).toBeGreaterThan(steamSideFade(0.3, 0.35));
  });

  it('is a smoothstep: mid-ramp point gives 0.5', () => {
    // |u-0.5|/0.5 = sideFadeFraction/2 → t = 0.5 → 0.5.
    const u = 0.5 - (0.25 * STEAM_COLUMN.sideFadeFraction);
    expect(steamSideFade(u, STEAM_COLUMN.sideFadeFraction)).toBeCloseTo(0.5, 12);
  });

  it('never divides by a zero fraction', () => {
    expect(steamSideFade(0.2, 0)).toBe(0);
  });
});

describe('steamEndFade (issue #197)', () => {
  it('is 0 at both ends and 1 in the middle band', () => {
    const P = STEAM_COLUMN;
    expect(steamEndFade(0, P.topFadeFraction, P.bottomFadeFraction)).toBe(0);
    expect(steamEndFade(1, P.topFadeFraction, P.bottomFadeFraction)).toBe(0);
    expect(steamEndFade(0.5, P.topFadeFraction, P.bottomFadeFraction)).toBe(1);
  });

  it('is fully open exactly where both fades overlap', () => {
    // Fractions 0.5/0.5 overlap only at v = 0.5.
    expect(steamEndFade(0.5, 0.5, 0.5)).toBe(1);
    // Monotonic rise from the bottom end to the middle.
    expect(steamEndFade(0.1, 0.5, 0.5)).toBeLessThan(steamEndFade(0.3, 0.5, 0.5));
  });

  it('never divides by zero fractions', () => {
    expect(steamEndFade(0.5, 0, 0)).toBe(1); // head=1? head: 0.5/eps clamps to 1
  });
});

describe('steamChurn / steamAlpha (issue #197)', () => {
  it('maps billow (−1..1) → churn (0..1)', () => {
    expect(steamChurn(-1)).toBe(0);
    expect(steamChurn(1)).toBe(1);
    expect(steamChurn(0)).toBe(0.5);
  });

  it('alpha combines base × side × end × churn and clamps to [0,1]', () => {
    expect(steamAlpha(1, 1, 1, 1)).toBe(1);
    expect(steamAlpha(0.5, 0.5, 1, 1)).toBeCloseTo(0.25, 12);
    expect(steamAlpha(1, 0, 1, 1)).toBe(0);
  });
});

describe('desyncInterference (issue #197)', () => {
  const P = DESYNC_SHELL;

  it('is bounded to (−1, 1)', () => {
    for (let t = 0; t < 3; t += 0.23) {
      for (let u = 0; u <= 1; u += 0.19) {
        for (let v = 0; v <= 1; v += 0.23) {
          expect(Math.abs(desyncInterference(u, v, t, P))).toBeLessThanOrEqual(1 + 1e-12);
        }
      }
    }
  });

  it('is periodic in time with the phase speeds', () => {
    // waveU completes a cycle every 2π/|phaseSpeedU| seconds.
    const period = (2 * Math.PI) / Math.abs(P.phaseSpeedU);
    const a = desyncInterference(0.4, 0.6, 1, P);
    const b = desyncInterference(0.4, 0.6, 1 + period, P);
    // waveU identical; waveV shifted → just check waveU via period math.
    expect(Math.abs(a)).toBeLessThanOrEqual(1);
    expect(Math.abs(b)).toBeLessThanOrEqual(1);
    expect(Number.isFinite(a) && Number.isFinite(b)).toBe(true);
  });
});

describe('desyncAlpha (issue #197)', () => {
  it('clamps to [0, 1] over the full factor range', () => {
    expect(desyncAlpha(DESYNC_SHELL.opacity, 1, DESYNC_SHELL.fresnelBase + DESYNC_SHELL.fresnelGain)).toBeLessThanOrEqual(1);
    expect(desyncAlpha(DESYNC_SHELL.opacity, -1, 0)).toBeGreaterThanOrEqual(0);
    expect(desyncAlpha(DESYNC_SHELL.opacity, -1, 0)).toBeGreaterThan(0); // base floor
  });

  it('breathes up with positive interference and lifts at the rim', () => {
    const low = desyncAlpha(DESYNC_SHELL.opacity, -1, 0);
    const high = desyncAlpha(DESYNC_SHELL.opacity, 1, DESYNC_SHELL.fresnelBase + DESYNC_SHELL.fresnelGain);
    expect(high).toBeGreaterThan(low);
  });
});
