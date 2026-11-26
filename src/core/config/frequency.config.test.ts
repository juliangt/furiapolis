import { describe, expect, it } from 'vitest';
import {
  ABSORB_CONFIG,
  BAND_PATTERN_DESCRIPTORS,
  FREQUENCY_BANDS,
  FREQUENCY_CONFIG,
  FREQUENCY_SPEC_RANGES,
  INJECT_CONFIG,
  LOCK_CONFIG,
  PULSE_CONFIG,
  REJECTION_REASON_LABELS,
  RESONANCE_CHAIN_CONFIG,
  RESONANCE_DUAL_GATE_CONFIG,
  RESONATOR_CONFIG,
  SLOT_CONFIG,
  SPECIAL_SAMPLE_COLOR,
  TOOL_HUD_LABELS,
  bandColor,
  bandColorAlt,
  bandPattern,
  sampleBandColor,
  sampleBandPattern,
  type Band,
} from './frequency.config';

const BAND_IDS: Band[] = ['baja', 'media', 'alta'];

describe('FREQUENCY_BANDS (SPEC 03 §1.1 band table)', () => {
  it('defines the three bands with contiguous colors and patterns', () => {
    expect(FREQUENCY_BANDS.map((band) => band.id)).toEqual(BAND_IDS);
    for (const band of FREQUENCY_BANDS) {
      expect(band.color).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(band.minHz).toBeLessThanOrEqual(band.maxHz);
    }
    // Colorblind distinguishing patterns (SPEC 04 §6): one per band.
    expect(FREQUENCY_BANDS.map((band) => band.pattern)).toEqual(['dashed', 'dotted', 'double']);
  });

  it('keeps the alta gradient definition (colorAlt only on alta)', () => {
    for (const band of FREQUENCY_BANDS) {
      if (band.id === 'alta') {
        expect(band.colorAlt).toBeDefined();
      } else {
        expect(band.colorAlt).toBeUndefined();
      }
    }
  });
});

describe('bandColor / bandColorAlt / bandPattern (SPEC 03 §1.1 + SPEC 04 §6)', () => {
  it('returns each band color and pattern from the table', () => {
    expect(bandColor('baja')).toBe(FREQUENCY_BANDS[0].color);
    expect(bandColor('media')).toBe(FREQUENCY_BANDS[1].color);
    expect(bandColor('alta')).toBe(FREQUENCY_BANDS[2].color);
    expect(bandPattern('baja')).toBe('dashed');
    expect(bandPattern('media')).toBe('dotted');
    expect(bandPattern('alta')).toBe('double');
  });

  it('falls back to the first band when the id is not in the table', () => {
    expect(bandColor('infrasonido' as Band)).toBe(FREQUENCY_BANDS[0].color);
    expect(bandColorAlt('infrasonido' as Band)).toBe(FREQUENCY_BANDS[0].color);
    expect(bandPattern('infrasonido' as Band)).toBe(FREQUENCY_BANDS[0].pattern);
  });

  it('resolves the alta gradient color and falls back to the primary color otherwise', () => {
    expect(bandColorAlt('alta')).toBe(FREQUENCY_BANDS[2].colorAlt);
    expect(bandColorAlt('baja')).toBe(bandColor('baja'));
    expect(bandColorAlt('media')).toBe(bandColor('media'));
  });
});

describe('sampleBandColor / sampleBandPattern (SPEC 03 §1.2 special samples)', () => {
  it('renders special (null-band) samples in the reserved white with no pattern', () => {
    expect(sampleBandColor(null)).toBe(SPECIAL_SAMPLE_COLOR);
    expect(sampleBandPattern(null)).toBeNull();
  });

  it('delegates normal samples to the band table', () => {
    for (const band of BAND_IDS) {
      expect(sampleBandColor(band)).toBe(bandColor(band));
      expect(sampleBandPattern(band)).toBe(bandPattern(band));
    }
  });
});

