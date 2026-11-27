import type { Vec3 } from './game.config';
import { t } from '@/core/i18n';
import { PLAYER_CAMERA_CONFIG } from './player.config';

export type CameraModeId =
  | 'orbit'
  | 'orbit-player'
  | 'menu'
  | 'cinematic'
  | 'surveillance'
  | 'confiteria'
  | 'obelisco-ride'
  | 'ending-mediador'
  | 'ending-torre-cristal'
  | 'ending-subsuelo-hierro';

export interface CameraModeDefinition {
  id: CameraModeId;
  /** Etiqueta mostrada en el HUD. */
  label: string;
  fov: number;
  /** Punto de vista inicial (modos scripted) o fijo (modos estáticos). */
  position: Vec3;
  /** Punto hacia el que la cámara apunta. */
  target: Vec3;
  /** Factor de amortiguación por segundo (mayor = más rápido/rígido). */
  damping: number;
  /**
   * Player-follow scripted mode (E17 part 1, issue #18): when set, the rig
   * keeps this offset RELATIVE to the player capsule (see
   * `playerRuntime.position`) instead of orbiting a fixed point — the
   * ceremonial elevator ride moves its rider, so a static drift pose can't
   * hold it. `targetLift` raises the look-at point above the player origin.
   */
  followOffset?: { position: Vec3; targetLift: number };
  /**
   * Dolly path (E17 part 4, issue #18 — ending scenes): an eased glide
   * `positionFrom → positionTo` / `targetFrom → targetTo` over `durationS`
   * (smoothstep, then the pose HOLDS at the `to` keyframe). When present it
   * takes precedence over `drift` in `resolveScriptedPose`.
   */
  dolly?: {
    positionFrom: Vec3;
    positionTo: Vec3;
    targetFrom: Vec3;
    targetTo: Vec3;
    durationS: number;
  };
  /**
   * Deriva automática para modos "scripted". Si se omite, la cámara queda
   * clavada en `position`/`target` (trípode virtual).
   */
  drift?: {
    radius: number;
    /** Rad/s. */
    angularSpeed: number;
    baseHeight: number;
    bobSpeed: number;
    bobAmplitude: number;
  };
}

/**
 * Configuración declarativa de cámaras. Añadir un modo nuevo = añadir una
 * entrada aquí; CameraRig lo consume sin cambios de código.
 */
