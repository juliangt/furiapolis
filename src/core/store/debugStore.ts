import { create } from 'zustand';
import { gameEvents } from '@/core/events';

export interface RuntimeStats {
  fps: number;
  frameMs: number;
  drawCalls: number;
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
  stats: { fps: 0, frameMs: 0, drawCalls: 0 },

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
      current.drawCalls === stats.drawCalls
    ) {
      return;
    }
    set({ stats });
  },
}));
