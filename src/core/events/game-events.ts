import type { CameraModeId } from '../config/camera.config';
import type { EntityKind, GamePhase } from '../config/game.config';
import type { QualityLevel } from '../config/quality.config';
import { TypedEventBus } from './event-bus';

/**
 * Mapa canónico de eventos del juego. Para añadir un canal nuevo:
 * 1. Añade la entrada aquí (tipa el payload).
 * 2. Emite con `gameEvents.emit('canal', payload)` — el tipado es total.
 * 3. Suscríbete con `gameEvents.on('canal', handler)` desde cualquier capa.
 */
export interface GameEventMap {
  /** Fase de la app cambió (loading → playing, pausa, etc.). */
  'game:phase-changed': { previous: GamePhase; next: GamePhase };
  'settings:quality-changed': { previous: QualityLevel; next: QualityLevel };
  'camera:mode-changed': { previous: CameraModeId; next: CameraModeId };
  'entity:spawned': { id: string; kind: EntityKind };
  'entity:removed': { id: string };
  /** Nodos interactivos: hover y activación sin semántica de juego. */
  'interaction:hover-start': { nodeId: string };
  'interaction:hover-end': { nodeId: string };
  'interaction:activated': { nodeId: string };
  'asset:loaded': { assetId: string };
  /** Player entered a kill volume (fall to the void, RF-004): respawn, not damage. */
  'player:fell': { sourceId: string };
  /** FrequencyNode (SPEC 03): emitter toggled active/inactive. */
  'frequency:emitter-changed': { id: string; active: boolean };
  /** FrequencyNode (SPEC 03): receiver busy flag (inject animation) changed. */
  'frequency:receiver-busy-changed': { id: string; busy: boolean };
  /**
   * Diapasón capture committed into a slot (SPEC 03 §3.1, issue #4 part 7).
   * Payload is structural (config-level types only): `core/events` must not
   * import from `core/systems` per the dependency invariant.
   */
  'tool:capture-completed': {
    sample: {
      hz: number;
      phase: 1 | -1;
      band: 'baja' | 'media' | 'alta';
      sourceId: string;
    };
    slotIndex: number;
  };
  /**
   * Diapasón injection accepted by a receiver (SPEC 03 §3.2, issue #4 part
   * 6). Emitted AFTER `setReceiverCurrentEffect` applies the per-band
   * effect. Payload is structural (config-level types only): `core/events`
   * must not import from `core/systems` per the dependency invariant (the
   * effect mirrors `ReceptorEffect`).
   */
  'tool:inject-success': {
    receiverId: string;
    band: 'baja' | 'media' | 'alta';
    effect: {
      speedScale?: number;
      direction?: 1 | -1;
      targetState?: string;
      onInjected?: string;
    };
  };
  /**
   * Diapasón injection rejected (SPEC 03 §3.2 / §5 "Rechazo"). `reason`
   * mirrors the pure system's `RejectionReason` union (kept as a string so
   * `core/events` stays structural); the reticle shows the same reason.
   */
  'tool:inject-rejected': { receiverId: string | null; reason: string };
  'debug:panel-toggled': { enabled: boolean };
}

/** Bus singleton compartido por todos los sistemas (dentro y fuera de React). */
export const gameEvents = new TypedEventBus<GameEventMap>();
