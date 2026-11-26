/**
 * Tests for the Schematic Vision state label (issue #123, SPEC 11 §2
 * "Etiquetas de estado").
 *
 * The pure gating decision (`shouldShowVisionLabel`) is unit-tested
 * directly. Rendering is a thin single-span React component (vitest runs
 * in a node environment — no DOM), so the wiring in `HUD.tsx` and the
 * catalog-driven text are covered with the same documented source-scan
 * heuristic as `hudChromeGuard.test.ts` / `core/i18n/catalog.test.ts`.
 * All assertions fail on the pre-fix code, where no vision label existed.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { shouldShowVisionLabel } from './VisionStateLabel';
import { t } from '@/core/i18n';
import { useVisionStore } from '@/core/store';

const read = (rel: string): string => readFileSync(join(__dirname, rel), 'utf8');

describe('shouldShowVisionLabel (issue #123 AC1)', () => {
  it('shows only while playing AND vision active', () => {
    expect(shouldShowVisionLabel('playing', true)).toBe(true);
  });

  it('hides when vision is off', () => {
    expect(shouldShowVisionLabel('playing', false)).toBe(false);
  });

  it('hides in every non-playing phase (menu / paused / loading / ended)', () => {
    for (const phase of ['menu', 'paused', 'loading', 'ended', 'anything-else']) {
      expect(shouldShowVisionLabel(phase, true)).toBe(false);
      expect(shouldShowVisionLabel(phase, false)).toBe(false);
    }
  });
});

describe('catalog + wiring (source-scan, node test environment)', () => {
  it('catalog key resolves to the SPEC 11 §2 design string', () => {
    expect(t('hud.vision.label')).toBe('Visión Esquemática');
  });

  it('vision store starts inactive and toggles', () => {
    expect(useVisionStore.getState().visionActive).toBe(false);
    useVisionStore.getState().toggleVision();
    expect(useVisionStore.getState().visionActive).toBe(true);
    useVisionStore.getState().toggleVision();
    expect(useVisionStore.getState().visionActive).toBe(false);
  });

  it('HUD renders the label while playing, inside the idle-fading root', () => {
    const src = read('./HUD.tsx');
    expect(src).toContain('<VisionStateLabel />');
    // Same gameplay-only gating as the other HUD layers.
    expect(src).toMatch(/phase === 'playing' && <VisionStateLabel \/>/);
  });

  it('VisionStateLabel reads the vision store and the catalog — no hardcoded Spanish', () => {
    const src = read('./VisionStateLabel.tsx');
    expect(src).toContain('useVisionStore');
    expect(src).toContain("t('hud.vision.label')");
  });

  it('ui.css styles the label so it inherits the HUD idle fade context', () => {
    const css = read('./ui.css');
    expect(css).toContain('.hud__vision-label');
    expect(css).toMatch(/\.hud__vision-label[^}]*pointer-events:\s*none/);
  });
});
