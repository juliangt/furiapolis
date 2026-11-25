import type { ComponentType } from 'react';
import type { EndingSceneId } from '@/core/config';
import { EndingMediador } from './EndingMediador';
import { EndingTorreCristal } from './EndingTorreCristal';
import { EndingSubsueloHierro } from './EndingSubsueloHierro';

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
 *
 * E17 part 4 (issue #18): all 3 slots filled — each scene is a pure
 * composition (`EndingSceneShell` conductor + kit/landmark backdrop, no
 * genre logic, no new assets), ending with the Part-5 seam
 * (`ending:scene-finished` / `endingStore.sceneFinished`).
 */
export const ENDING_SCENE_REGISTRY: Record<EndingSceneId, ComponentType | null> = {
  'ending-mediador': EndingMediador, // 4/4 split — dawn over the estuary.
  'ending-torre-cristal': EndingTorreCristal, // ≥5 Cristal — towers lifting.
  'ending-subsuelo-hierro': EndingSubsueloHierro, // ≥5 Hierro — usina blackout.
};
