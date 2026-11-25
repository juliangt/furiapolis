import { create } from 'zustand';
import type { EntityKind, GamePhase } from '@/core/config';
import { gameEvents } from '@/core/events';

export interface GameState {
  /** Fase de alto nivel del bucle de la app (sin mecánicas). */
  phase: GamePhase;
  /** Registro liviano de entidades vivas, para HUD y panel de debug. */
  entities: Record<string, EntityKind>;
  setPhase: (phase: GamePhase) => void;
  /** Transición canónica loading → playing (disparada por la pantalla de carga). */
  enterGame: () => void;
  registerEntity: (id: string, kind: EntityKind) => void;
  unregisterEntity: (id: string) => void;
}

/**
 * Estado de juego global, FUERA de React: usable desde useFrame, sistemas
 * puros o la consola. Las mutaciones de fase emiten al bus para que cualquier
 * capa reaccione sin acoplarse a este store.
 */
export const useGameStore = create<GameState>()((set, get) => ({
  // E19 part 3 (issue #20): the app BOOTS at the main menu — the save is
  // loaded and the boot level composed by the app entry before React mounts,
  // but the game only enters through the menu (Continue / New game).
  phase: 'menu',
  entities: {},

  setPhase: (phase) => {
    const previous = get().phase;
    if (previous === phase) return;
    set({ phase });
    gameEvents.emit('game:phase-changed', { previous, next: phase });
  },

  enterGame: () => get().setPhase('playing'),

  registerEntity: (id, kind) =>
    set((state) =>
      state.entities[id] === kind ? state : { entities: { ...state.entities, [id]: kind } },
    ),

  unregisterEntity: (id) =>
    set((state) => {
      if (!(id in state.entities)) return state;
      const { [id]: _removed, ...rest } = state.entities;
      return { entities: rest };
    }),
}));

/** Selector atómico: evita re-renders si solo importa el número de entidades. */
export const selectEntityCount = (state: GameState): number => Object.keys(state.entities).length;
