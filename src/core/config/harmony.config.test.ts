import { describe, expect, it } from 'vitest';
import { HARMONY_CONFIG } from './harmony.config';

/**
 * RF-108 (SPEC 11 §3, issue #20 part 5): the Desynchronization screen rides
 * the death window — the disarm effect pins the player for `deathEffectS`
 * and the respawn restores automatically. The whole screen < 2 s keeps the
 * flow continuous; guard the tuning so a retune cannot break the screen.
 */
describe('HARMONY_CONFIG.deathEffectS (RF-108 desync screen window)', () => {
  it('keeps the desync death window under 2 s', () => {
    expect(HARMONY_CONFIG.deathEffectS).toBeGreaterThan(0);
    expect(HARMONY_CONFIG.deathEffectS).toBeLessThan(2);
  });
});
