/**
 * Unit tests for the remaining pure tone-spec builders (issue #99 phase 3):
 * the E14 resonance-chain and dual-gate stings, the calibration /
 * harmonic-disarm stings and the sustained-voice recipes.
 */
import { describe, expect, it } from 'vitest';
import { BAND_TONES, STING_CONFIG } from '../config';
import {
  calibrationBellSpec,
  chainOpenChordSpec,
  chainProgressSpec,
  chainResetStingSpec,
  dualGateOpenSpec,
  dualGateProgressSpec,
  dualGateResetStingSpec,
  harmonicDisarmStingSpec,
  resonatorEchoSpec,
  sustainedAmbienceLayerSpec,
  sustainedBandVoiceSpec,
} from './tones';

describe('calibrationBellSpec', () => {
  it('is a long, soft bell on a low carrier (SPEC 05 §2 signature)', () => {
    const spec = calibrationBellSpec();
    const cfg = STING_CONFIG.calibrationBell;
    expect(spec.durationS).toBe(cfg.durationS);
    expect(spec.voices[0]?.freqHz).toBe(cfg.baseHz);
    expect(spec.gain).toBe(cfg.gain);
  });
});

describe('harmonicDisarmStingSpec', () => {
  it('glides DOWN (disassembly contour) with a detuned partner', () => {
    const spec = harmonicDisarmStingSpec();
    const cfg = STING_CONFIG.harmonicDisarm;
    expect(spec.voices).toHaveLength(2);
    expect(spec.voices[0]).toMatchObject({
      freqHz: cfg.startHz,
      glideToHz: cfg.endHz,
    });
    expect(cfg.endHz).toBeLessThan(cfg.startHz);
    expect(spec.voices[1]?.freqHz).toBe(cfg.startHz + cfg.detuneHz);
    expect(spec.gain).toBe(cfg.gain);
  });
});

describe('sustainedBandVoiceSpec (drone recipes)', () => {
  it('keeps the band timbre mapping at exact Hz', () => {
    const spec = sustainedBandVoiceSpec('media', 50);
    expect(spec.voices[0]).toMatchObject({
      type: BAND_TONES.media.type,
      freqHz: 50 * BAND_TONES.media.carrierMultiplier,
    });
    expect(spec.filterHz).toBe(BAND_TONES.media.filterHz);
    expect(spec.gain).toBe(BAND_TONES.media.gain);
  });

  it('adds the detune layer only when the band declares one', () => {
    const media = sustainedBandVoiceSpec('media', 45);
    expect(
      media.voices.some((v) => v.detuneCents === BAND_TONES.media.detuneCents),
    ).toBe(true);
    const alta = sustainedBandVoiceSpec('alta', 90);
    expect(alta.voices.every((v) => v.detuneCents === undefined)).toBe(
      BAND_TONES.alta.detuneCents === 0,
    );
  });

  it('adds the harmonic layer only for bands with a harmonic multiplier', () => {
    const alta = sustainedBandVoiceSpec('alta', 80);
    expect(
      alta.voices.some(
        (v) => v.type === 'sine' && v.freqHz === 80 * BAND_TONES.alta.harmonicMultiplier,
      ),
    ).toBe(true);
    // media has no harmonic (multiplier 0) — only carrier + detune layer.
    const media = sustainedBandVoiceSpec('media', 50);
    expect(media.voices).toHaveLength(2);
    expect(media.voices.every((v) => v.freqHz === 50 * BAND_TONES.media.carrierMultiplier)).toBe(
      true,
    );
  });

  it('applies AM only for bands with an AM multiplier (baja)', () => {
    const baja = sustainedBandVoiceSpec('baja', 20);
    expect(baja.voices[0]?.amHz).toBe(20 * BAND_TONES.baja.amMultiplier);
    expect(baja.voices[0]?.amDepth).toBe(BAND_TONES.baja.amDepth);
    const alta = sustainedBandVoiceSpec('alta', 80);
    expect(alta.voices[0]?.amHz).toBeUndefined();
  });
});

describe('sustainedAmbienceLayerSpec', () => {
  it('passes the layer voices through verbatim with unit gain', () => {
    const layer = {
      id: 'foundry',
      gain: 0.4,
      voices: [{ type: 'sine' as const, freqHz: 60, gain: 1 }],
      filterHz: 400,
    };
    const spec = sustainedAmbienceLayerSpec(layer);
    expect(spec.voices).toEqual(layer.voices);
    expect(spec.filterHz).toBe(400);
    expect(spec.gain).toBe(1);
  });

  it('omits filterHz when the layer declares none', () => {
    const spec = sustainedAmbienceLayerSpec({
      id: 'open',
      gain: 0.2,
      voices: [{ type: 'noise', freqHz: 0, gain: 1 }],
    });
    expect(spec.filterHz).toBeUndefined();
  });
});

