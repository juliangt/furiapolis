import type { Vec3 } from './game.config';

export interface PhysicsConfig {
  /** Gravedad global del mundo Rapier (m/s²). */
  gravity: Vec3;
  /** Límites del área jugable (plano XZ). */
  bounds: {
    /** [ancho, profundidad] en metros. */
    size: [number, number];
    wallHeight: number;
    floorThickness: number;
    wallThickness: number;
  };
  /** Material por defecto de los fixtures (suelo/muros). */
  fixtures: {
    friction: number;
    restitution: number;
  };
}

/**
 * Física: el mundo se crea siempre (base preparada para integrar cuerpos),
 * hoy solo con suelo, muros de contención y cuerpos de prueba mínimos.
 */
export const PHYSICS_CONFIG: PhysicsConfig = {
  gravity: [0, -9.81, 0],
  bounds: {
    size: [90, 90],
    wallHeight: 14,
    floorThickness: 1,
    wallThickness: 1,
  },
  fixtures: {
    friction: 0.9,
    restitution: 0.15,
  },
};
