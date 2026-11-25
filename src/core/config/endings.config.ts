import type { Vec3 } from './game.config';
import type { EndingSceneId } from './balance.config';
import type { StratumLighting } from './levels.config';
import type { CameraModeId } from './camera.config';

/**
 * ENDING SCENES (RF-043 / SPEC 10 §4, E17 part 4, issue #18).
 *
 * Pure DATA for the 3 ending scenes — scene files in
 * `scene/levels/endings/` are thin compositions of this config (AGENTS rule:
 * `scene/` composes, params live in `core/config/`). No new assets (plan
 * risk rule): every scene = scripted camera (CAMERA_CONFIG dolly modes) +
 * kit/landmark composition + palette/fog RAMP (from → to, animated via refs)
 * + a title card (i18n keys). When an element is missing the composition
 * SIMPLIFIES (plan rule), never grows a new asset.
 *
 * Sequencing (seconds, from scene mount):
 *   0      fade from black → camera hand-over to the scene's dolly mode
 *   title  title card window (i18n title + subtitle)
 *   ramp   palette/light rig lerps from `lightingFrom` → `lightingTo`
 *   end    fade to black → `ending:scene-finished {sceneId}` (Part 5 seam)
 *          → fade back in holding the tableau until Part 5 takes over.
 */

/** Lighting + accents, in one block (the rig lerps these as a unit). */
export interface EndingRig {
  lighting: StratumLighting;
  accents: Array<{ color: string; intensity: number; position: Vec3; distance: number; decay: number }>;
  fog: { color: string; density: number };
  background: string;
}

export interface EndingSceneConfig {
  id: EndingSceneId;
  /** Camera mode id declared in `CAMERA_CONFIG.modes` (dolly scripted). */
  cameraModeId: CameraModeId;
  /** Cinematic length before the finished seam fires. */
  durationS: number;
  /** [showAtS, hideAtS] window for the title card. */
  titleWindowS: [number, number];
  /** Duration of the palette/light ramp from → to. */
  rampS: number;
  /** i18n keys for the title card (RF-109 — no literals in scene/ui). */
  titleKey: string;
  subtitleKey: string;
  /** Palette/fog/light state at mount and at ramp end. */
  rigFrom: EndingRig;
  rigTo: EndingRig;
}

/** Shared choreography defaults (per-scene overrides stay in the table). */
export const ENDING_SEQUENCE_CONFIG = {
  /** Fade-in from black at scene start. */
  fadeInDelayMs: 350,
  fadeInMs: 1600,
  /** Finish fade + the scene-finished seam, then reveal the held tableau. */
  finishFadeMs: 900,
  finishSeamDelayMs: 1000,
  finishRevealDelayMs: 2200,
} as const;

