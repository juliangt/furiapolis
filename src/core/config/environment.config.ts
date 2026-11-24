import type { Vec3 } from './game.config';

export interface DirectionalLightConfig {
  color: string;
  intensity: number;
  position: Vec3;
  shadow?: {
    bias: number;
    normalBias: number;
    /** Semilado del frustum ortográfico de sombra (cámara centralizada en el origen). */
    cameraExtent: number;
  };
}

export interface AccentLightConfig {
  color: string;
  intensity: number;
  position: Vec3;
  distance: number;
  decay: number;
}

export interface LightingConfig {
  ambient: { color: string; intensity: number };
  hemisphere: { sky: string; ground: string; intensity: number };
  /** Luz clave cálida (la que proyecta sombras). */
  key: DirectionalLightConfig;
  /** Contraluz frío, típico del expresionismo industrial. */
  rim: DirectionalLightConfig;
  /** Relleno tenue para levantar las sombras sin matar el contraste. */
  fill: DirectionalLightConfig;
  /** Acentos puntuales ámbar (farolas/proyectores de fachada). */
  accents: AccentLightConfig[];
}

/** Paleta y niebla del mundo: chiaroscuro azul-acero con dorados Art Déco. */
export const WORLD_PALETTE = {
  background: '#0a0d16',
  fog: { color: '#0a0d16', near: 28, far: 130 },
  floor: { color: '#10131d', roughness: 0.42, metalness: 0.55 },
  grid: { cell: '#20283c', section: '#c8a24a' },
  accentGold: '#d8a94e',
  accentSteel: '#7f9bd9',
};

/** Iluminación expresionista de alto contraste. Tunear aquí, no en la escena. */
export const LIGHTING_CONFIG: LightingConfig = {
  ambient: { color: '#1d2438', intensity: 0.55 },
  hemisphere: { sky: '#2b3550', ground: '#0a0c12', intensity: 0.35 },
  key: {
    color: '#ffd7a1',
    intensity: 2.6,
    position: [24, 32, 18],
    shadow: { bias: -0.0004, normalBias: 0.02, cameraExtent: 42 },
  },
  rim: { color: '#6e8cff', intensity: 2.2, position: [-26, 18, -30] },
  fill: { color: '#3b4a6e', intensity: 0.8, position: [-18, 10, 24] },
  accents: [
    { color: '#e8a94f', intensity: 22, distance: 30, decay: 2, position: [6, 2.4, 6] },
    { color: '#e8a94f', intensity: 22, distance: 30, decay: 2, position: [-6, 2.4, -6] },
  ],
};

// ---------------------------------------------------------------------------
// Port rain (E11 part 10, SPEC 09 §N3 "lluvia fina"): budget + follower box
// for `scene/PortRain.tsx` — ONE capped instanced draw (RF-123 family).
// ---------------------------------------------------------------------------
export const PORT_RAIN_CONFIG = {
  /** Streak count (CAPPED — never scale this up per level). */
  count: 420,
  /** Follower box half-extents around the player [x, y, z] (m). */
  boxHalf: [18, 11, 18] as const,
  /** Fall speed (m/s) — "lluvia fina": slow, angled drift. */
  fallSpeedMps: 9,
  /** Wind drift along +X inside the box (m/s). */
  driftX: 1.2,
} as const;