export const CAMERA_CONFIG = {
  near: 0.1,
  far: 260,
  defaultModeId: 'cinematic' as CameraModeId,
  modes: {
    orbit: {
      id: 'orbit',
      label: t('camera.mode.orbit'),
      fov: 55,
      position: [16, 11, 16],
      target: [0, 4, 0],
      damping: 10,
    },
    'orbit-player': {
      id: 'orbit-player',
      label: t('camera.mode.orbitPlayer'),
      // SPEC 06 §2: 60° for the gameplay camera (55° in Schematic Vision, P3).
      fov: 60,
      // Initial pose (behind the spawn point); the rig overrides it every
      // frame from the player snapshot + orbit input.
      position: [0, PLAYER_CAMERA_CONFIG.targetHeight, PLAYER_CAMERA_CONFIG.distance],
      target: [0, PLAYER_CAMERA_CONFIG.targetHeight, 0],
      damping: PLAYER_CAMERA_CONFIG.smoothing,
    },
    cinematic: {
      id: 'cinematic',
      label: t('camera.mode.cinematic'),
      fov: 42,
      position: [18, 7, 14],
      target: [0, 5, 0],
      damping: 2.5,
      drift: {
        radius: 19,
        angularSpeed: 0.045,
        baseHeight: 6.5,
        bobSpeed: 0.25,
        bobAmplitude: 1.4,
      },
    },
    surveillance: {
      id: 'surveillance',
      label: t('camera.mode.surveillance'),
      fov: 34,
      position: [-24, 19, -26],
      target: [0, 4, 0],
      damping: 5,
    },
    // Main menu (E19 part 3, issue #20): slow cinematic drift over the city
    // landmark behind the menu plate. The rig picks it while
    // `gameStore.phase === 'menu'` — the player's saved camera mode is never
    // touched, and it is NOT offered in the HUD mode buttons.
    menu: {
      id: 'menu',
      label: t('camera.mode.menu'),
      fov: 44,
      position: [17, 9, 17],
      target: [0, 7, 0],
      damping: 1.4,
      drift: {
        radius: 21,
        angularSpeed: 0.03,
        baseHeight: 9,
        bobSpeed: 0.18,
        bobAmplitude: 1.1,
      },
    },
    // Slot-upgrade interlude (RF-088, issue #41 part 5): slow scripted drift
    // around the Confitería del Molino Aéreo backdrop — issue #131 mounts
    // the real `landmark.molino-aereo` at the composition point this pose
    // frames ([0,0,-22] in the N2/N5 scenes; front turned south). NOT
    // offered in the HUD mode buttons — `interludeModeIds` below filters it
    // out; the interlude conductor switches to it and restores the player's
    // previous mode.
    confiteria: {
      id: 'confiteria',
      label: t('camera.mode.confiteria'),
      fov: 40,
      position: [16, 9, 6],
      target: [0, 10, -22],
      damping: 1.6,
      drift: {
        radius: 14,
        angularSpeed: 0.04,
        baseHeight: 5.5,
        bobSpeed: 0.2,
        bobAmplitude: 0.8,
      },
    },
    // N8 access elevator ride (E17 part 1, issue #18 — plan: "transporte de
    // viaje con cámara cedida"): player-follow pose slightly above/behind
    // the rider looking up along the obelisk shaft and out over the city.
    // The access-scene conductor (scene/levels/level-08) owns switching and
    // restore; NOT offered in the HUD mode buttons.
    'obelisco-ride': {
      id: 'obelisco-ride',
      label: t('camera.mode.obeliscoRide'),
      fov: 50,
      position: [0, 0, 0],
      target: [0, 0, 0],
      damping: 1.6,
      followOffset: { position: [7.5, 3, 11], targetLift: 3 },
    },
    // ------------------------------------------------------------------
    // E17 part 4 (issue #18) — the 3 ending-scene dollies (SPEC 10 §4).
    // Config-driven poses over the ending compositions (endings.config.ts
    // owns choreography); NOT offered in the HUD buttons (interludeModeIds).
    // ------------------------------------------------------------------
    // Mediador: glide from over the cloud sea up along the Obelisco portal
    // (plaza at [0,-48,56]) toward the crown — dawn breaking over the city.
    'ending-mediador': {
      id: 'ending-mediador',
      label: t('camera.mode.endingMediador'),
      fov: 46,
      position: [22, -34, 74],
      target: [0, -34, 56],
      damping: 1.2,
      dolly: {
        positionFrom: [22, -34, 74],
        positionTo: [10, -12, 64],
        targetFrom: [0, -34, 56],
        targetTo: [0, 6, 56],
        durationS: 30,
      },
    },
    // Torre de Cristal: start framing the arena, then pull back and up while
    // the tower ring rises past it — the utopia detaching from the city.
    'ending-torre-cristal': {
      id: 'ending-torre-cristal',
      label: t('camera.mode.endingTorreCristal'),
      fov: 44,
      position: [26, 6, 40],
      target: [0, 8, 0],
      damping: 1.2,
      dolly: {
        positionFrom: [26, 6, 40],
        positionTo: [38, 30, 56],
        targetFrom: [0, 8, 0],
        targetTo: [0, 20, 0],
        durationS: 28,
      },
    },
    // Subsuelo de Hierro: descend from the arena edge into the machine pit —
    // ending framed on the Usina cluster as the lights go out.
    'ending-subsuelo-hierro': {
      id: 'ending-subsuelo-hierro',
      label: t('camera.mode.endingSubsueloHierro'),
      fov: 48,
      position: [4, -2, 26],
      target: [0, -4, 4],
      damping: 1.2,
      dolly: {
        positionFrom: [4, -2, 26],
        positionTo: [26, -22, 44],
        targetFrom: [0, -4, 4],
        targetTo: [8, -30, 28],
        durationS: 28,
      },
    },
  } satisfies Record<CameraModeId, CameraModeDefinition>,
  /**
   * Modes reserved for scripted narrative moments; never listed in the HUD
   * camera buttons (the interlude conductor owns switching and restore).
   */
  interludeModeIds: [
    'confiteria',
    'obelisco-ride',
    // Ending-scene dollies (E17 part 4) — scripted narrative modes.
    'ending-mediador',
    'ending-torre-cristal',
    'ending-subsuelo-hierro',
  ] as readonly CameraModeId[],
};
