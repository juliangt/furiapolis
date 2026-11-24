import type { Vec3 } from './game.config';
import { t } from '@/core/i18n';
import { PLAYER_CAMERA_CONFIG } from './player.config';

export type CameraModeId = 'orbit' | 'orbit-player' | 'cinematic' | 'surveillance';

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
  } satisfies Record<CameraModeId, CameraModeDefinition>,
};
