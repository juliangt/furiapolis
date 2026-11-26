import { describe, expect, it } from 'vitest';
import { t, isTranslationKey } from './index';

/**
 * Unit tests for the catalog resolver `t()` and the `isTranslationKey`
 * guard (RF-109): interpolation of `{param}` tokens, missing-parameter
 * fallback (token left intact), unknown-key fallback (key rendered as-is)
 * and no-param fast path.
 */

describe('t()', () => {
  it('resolves a known key without params', () => {
    expect(t('game.title')).toBe('FURIAPOLIS');
  });

  it('renders an unknown key as the key itself (never a blank plate)', () => {
    expect(t('not.a.real.key')).toBe('not.a.real.key');
  });

  it('interpolates string params', () => {
    expect(t('hud.quality', { label: 'Alta' })).toBe('Calidad: Alta');
  });

  it('interpolates numeric params', () => {
    const result = t('loading.progress', { percent: 50 });
    expect(result).toContain('50%');
  });

  it('leaves unknown param tokens intact', () => {
    expect(t('hud.quality', { other: 'x' })).toBe('Calidad: {label}');
  });

  it('replaces only the tokens present in params, keeping the rest', () => {
    const result = t('loading.progress', { missing: 1 });
    expect(result).toContain('{percent}');
    expect(result).not.toContain('{missing}');
  });

  it('converts non-string param values with String()', () => {
    expect(t('hud.quality', { label: 42 })).toBe('Calidad: 42');
  });
});

describe('isTranslationKey()', () => {
  it('returns true for a known catalog key', () => {
    expect(isTranslationKey('hud.quality')).toBe(true);
  });

  it('returns false for an unknown key', () => {
    expect(isTranslationKey('not.a.real.key')).toBe(false);
  });
});
