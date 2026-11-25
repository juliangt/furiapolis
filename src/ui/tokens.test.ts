/**
 * Design-token guard test (issue #20 part 1): verifies that the Art Déco
 * token file is the single source of truth — SPEC 11 §1 palette values,
 * typography, spacing and frame primitives are all present, and the
 * legacy variable names consumed by `ui.css` are still aliased.
 *
 * Follows the file-reading test pattern of `core/i18n/catalog.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const TOKENS_PATH = join(__dirname, 'tokens.css');
const tokens = readFileSync(TOKENS_PATH, 'utf-8');

const hasVar = (name: string) => tokens.includes(`--${name}:`);

describe('ui/tokens.css', () => {
  it('defines the SPEC 11 §1 palette values', () => {
    for (const hex of ['#141414', '#edeae2', '#b08d3c', '#e8a33d', '#45c8d8', '#c84b5a']) {
      expect(tokens, `palette value ${hex} missing`).toContain(hex);
    }
  });

  it('defines color tokens', () => {
    for (const name of ['deco-ink', 'deco-ivory', 'deco-brass', 'deco-gold', 'deco-cyan', 'deco-crimson']) {
      expect(hasVar(name), `--${name} missing`).toBe(true);
    }
  });

  it('defines typography scale (fonts + sizes + display tracking)', () => {
    for (const name of [
      'font-display',
      'font-body',
      'font-mono',
      'font-size-xs',
      'font-size-sm',
      'font-size-md',
      'font-size-lg',
      'font-size-xl',
      'font-size-2xl',
      'tracking-display',
    ]) {
      expect(hasVar(name), `--${name} missing`).toBe(true);
    }
  });

  it('defines the spacing scale (4px base, 8 steps)', () => {
    for (let step = 1; step <= 8; step++) {
      expect(hasVar(`space-${step}`), `--space-${step} missing`).toBe(true);
    }
  });

  it('defines frame/motif primitives (radii, step size, line weights)', () => {
    for (const name of ['radius-sm', 'radius-md', 'step-size', 'line-hair', 'line-bold']) {
      expect(hasVar(name), `--${name} missing`).toBe(true);
    }
  });

  it('defines motion durations and the z-index layer scale', () => {
    for (const name of [
      'transition-fast',
      'transition-base',
      'transition-slow',
      'z-hud',
      'z-prompt',
      'z-overlay',
      'z-subtitles',
      'z-fade',
      'z-debug',
    ]) {
      expect(hasVar(name), `--${name} missing`).toBe(true);
    }
  });

  it('aliases legacy variable names consumed by ui.css', () => {
    for (const name of [
      'color-ink',
      'color-panel',
      'color-gold',
      'color-gold-dim',
      'color-text',
      'color-text-dim',
    ]) {
      expect(tokens, `legacy alias --${name} missing`).toContain(`--${name}: var(--deco-`);
    }
  });
});
