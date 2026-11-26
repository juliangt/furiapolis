/**
 * Regression guard test for issue #119 (SPEC 11 §0/§2):
 *  - the scaffold HUD frame (brand header, phase chip, quality label,
 *    camera-mode buttons) must not come back in `HUD.tsx`;
 *  - debug controls must stay behind the DEV gate in both the HUD
 *    toggle button and `DebugPanel`.
 *
 * Approach (same documented heuristic as `core/i18n/catalog.test.ts`):
 * a source scan of the affected files. It fails on the pre-fix code,
 * where `HUD.tsx` rendered the scaffold chrome and an ungated debug
 * button and `DebugPanel` rendered in production.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (rel: string): string => readFileSync(join(__dirname, rel), 'utf8');

describe('issue #119 — scaffold frame removal and DEV-only debug controls', () => {
  it('HUD.tsx no longer renders the scaffold brand header', () => {
    const src = read('./HUD.tsx');
    expect(src).not.toContain('hud__brand');
    expect(src).not.toContain('hud__title');
    expect(src).not.toContain('hud__version');
    expect(src).not.toContain('GAME_CONFIG');
  });

  it('HUD.tsx no longer renders the quality label or camera-mode buttons', () => {
    const src = read('./HUD.tsx');
    expect(src).not.toContain('cycleQuality');
    expect(src).not.toContain('setCameraModeId');
    expect(src).not.toContain('CAMERA_MODE_ORDER');
    expect(src).not.toContain("t('hud.quality'");
  });

  it('HUD.tsx no longer renders the raw phase chip', () => {
    const src = read('./HUD.tsx');
    expect(src).not.toContain('phase.toUpperCase()');
  });

  it('HUD.tsx keeps pause and the keymap entry point', () => {
    const src = read('./HUD.tsx');
    expect(src).toContain("t('hud.pause')");
    expect(src).toContain("t('hud.resume')");
    expect(src).toContain("t('hud.controls')");
  });

  it('HUD.tsx gates the debug toggle button behind the DEV check', () => {
    const src = read('./HUD.tsx');
    // The debug button exists...
    expect(src).toContain('hud__debug-toggle');
    // ...and is built ONLY inside a raw module-scope DEV gate, so the
    // bundler folds it away (the button and its debugStore usage are
    // eliminated from the production bundle, not merely hidden).
    expect(src).toMatch(
      /const debugToggleButton = import\.meta\.env\.DEV && \([\s\S]*hud__debug-toggle/,
    );
    // No ungated render path for the toggle.
    expect(src.match(/hud__debug-toggle/g)).toHaveLength(1);
  });

  it('DebugPanel never renders in the production build', () => {
    const src = read('./DebugPanel.tsx');
    expect(src).toMatch(/if \(!visible \|\| !import\.meta\.env\.DEV\) return null;/);
  });
});