export const ENDING_SCENES_CONFIG: Record<EndingSceneId, EndingSceneConfig> = {
  // -------------------------------------------------------------------
  // MEDIADOR (4/4): dawn over the estuary from the Obelisco portal —
  // warm ramp, the plaza lamps lit, the dome ring glowing gold.
  // -------------------------------------------------------------------
  'ending-mediador': {
    id: 'ending-mediador',
    cameraModeId: 'ending-mediador',
    durationS: 34,
    titleWindowS: [6, 13],
    rampS: 26,
    titleKey: 'ending.title.mediador',
    subtitleKey: 'ending.subtitle.mediador',
    rigFrom: {
      // Pre-dawn steel blue, city still dark.
      fog: { color: '#141c2c', density: 0.03 },
      background: '#101828',
      lighting: {
        ambient: { color: '#1d2438', intensity: 0.5 },
        hemisphere: { sky: '#2b3550', ground: '#0a0c12', intensity: 0.35 },
        key: {
          color: '#9db4d8',
          intensity: 1.2,
          position: [-30, 18, -20],
          shadow: { bias: -0.0004, normalBias: 0.02, cameraExtent: 60 },
        },
        rim: { color: '#6e8cff', intensity: 1.6, position: [-26, 18, -30] },
        fill: { color: '#3b4a6e', intensity: 0.6, position: [-18, 10, 24] },
        spots: [],
      },
      accents: [
        { color: '#e8a94f', intensity: 14, distance: 30, decay: 2, position: [0, -38, 46] },
        { color: '#e8a94f', intensity: 14, distance: 30, decay: 2, position: [10, -38, 58] },
      ],
    },
    rigTo: {
      // Dawn: warm gold key flooding the plaza from the estuary side.
      fog: { color: '#c9884e', density: 0.016 },
      background: '#e0a25e',
      lighting: {
        ambient: { color: '#4a3423', intensity: 0.7 },
        hemisphere: { sky: '#e8b878', ground: '#2a180d', intensity: 0.5 },
        key: {
          color: '#ffc884',
          intensity: 3.2,
          position: [34, 12, 44],
          shadow: { bias: -0.0004, normalBias: 0.02, cameraExtent: 60 },
        },
        rim: { color: '#ffd9a8', intensity: 1.8, position: [-26, 18, -30] },
        fill: { color: '#c98a52', intensity: 0.9, position: [-18, 10, 24] },
        spots: [],
      },
      accents: [
        { color: '#ffcf8e', intensity: 26, distance: 34, decay: 2, position: [0, -38, 46] },
        { color: '#ffcf8e', intensity: 26, distance: 34, decay: 2, position: [10, -38, 58] },
      ],
    },
  },

  // -------------------------------------------------------------------
  // TORRE DE CRISTAL (≥5 Cristal): silent floating utopia — cold silver
  // palette, the tower ring RISES past the arena, the subsuelo dims.
  // -------------------------------------------------------------------
  'ending-torre-cristal': {
    id: 'ending-torre-cristal',
    cameraModeId: 'ending-torre-cristal',
    durationS: 32,
    titleWindowS: [6, 13],
    rampS: 24,
    titleKey: 'ending.title.torre-cristal',
    subtitleKey: 'ending.subtitle.torre-cristal',
    rigFrom: {
      fog: { color: '#1a2436', density: 0.026 },
      background: '#141d2e',
      lighting: {
        ambient: { color: '#22304a', intensity: 0.5 },
        hemisphere: { sky: '#31435f', ground: '#0a0c12', intensity: 0.35 },
        key: {
          color: '#c9dcff',
          intensity: 1.6,
          position: [20, 40, 16],
          shadow: { bias: -0.0004, normalBias: 0.02, cameraExtent: 60 },
        },
        rim: { color: '#7fa2ff', intensity: 2.2, position: [-26, 18, -30] },
        fill: { color: '#3b4a6e', intensity: 0.5, position: [-18, 10, 24] },
        spots: [],
      },
      accents: [
        { color: '#bfd6ff', intensity: 16, distance: 36, decay: 2, position: [26, -6, -14] },
        { color: '#bfd6ff', intensity: 16, distance: 36, decay: 2, position: [-22, -6, 20] },
      ],
    },
    rigTo: {
      // Utopia aloft: pale silver light, the world below in cold penumbra.
      fog: { color: '#9db6d4', density: 0.014 },
      background: '#b9cee2',
      lighting: {
        ambient: { color: '#3d5273', intensity: 0.8 },
        hemisphere: { sky: '#dfe9f6', ground: '#1a2436', intensity: 0.55 },
        key: {
          color: '#eaf2ff',
          intensity: 3.0,
          position: [20, 48, 16],
          shadow: { bias: -0.0004, normalBias: 0.02, cameraExtent: 60 },
        },
        rim: { color: '#9dbcff', intensity: 2.6, position: [-26, 18, -30] },
        fill: { color: '#7f9bd9', intensity: 0.8, position: [-18, 10, 24] },
        spots: [],
      },
      accents: [
        { color: '#e6f0ff', intensity: 30, distance: 40, decay: 2, position: [26, -6, -14] },
        { color: '#e6f0ff', intensity: 30, distance: 40, decay: 2, position: [-22, -6, 20] },
      ],
    },
  },

  // -------------------------------------------------------------------
  // SUBSUELO DE HIERRO (≥5 Hierro): the Usina roaring under a smoke sky —
  // the rig FALLS toward blackout, furnace accents dying one by one.
  // -------------------------------------------------------------------
  'ending-subsuelo-hierro': {
    id: 'ending-subsuelo-hierro',
    cameraModeId: 'ending-subsuelo-hierro',
    durationS: 32,
    titleWindowS: [6, 13],
    rampS: 24,
    titleKey: 'ending.title.subsuelo-hierro',
    subtitleKey: 'ending.subtitle.subsuelo-hierro',
    rigFrom: {
      fog: { color: '#4a2c18', density: 0.042 },
      background: '#2c1a10',
      lighting: {
        ambient: { color: '#3a2318', intensity: 0.55 },
        hemisphere: { sky: '#5c3a24', ground: '#140a06', intensity: 0.4 },
        key: {
          color: '#ffcf9a',
          intensity: 2.2,
          position: [8, 30, 14],
          shadow: { bias: -0.0004, normalBias: 0.02, cameraExtent: 60 },
        },
        rim: { color: '#ff8a3d', intensity: 1.8, position: [-32, 16, -28] },
        fill: { color: '#5c3624', intensity: 0.6, position: [-20, 10, 26] },
        spots: [],
      },
      accents: [
        { color: '#ff9a4a', intensity: 24, distance: 30, decay: 2, position: [12, -34, 26] },
        { color: '#ff9a4a', intensity: 24, distance: 30, decay: 2, position: [20, -34, 34] },
        { color: '#e8a94f', intensity: 18, distance: 30, decay: 2, position: [4, -34, 36] },
      ],
    },
    rigTo: {
      // Blackout: the towers' power went down here as smoke and furnaces —
      // near-dark, but the machine hall must stay legible in silhouette.
      fog: { color: '#1d130a', density: 0.042 },
      background: '#120b06',
      lighting: {
        ambient: { color: '#2a1a10', intensity: 0.5 },
        hemisphere: { sky: '#3a2410', ground: '#0d0704', intensity: 0.3 },
        key: {
          color: '#d97a35',
          intensity: 1.4,
          position: [8, 30, 14],
          shadow: { bias: -0.0004, normalBias: 0.02, cameraExtent: 60 },
        },
        rim: { color: '#b4551e', intensity: 1.2, position: [-32, 16, -28] },
        fill: { color: '#3a2214', intensity: 0.45, position: [-20, 10, 26] },
        spots: [],
      },
      accents: [
        { color: '#ff9a4a', intensity: 8, distance: 30, decay: 2, position: [12, -34, 26] },
        { color: '#ff9a4a', intensity: 0, distance: 26, decay: 2, position: [20, -34, 34] },
        { color: '#e8a94f', intensity: 0, distance: 26, decay: 2, position: [4, -34, 36] },
      ],
    },
  },
};
