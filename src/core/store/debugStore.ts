import { create } from 'zustand';
import { gameEvents } from '@/core/events';

export interface RuntimeStats {
  fps: number;
  frameMs: number;
  drawCalls: number;
  /** Vision mode at sampling time (issue #5 phase 6 instrumentation). */
  visionActive: boolean;
  /** Rolling ~1 s average frame ms with vision ON; 0 = no sample yet. */
  frameMsVisionOn: number;
  /** Rolling ~1 s average frame ms with vision OFF; 0 = no sample yet. */
  frameMsVisionOff: number;
  /** Draw calls last seen with vision ON; 0 = no sample yet. */
  drawCallsVisionOn: number;
  /** Draw calls last seen with vision OFF; 0 = no sample yet. */
  drawCallsVisionOff: number;
}

/** Presupuesto de física (SPEC 13 §13, E07c parte 7): muestreado ~2 Hz
 * desde dentro de <Physics> (ver scene/PhysicsStatsSampler). */
export interface PhysicsRuntimeStats {
  colliders: number;
  collidersFixed: number;
  collidersKinematic: number;
  collidersDynamic: number;
  /** Objetivo ≤ 40 (SPEC 13 §13). */
  kinematicBodies: number;
  /** Cámara + puntería (raycasts por frame). Objetivo ≤ 40. */
  raycastsPerFrame: number;
  /** Tiempo de paso de Rapier (ms/frame medio). Objetivo ≤ 2 ms. */
  physicsMs: number;
}

export const EMPTY_PHYSICS_STATS: PhysicsRuntimeStats = {
  colliders: 0,
  collidersFixed: 0,
  collidersKinematic: 0,
  collidersDynamic: 0,
  kinematicBodies: 0,
  raycastsPerFrame: 0,
  physicsMs: 0,
};

function physicsStatsEqual(a: PhysicsRuntimeStats, b: PhysicsRuntimeStats): boolean {
  return (
    a.colliders === b.colliders &&
    a.collidersFixed === b.collidersFixed &&
    a.collidersKinematic === b.collidersKinematic &&
    a.collidersDynamic === b.collidersDynamic &&
    a.kinematicBodies === b.kinematicBodies &&
    a.raycastsPerFrame === b.raycastsPerFrame &&
    a.physicsMs === b.physicsMs
  );
}

export interface DebugState {
  panelVisible: boolean;
  /** Wireframes de colisionadores de Rapier. */
  physicsDebugVisible: boolean;
  /** Grid del suelo (WorldBounds). */
  gridVisible: boolean;
  /** Muestreado ~2 Hz desde dentro del Canvas (ver scene/StatsSampler). */
  stats: RuntimeStats;
  /** Muestreado ~2 Hz desde dentro de <Physics> (E07c parte 7). */
  physicsStats: PhysicsRuntimeStats;
  togglePanel: () => void;
  setPanelVisible: (visible: boolean) => void;
  setPhysicsDebugVisible: (visible: boolean) => void;
  toggleGrid: () => void;
  reportStats: (stats: RuntimeStats) => void;
  reportPhysicsStats: (stats: PhysicsRuntimeStats) => void;
}

export const useDebugStore = create<DebugState>()((set, get) => ({
  panelVisible: false,
  physicsDebugVisible: false,
  gridVisible: true,
  stats: {
    fps: 0,
    frameMs: 0,
    drawCalls: 0,
    visionActive: false,
    frameMsVisionOn: 0,
    frameMsVisionOff: 0,
    drawCallsVisionOn: 0,
    drawCallsVisionOff: 0,
  },
  physicsStats: { ...EMPTY_PHYSICS_STATS },

  togglePanel: () => {
    const enabled = !get().panelVisible;
    set({ panelVisible: enabled });
    gameEvents.emit('debug:panel-toggled', { enabled });
  },

  setPanelVisible: (panelVisible) => set({ panelVisible }),
  setPhysicsDebugVisible: (physicsDebugVisible) => set({ physicsDebugVisible }),
  toggleGrid: () => set((state) => ({ gridVisible: !state.gridVisible })),

  reportStats: (stats) => {
    const current = get().stats;
    // Solo actualiza si algo cambió: evita re-renders idénticos.
    if (
      current.fps === stats.fps &&
      current.frameMs === stats.frameMs &&
      current.drawCalls === stats.drawCalls &&
      current.visionActive === stats.visionActive &&
      current.frameMsVisionOn === stats.frameMsVisionOn &&
      current.frameMsVisionOff === stats.frameMsVisionOff &&
      current.drawCallsVisionOn === stats.drawCallsVisionOn &&
      current.drawCallsVisionOff === stats.drawCallsVisionOff
    ) {
      return;
    }
    set({ stats });
  },

  reportPhysicsStats: (stats) => {
    if (physicsStatsEqual(get().physicsStats, stats)) return;
    set({ physicsStats: stats });
  },
}));