describe('resonatorEchoSpec', () => {
  it('stretches the band tone into a long envelope without changing the recipe', () => {
    const spec = resonatorEchoSpec('baja', 20, 20, 0.5, 2, 4);
    expect(spec.voices[0]).toMatchObject({
      freqHz: 20 * BAND_TONES.baja.carrierMultiplier,
      amHz: 20 * BAND_TONES.baja.amMultiplier,
    });
    expect(spec.durationS).toBe(20);
    expect(spec.attackS).toBe(2);
    expect(spec.releaseS).toBe(4);
    expect(spec.gain).toBe(0.5);
  });
});

describe('resonance chain stings (E14 part 2)', () => {
  it('chain progress rises through the triad per step and clamps at the top', () => {
    const cfg = STING_CONFIG.chainProgress;
    const step0 = chainProgressSpec(0);
    const step1 = chainProgressSpec(1);
    const step3 = chainProgressSpec(3);
    const step9 = chainProgressSpec(9); // beyond the table → clamped
    expect(step0.voices[0]?.freqHz).toBe(cfg.baseHz);
    expect(step1.voices[0]?.freqHz).toBeCloseTo(cfg.baseHz * 1.25, 5);
    expect(step3.voices[0]?.freqHz).toBeCloseTo(cfg.baseHz * 2, 5);
    expect(step9.voices[0]?.freqHz).toBe(step3.voices[0]?.freqHz);
    expect(step0.durationS).toBe(cfg.durationS);
    expect(step0.gain).toBe(cfg.gain);
  });

  it('chain reset is a detuned pair sliding DOWN with a dark lowpass', () => {
    const spec = chainResetStingSpec();
    const cfg = STING_CONFIG.chainReset;
    expect(spec.voices[0]).toMatchObject({ freqHz: cfg.startHz, glideToHz: cfg.endHz });
    expect(spec.voices[1]).toMatchObject({ freqHz: cfg.startHz + cfg.detuneHz });
    expect(spec.filterHz).toBe(1200);
    expect(cfg.endHz).toBeLessThan(cfg.startHz);
    expect(spec.gain).toBe(cfg.gain);
  });

  it('chain open is a rising consonant chord with decaying voice gains', () => {
    const spec = chainOpenChordSpec();
    const cfg = STING_CONFIG.chainOpen;
    expect(spec.voices.map((v) => v.freqHz)).toEqual(
      cfg.ratios.map((r) => cfg.baseHz * r),
    );
    expect(spec.voices.map((v) => v.gain)).toEqual([1, 0.7, 0.55, 0.4]);
    expect(spec.durationS).toBe(cfg.durationS);
  });
});

describe('dual-gate stings (E14 part 4)', () => {
  it('progress blip is a single fixed-pitch soft voice', () => {
    const spec = dualGateProgressSpec();
    const cfg = STING_CONFIG.dualGateProgress;
    expect(spec.voices).toHaveLength(1);
    expect(spec.voices[0]).toMatchObject({ type: 'sine', freqHz: cfg.baseHz, gain: 1 });
    expect(spec.durationS).toBe(cfg.durationS);
    expect(spec.gain).toBe(cfg.gain);
  });

  it('near-miss sting glides DOWN with a wider detune than the chain reset', () => {
    const spec = dualGateResetStingSpec();
    const cfg = STING_CONFIG.dualGateReset;
    expect(spec.voices[0]).toMatchObject({ freqHz: cfg.startHz, glideToHz: cfg.endHz });
    expect(spec.voices[1]?.freqHz).toBe(cfg.startHz + cfg.detuneHz);
    expect(spec.filterHz).toBe(1200);
    expect(cfg.endHz).toBeLessThan(cfg.startHz);
    expect(cfg.detuneHz).toBeGreaterThan(STING_CONFIG.chainReset.detuneHz);
  });

  it('gate open is a consonant dyad (fifth + octave voices over the base)', () => {
    const spec = dualGateOpenSpec();
    const cfg = STING_CONFIG.dualGateOpen;
    expect(spec.voices.map((v) => v.freqHz)).toEqual(
      cfg.ratios.map((r) => cfg.baseHz * r),
    );
    expect(spec.voices.map((v) => v.gain)).toEqual([1, 0.75, 0.5]);
  });
});
