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

export interface DebugState {
  panelVisible: boolean;
  /** Wireframes de colisionadores de Rapier. */
  physicsDebugVisible: boolean;
  /** Grid del suelo (WorldBounds). */
  gridVisible: boolean;
  /** Muestreado ~2 Hz desde dentro del Canvas (ver scene/StatsSampler). */
  stats: RuntimeStats;
  togglePanel: () => void;
  setPanelVisible: (visible: boolean) => void;
  setPhysicsDebugVisible: (visible: boolean) => void;
  toggleGrid: () => void;
  reportStats: (stats: RuntimeStats) => void;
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
}));