describe('BAND_PATTERN_DESCRIPTORS (SPEC 04 §6 pattern geometry)', () => {
  it('defines one descriptor per pattern with valid pixel geometry', () => {
    expect(Object.keys(BAND_PATTERN_DESCRIPTORS).sort()).toEqual(['dashed', 'dotted', 'double']);
    for (const descriptor of Object.values(BAND_PATTERN_DESCRIPTORS)) {
      expect(descriptor.strokePx).toBeGreaterThan(0);
      expect(descriptor.gapPx).toBeGreaterThan(0);
    }
    // Only `dotted` is a dot raster; only `double` carries the inner gap.
    expect(BAND_PATTERN_DESCRIPTORS.dotted.dotPxDiameter).toBeDefined();
    expect(BAND_PATTERN_DESCRIPTORS.double.innerGapPx).toBeDefined();
    expect(BAND_PATTERN_DESCRIPTORS.dashed.dotPxDiameter).toBeUndefined();
    expect(BAND_PATTERN_DESCRIPTORS.dashed.innerGapPx).toBeUndefined();
  });
});

describe('SPEC 03 normative values stay inside their tuning ranges', () => {
  it('ABSORB_CONFIG sits inside FREQUENCY_SPEC_RANGES', () => {
    const { absorbRange, channelDuration, aimTolerance } = FREQUENCY_SPEC_RANGES;
    expect(ABSORB_CONFIG.range).toBeGreaterThanOrEqual(absorbRange.min);
    expect(ABSORB_CONFIG.range).toBeLessThanOrEqual(absorbRange.max);
    expect(ABSORB_CONFIG.channelDuration).toBeGreaterThanOrEqual(channelDuration.min);
    expect(ABSORB_CONFIG.channelDuration).toBeLessThanOrEqual(channelDuration.max);
    expect(ABSORB_CONFIG.aimToleranceDeg).toBeGreaterThanOrEqual(aimTolerance.min);
    expect(ABSORB_CONFIG.aimToleranceDeg).toBeLessThanOrEqual(aimTolerance.max);
  });

  it('INJECT_CONFIG sits inside FREQUENCY_SPEC_RANGES', () => {
    const { injectCast, injectCooldown } = FREQUENCY_SPEC_RANGES;
    expect(INJECT_CONFIG.castTime).toBeGreaterThanOrEqual(injectCast.min);
    expect(INJECT_CONFIG.castTime).toBeLessThanOrEqual(injectCast.max);
    expect(INJECT_CONFIG.cooldown).toBeGreaterThanOrEqual(injectCooldown.min);
    expect(INJECT_CONFIG.cooldown).toBeLessThanOrEqual(injectCooldown.max);
  });

  it('PULSE_CONFIG sits inside FREQUENCY_SPEC_RANGES', () => {
    const { pulseCost, pulseRadius, pulseStun, pulseReveal } = FREQUENCY_SPEC_RANGES;
    expect(PULSE_CONFIG.cost).toBeGreaterThanOrEqual(pulseCost.min);
    expect(PULSE_CONFIG.cost).toBeLessThanOrEqual(pulseCost.max);
    expect(PULSE_CONFIG.radius).toBeGreaterThanOrEqual(pulseRadius.min);
    expect(PULSE_CONFIG.radius).toBeLessThanOrEqual(pulseRadius.max);
    expect(PULSE_CONFIG.stunDuration).toBeGreaterThanOrEqual(pulseStun.min);
    expect(PULSE_CONFIG.stunDuration).toBeLessThanOrEqual(pulseStun.max);
    // Effect ④ (issue #121): the outline reveal is spec-fixed at 1.5 s.
    expect(PULSE_CONFIG.revealDuration).toBeGreaterThanOrEqual(pulseReveal.min);
    expect(PULSE_CONFIG.revealDuration).toBeLessThanOrEqual(pulseReveal.max);
    expect(PULSE_CONFIG.revealDuration).toBe(1.5);
    // The fade tail is strictly positive (the outline must fade, not pop).
    expect(PULSE_CONFIG.revealFade).toBeGreaterThan(0);
  });

  it('keeps the spec-fixed values (hold time 0.6 s, Balanza floors, lock)', () => {
    expect(PULSE_CONFIG.holdTime).toBe(0.6);
    expect(LOCK_CONFIG.duration).toBe(5);
    // SPEC 05 §4.2 floors: 20 × 0.9 = 18 and 5 × 0.9 = 4.5.
    expect(RESONANCE_CHAIN_CONFIG.timerWindowFloorS).toBe(RESONATOR_CONFIG.echoDurationS * 0.9);
    expect(RESONANCE_DUAL_GATE_CONFIG.windowFloorS).toBe(
      RESONANCE_DUAL_GATE_CONFIG.windowBaseS * 0.9,
    );
  });

  it('aggregates every section in FREQUENCY_CONFIG', () => {
    expect(FREQUENCY_CONFIG.bands).toBe(FREQUENCY_BANDS);
    expect(FREQUENCY_CONFIG.absorb).toBe(ABSORB_CONFIG);
    expect(FREQUENCY_CONFIG.inject).toBe(INJECT_CONFIG);
    expect(FREQUENCY_CONFIG.pulse).toBe(PULSE_CONFIG);
    expect(FREQUENCY_CONFIG.lock).toBe(LOCK_CONFIG);
    expect(FREQUENCY_CONFIG.slots).toBe(SLOT_CONFIG);
    expect(FREQUENCY_CONFIG.resonator).toBe(RESONATOR_CONFIG);
  });
});

