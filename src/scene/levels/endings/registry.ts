import type { ComponentType } from 'react';
import type { EndingSceneId } from '@/core/config';

/**
 * Ending scene registry — the Part 3 ↔ Part 4 seam (E17, issue #18).
 *
 * The EndingDirector resolves the RF-043 scene id and renders whatever
 * component this registry maps it to. Part 4 ("Escena Mediador; escena
 * Torre de Cristal; escena Subsuelo de Hierro") plugs its composed scenes
 * in HERE — one entry per `EndingSceneId`, each a zero-prop React
 * component (scripted camera + rótulo + Balanza summary + credits; no new
 * assets, SPEC 10 §4). Until Part 4 lands, every slot is `null` and the
 * director renders nothing.
 *
 * Keep this the ONLY edit point: the director must not know individual
 * ending scenes, and ending scenes must not re-run the computation.
 */
export const ENDING_SCENE_REGISTRY: Record<EndingSceneId, ComponentType | null> = {
  'ending-mediador': null, // Part 4: Mediador scene (4/4 split).
  'ending-torre-cristal': null, // Part 4: Torre de Cristal scene (≥5 Cristal).
  'ending-subsuelo-hierro': null, // Part 4: Subsuelo de Hierro scene (≥5 Hierro).
};
