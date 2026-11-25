import { afterEach, describe, expect, it } from 'vitest';
import { bossRingDeckHeight, bossRingMotion, resetBossRingTilt } from './bossRingMotion';
import { BOSS_CONFIG } from '@/core/config';

/**
 * Tilt deck-plane math (E16 part 4 — RF-071 mid-ring tilt test case, SPEC 08
 * §3/§6): the tilted deck height is the analytic plane
 * `top + sin θ · (sin α · x − cos α · z)`; consumers (RingWalkway carry
 * bands, Watcher ground height) must read a continuous surface.
 */

const TILT = BOSS_CONFIG.phase2.tilt;

afterEach(() => resetBossRingTilt());

describe('bossRingMotion', () => {
  it('reports the flat deck top with no tilt', () => {
    expect(bossRingDeckHeight(21.5, 0)).toBe(BOSS_CONFIG.phase2.watchers.deckTopYM);
    expect(bossRingDeckHeight(0, 0)).toBe(BOSS_CONFIG.phase2.watchers.deckTopYM);
  });

  it('raises and lowers opposite points symmetrically (12° about +X)', () => {
    bossRingMotion.tiltAxisAzimuthRad = 0; // hinge along +X: z drives height
    bossRingMotion.tiltAngleRad = TILT.maxAngleRad;
    const rise = Math.sin(TILT.maxAngleRad) * 21.5;
    const top = BOSS_CONFIG.phase2.watchers.deckTopYM;
    // +Z side goes DOWN (sin α·x − cos α·z = −z at α = 0)...
    expect(bossRingDeckHeight(0, 21.5)).toBeCloseTo(top - rise, 6);
    // ...and −Z side goes UP, symmetric about the hinge line (z = 0).
    expect(bossRingDeckHeight(0, -21.5)).toBeCloseTo(top + rise, 6);
    expect(bossRingDeckHeight(21.5, 0)).toBeCloseTo(top, 6); // on the hinge
  });

  it('respects the configured 12° ceiling', () => {
    expect(TILT.maxAngleRad).toBeCloseTo((12 * Math.PI) / 180, 6);
  });

  it('resets to level', () => {
    bossRingMotion.tiltAngleRad = TILT.maxAngleRad;
    bossRingMotion.tiltAxisAzimuthRad = Math.PI / 4;
    resetBossRingTilt();
    expect(bossRingMotion.tiltAngleRad).toBe(0);
    expect(bossRingDeckHeight(30, 30)).toBe(BOSS_CONFIG.phase2.watchers.deckTopYM);
  });
});
