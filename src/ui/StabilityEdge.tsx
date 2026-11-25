import { useEffect, useRef } from 'react';
import { useHarmonyStore } from '@/core/store';
import './ui.css';

/**
 * Throttle for stability-edge DOM writes, in ms (~10 Hz, SPEC 11 §2). The
 * harmony store is written per frame (materiality-gated); this component
 * reads it on a rAF loop at this cadence and mutates CSS custom properties
 * DIRECTLY on the DOM node — zero React re-renders from stability (AGENTS.md
 * rule 1). Same pattern as the channel-progress writes of `FrequencySlots`.
 */
const STABILITY_WRITE_INTERVAL_MS = 100;

/**
 * Screen-edge stability communication — RF-103 / SPEC 11 §2 (issue #20
 * part 2): an UI edge layer (glow + Déco outline framing) in the feedback
 * tier colors whose intensity maps to the Stability feedback curve. NO
 * numbers are ever displayed (RF-103). This is UI-only; it coordinates with
 * the scene-side PostFX vignette (SPEC 05 §1.2), which keeps the world-space
 * effect — this layer adds the crisp screen-edge framing on top.
 *
 * Read path: `harmonyStore.feedback` (tier + vignetteIntensity 0–1). The
 * tier picks the color via a `data-tier` attribute (CSS), the intensity is
 * written as the `--stability-edge` custom property. Full stability (tier 0)
 * writes intensity 0 → the layer is invisible and costs nothing.
 */
export function StabilityEdge() {
  const edgeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let raf = 0;
    let lastWrite = 0;
    let lastTier = -1;
    const loop = (time: number) => {
      raf = requestAnimationFrame(loop);
      if (time - lastWrite < STABILITY_WRITE_INTERVAL_MS) return;
      lastWrite = time;
      const edge = edgeRef.current;
      if (!edge) return;
      const { tier, vignetteIntensity } = useHarmonyStore.getState().feedback;
      if (tier !== lastTier) {
        lastTier = tier;
        edge.dataset.tier = String(tier);
      }
      edge.style.setProperty('--stability-edge', vignetteIntensity.toFixed(3));
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <div ref={edgeRef} className="stability-edge" data-tier="0" aria-hidden />;
}