describe('SLOT_CONFIG / TOOL_HUD_LABELS (SPEC 03 §2, RF-109 i18n)', () => {
  it('keeps three slots with unlock milestones per slot', () => {
    expect(SLOT_CONFIG.count).toBe(SLOT_CONFIG.unlockAtNode.length);
    expect(SLOT_CONFIG.unlockAtNode).toEqual(['N1', 'N2', 'N5']);
  });

  it('resolves HUD labels from the i18n catalog (no hardcoded Spanish)', () => {
    for (const label of Object.values(TOOL_HUD_LABELS.modes)) {
      expect(label.length).toBeGreaterThan(0);
    }
    expect(TOOL_HUD_LABELS.slotLocked.length).toBeGreaterThan(0);
    expect(TOOL_HUD_LABELS.slotEmpty.length).toBeGreaterThan(0);
    expect(TOOL_HUD_LABELS.phaseNormal.length).toBeGreaterThan(0);
    expect(TOOL_HUD_LABELS.phaseInverted.length).toBeGreaterThan(0);
    expect(TOOL_HUD_LABELS.channeling.length).toBeGreaterThan(0);
    expect(TOOL_HUD_LABELS.lockLabel.length).toBeGreaterThan(0);
    expect(TOOL_HUD_LABELS.hzUnit).toBe('Hz');
  });

  it('interpolates the unlock milestone into the locked-slot reason', () => {
    expect(TOOL_HUD_LABELS.slotLockedReason('N2')).toContain('N2');
    expect(TOOL_HUD_LABELS.slotLockedReason('N5')).not.toBe(TOOL_HUD_LABELS.slotLockedReason('N2'));
  });
});

describe('REJECTION_REASON_LABELS (SPEC 03 §5 "Rechazo")', () => {
  it('covers every rejection reason with a non-empty catalog string', () => {
    for (const [reason, label] of Object.entries(REJECTION_REASON_LABELS)) {
      expect(label.length, reason).toBeGreaterThan(0);
    }
  });

  it('includes the SPEC 03 named rejections', () => {
    for (const reason of [
      'not-emitter',
      'not-receptor',
      'busy',
      'band-mismatch',
      'out-of-range',
      'empty-slot',
      '0hz',
      'invalid-frequency',
      'locked-diapason',
      'insufficient-stability',
      'blocked',
    ]) {
      expect(REJECTION_REASON_LABELS[reason], reason).toBeDefined();
    }
  });
});
