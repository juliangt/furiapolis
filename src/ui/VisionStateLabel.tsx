import { t } from '@/core/i18n';
import { useVisionStore } from '@/core/store';

/**
 * Whether the Schematic Vision state label (issue #123, SPEC 11 §2
 * "Etiquetas de estado") should be shown: only while actually playing with
 * Vision active. Paused/menu phases own the screen — the label must not sit
 * under modal overlays.
 */
export function shouldShowVisionLabel(phase: string, visionActive: boolean): boolean {
  return phase === 'playing' && visionActive;
}

/**
 * Small state label «Visión Esquemática» (issue #123, SPEC 11 §2): mirrors
 * the reticle lock caption convention — a low-emphasis chip that identifies
 * the active Vision mode without adding noise. Rendered inside the HUD root,
 * so it fades with the HUD idle rule (`hud--dim`, SPEC 11 §2) and never
 * wakes the idle timer itself.
 *
 * Subscribes to `visionStore` only (event-rate changes via zustand), never
 * the frame loop (AGENTS.md rule 1). Thin React component: the testable
 * decision lives in `shouldShowVisionLabel` (tested in
 * `visionStateLabel.test.ts`); rendering is a single catalog-driven span.
 */
export function VisionStateLabel() {
  const visionActive = useVisionStore((state) => state.visionActive);
  if (!visionActive) return null;
  return (
    <span className="hud__vision-label" aria-hidden>
      {t('hud.vision.label')}
    </span>
  );
}
