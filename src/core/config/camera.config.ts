import type { Vec3 } from './game.config';

export type CameraModeId = 'orbit' | 'cinematic' | 'surveillance';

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
      label: 'Órbita libre',
      fov: 55,
      position: [16, 11, 16],
      target: [0, 4, 0],
      damping: 10,
    },
    cinematic: {
      id: 'cinematic',
      label: 'Cinemática',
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
      label: 'Vigilancia',
      fov: 34,
      position: [-24, 19, -26],
      target: [0, 4, 0],
      damping: 5,
    },
  } satisfies Record<CameraModeId, CameraModeDefinition>,
};
