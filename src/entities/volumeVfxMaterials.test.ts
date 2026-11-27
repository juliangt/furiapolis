import { describe, expect, it } from 'vitest';
import { AdditiveBlending, NormalBlending } from 'three';
import { makeDesyncShellMaterial, makeSteamColumnMaterial } from './volumeVfxMaterials';
import { DESYNC_SHELL, STEAM_COLUMN } from './volumeVfxMath';

describe('makeSteamColumnMaterial (issue #197)', () => {
  it('exposes uniforms derived from STEAM_COLUMN params', () => {
    const mat = makeSteamColumnMaterial('#dfe9f2');
    const u = mat.uniforms;
    expect(u.uOpacity.value).toBe(STEAM_COLUMN.opacity);
    expect(u.uChurnFrequency.value).toBe(STEAM_COLUMN.churnFrequency);
    expect(u.uRiseCyclesPerS.value).toBe(STEAM_COLUMN.riseCyclesPerS);
    expect(u.uSideFade.value).toBe(STEAM_COLUMN.sideFadeFraction);
    expect(u.uTopFade.value).toBe(STEAM_COLUMN.topFadeFraction);
    expect(u.uBottomFade.value).toBe(STEAM_COLUMN.bottomFadeFraction);
    expect(u.uTime.value).toBe(0);
    mat.dispose();
  });

  it('uses normal alpha blending (steam occludes, does not glow)', () => {
    const mat = makeSteamColumnMaterial('#dfe9f2');
    expect(mat.blending).toBe(NormalBlending);
    expect(mat.transparent).toBe(true);
    expect(mat.depthWrite).toBe(false);
    expect(mat.fog).toBe(true);
    mat.dispose();
  });
});

describe('makeDesyncShellMaterial (issue #197)', () => {
  it('exposes uniforms derived from DESYNC_SHELL params', () => {
    const mat = makeDesyncShellMaterial('#7f5fd4');
    const u = mat.uniforms;
    expect(u.uOpacity.value).toBe(DESYNC_SHELL.opacity);
    expect(u.uFrequencyU.value).toBe(DESYNC_SHELL.frequencyU);
    expect(u.uFrequencyV.value).toBe(DESYNC_SHELL.frequencyV);
    expect(u.uPhaseSpeedU.value).toBe(DESYNC_SHELL.phaseSpeedU);
    expect(u.uPhaseSpeedV.value).toBe(DESYNC_SHELL.phaseSpeedV);
    expect(u.uFresnelPower.value).toBe(DESYNC_SHELL.fresnelPower);
    expect(u.uTime.value).toBe(0);
    mat.dispose();
  });

  it('is additive (the zone reads as a distorted field)', () => {
    const mat = makeDesyncShellMaterial('#7f5fd4');
    expect(mat.blending).toBe(AdditiveBlending);
    expect(mat.transparent).toBe(true);
    expect(mat.depthWrite).toBe(false);
    mat.dispose();
  });
});
