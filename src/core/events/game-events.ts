import type { Band } from '../config';
import type { CameraModeId } from '../config/camera.config';
import type { EntityKind, GamePhase } from '../config/game.config';
import type { AudioBusId } from '../config/audio.config';
import type { QualityLevel } from '../config/quality.config';
import type { BossPhaseId } from '../config/boss.config';
import type { EndingSceneId } from '../config/balance.config';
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
  /** Bus volume changed (SPEC 12 §1 / RF-113). `bus` excludes the master. */
  'settings:volume-changed': { bus: AudioBusId; previous: number; next: number };
  /** Colorblind mode toggled (SPEC 04 §6 patterns). Emitted by `settingsStore`. */
  'settings:colorblind-changed': { previous: boolean; next: boolean };
  /**
   * Accessibility "reduce aberration" toggled (SPEC 05 §1.2). Emitted by
   * `settingsStore`; the PostFX harmony driver scales the aberration ×0.5.
   */
  'settings:reduce-aberration-changed': { previous: boolean; next: boolean };
  /** Accessibility subtitles toggled (SPEC 02 §4 `settings.subs`). */
  'settings:subtitles-changed': { previous: boolean; next: boolean };
  /**
   * A per-reveal-layer toggle flipped (SPEC 04 §4 — RF-022, issue #124).
   * Emitted by `settingsStore`; `layer` mirrors `RevealLayerSettingId` (kept
   * as a plain string so `core/events` stays structural).
   */
  'settings:reveal-layer-changed': { layer: string; previous: boolean; next: boolean };
  /**
   * Accessibility "reduce flicker" toggled (SPEC 04 §4 — RF-106, issue #124).
   * Emitted by `settingsStore`; the reflector spotlight scales ×0.5.
   */
  'settings:reduce-flicker-changed': { previous: boolean; next: boolean };
  /**
   * Absorb channel loop tick (SPEC 03 §3.1, issue #4 part 8 audio hook).
   * Emitted by `AbsorbSystem` at most every `AUDIO_CONFIG.channelTick.intervalS`
   * while channeling; `core/audio` pitches a blip by `progress`.
   */
  /**
   * `band` mirrors the sample's band classification (`null` = SPECIAL sample,
   * SPEC 03 §1.2 — 0 Hz / out-of-band) so `core/events` stays structural.
   */
  'tool:absorb-tick': { hz: number; band: Band | null; progress: number };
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
  /**
   * Player's capsule center entered a generic `TriggerVolume` region (E07c,
   * RF-132 edge-trigger: once per entry, re-armed on exit). Payload is
   * structural (volume id only) — consumers give the zone its semantics.
   */
  'trigger:entered': { id: string };
  /** Player's capsule center exited a `TriggerVolume` region (E07c). */
  'trigger:exited': { id: string };
  /** FrequencyNode (SPEC 03): emitter toggled active/inactive. */
  'frequency:emitter-changed': { id: string; active: boolean };
  /** FrequencyNode (SPEC 03): receiver busy flag (inject animation) changed. */
  'frequency:receiver-busy-changed': { id: string; busy: boolean };
  /**
   * Absorb channel STARTED (SPEC 02 §2.3 `frequency:absorb-start` / SPEC 03
   * §3.1). Emitted once per channel start by `AbsorbSystem`. Payload is
   * structural (config-level types only): `core/events` must not import from
   * `core/systems` per the dependency invariant.
   */
  'frequency:absorb-start': { nodeId: string; hz: number; band: Band | null };
  /**
   * Inject cast STARTED (SPEC 03 §3.2, issue #182). Emitted once per cast
   * start by `InjectSystem` so the reticle, HUD progress and Juan's `inject`
   * animation clip respond immediately on press — the cast commits on
   * click, so waiting for `frequency:injected` is too late for feedback.
   * Payload is structural (config-level types only) per the dependency
   * invariant.
   */
  'frequency:inject-start': { nodeId: string };
  /**
   * Diapasón capture committed into a slot (SPEC 02 §2.3 `frequency:absorbed`
   * / SPEC 03 §3.1, issue #4 part 7). Emitted by `AbsorbSystem` at commit
   * time only. `sourceId` is an extra field beyond the spec payload (kept
   * for special emitter rules); payloads are structural (config-level types
   * only) so `core/events` never imports from `core/systems`.
   */
  'frequency:absorbed': {
    slot: number;
    hz: number;
    phase: 1 | -1;
    band: Band | null;
    sourceId: string;
  };
  /**
   * Diapasón injection accepted by a receiver (SPEC 02 §2.3
   * `frequency:injected { accepted }` / SPEC 03 §3.2, issue #4 part 6).
   * Emitted AFTER `setReceiverCurrentEffect` applies the per-band effect.
   * Payload is structural (config-level types only): `core/events` must not
   * import from `core/systems` per the dependency invariant (the effect
   * mirrors `ReceptorEffect`).
   */
  'frequency:injected': {
    nodeId: string;
    hz: number;
    phase: 1 | -1;
    band: Band | null;
    accepted: true;
    effect: {
      speedScale?: number;
      direction?: 1 | -1;
      targetState?: string;
      onInjected?: string;
    };
  };
  /**
   * Diapasón injection rejected (SPEC 02 §2.3 `frequency:rejected` / SPEC 03
   * §3.2 / §5 "Rechazo"). `reason` mirrors the pure system's
   * `RejectionReason` union (kept as a string so `core/events` stays
   * structural); the reticle shows the same reason. `nodeId` is the target
   * receiver when one was aimed at, `null` otherwise (out of range).
   */
  'frequency:rejected': { nodeId: string | null; reason: string };
  /**
   * Tool mode switched (SPEC 03 §3, issue #4 part 7). Emitted by
   * `toolStore.setMode` only when the mode actually changes.
   */
  'tool:mode-changed': { mode: 'absorb' | 'inject' | 'invert' | 'pulse' };
  /** Active slot changed via keys 1/2/3 or wheel (SPEC 03 §2). */
  'tool:slot-changed': { slot: number };
  /**
   * Vigía screech locked the Diapasón (SPEC 03 §3.2 `locked-diapason` / §5
   * "Bloqueo"). Emitted by `toolStore.lockTool`; expiry emits `tool:unlocked`.
   */
  'tool:locked': { durationMs: number; reason: string };
  /** Lock expired (checked per frame with injected time in `tickLock`). */
  'tool:unlocked': Record<string, never>;
  /**
   * Active slot's sample phase toggled (SPEC 03 §3.3 / RF-017…RF-018). The
   * HUD slot icon mirrors `phase` from the store; this event feeds audio/hooks.
   */
  'tool:invert-toggled': { slotIndex: number; phase: 1 | -1 };
  /**
   * Debug mirror (RNF-012, issue #20 part 6): an enemy FSM entered a NEW
   * state. Edges only — one emit per transition, never per frame. Emitted
   * by the enemy entities (Watcher, RailHound, Turret, SparkSwarm); the
   * debug store mirrors the latest state per entity id so the extended
   * DebugPanel shows live FSM phases without importing from `entities/`
   * (dependency invariant: ui/ reads the store read-only).
   * `state` is a plain string so `core/events` stays structural.
   */
  'enemy:fsm-changed': { id: string; kind: string; state: string };
  /**
   * Active slot's sample DISCARDED (SPEC 03 §2.1 / RF-058). Emitted by
   * `toolStore.discardActiveSlot` only when a filled slot actually emptied.
   * The HUD slot flashes and shows empty; the reticle blinks as in inversion.
   */
  'tool:sample-discarded': { slotIndex: number };
  /**
   * Resonator (E14 / issue #15 part 1, SPEC 09 §N6) echo STARTED: the node
   * accepted an injection and now echoes for `durationS` (20 s base,
   * RESONATOR_CONFIG). Part 2's pure chain controller subscribes to the
   * echo lifecycle events instead of polling. Payload is structural
   * (config-level types only).
   */
  'resonator:echo-started': { id: string; band: Band; durationS: number };
  /** Resonator echo expired naturally after `durationS`. */
  'resonator:echo-expired': { id: string };
  /**
   * Resonator echo CANCELLED before expiry (Part 2's wrong-order reset —
   * the chain controller calls `cancelResonatorEcho`).
   */
  'resonator:echo-cancelled': { id: string };
  /**
   * Resonance chain (E14 / issue #15 part 2, SPEC 09 §N6): a correct-order
   * echo was credited — `orderIndex` is its 0-based position in the required
   * sequence, `total` the chain length. Drives the "chord grows with each
   * correct resonator" feedback; diegetic only (no HUD copy).
   */
  'chain:progress': { chainId: string; resonatorId: string; orderIndex: number; total: number };
  /**
   * Resonance chain SOLVED: every resonator echoed in order (all alive
   * simultaneously) → the acoustic door opens. Emitted ONCE — the door
   * latches (RF-087) via `saveStore.markPuzzleSolved(chainId)`, so a solved
   * chain never re-emits after death/respawn or reload.
   */
  'chain:success': { chainId: string };
  /**
   * Resonance chain SOFT RESET (non-punitive — no damage, no checkpoint
   * loss): `reason` is 'wrong-order' (an echo started out of sequence) or
   * 'timeout' (an echo expired before the order completed). The conductor
   * cancels all chain echoes on this event; the dissonant sting + the
   * visually cancelled echoes ARE the feedback (diegetic).
   */
  'chain:failed': { chainId: string; reason: 'wrong-order' | 'timeout' };
  /**
   * Dual-window gate (E14 / issue #15 part 4, SPEC 09 §N6 `PUZ-06-C`): the
   * FIRST of the two required injections (media + alta into their shared
   * acceptance window) landed — `credited`/`total` mirror the chain's
   * progress shape. Diegetic only (no HUD copy).
   */
  'gate:dual-progress': { gateId: string; band: Band; credited: number; total: number };
  /**
   * Dual-window gate SOLVED: both bands injected within the shared window
   * (Δt ≤ window). Emitted ONCE — the gate latches (RF-087) via
   * `saveStore.markPuzzleSolved(gateId)`, so it never re-emits after
   * death/respawn or reload.
   */
  'gate:dual-success': { gateId: string };
  /**
   * Dual-window gate MISS (non-punitive — no damage, no checkpoint loss):
   * near-miss feedback naming WHICH slot went wrong — `lateBand` when the
   * second injection landed after its partner's window closed, or
   * `missingBand` when the window ran out with only one injection in. The
   * dissonant sting + the door flash ARE the feedback (diegetic).
   */
  'gate:dual-failed': { gateId: string; lateBand?: Band; missingBand?: Band };
  /**
   * Resonance Pulse released (SPEC 03 §3.4 / RF-019, issue #4 part 7).
   * Generic area event: concrete effects (watcher stun E09, desync zones E05)
   * subscribe to this later. `origin` is structural xyz — `core/events`
   * must not import three.js or entities.
   */
  'pulse:released': { origin: { x: number; y: number; z: number }; radius: number };
  /** Pulse rejected: Stability below the cost (SPEC 03 §3.4). */
  'pulse:rejected': { reason: string };
  /**
   * A Watcher shrieked (SPEC 07 §1, E09 part 4): emitted by
   * `WatcherAutomaton` on its OWN confirmed detection (`patrol → alert` with
   * `shrieked`) right after locking the Diapasón via `toolStore.lockTool`.
   * Receivers: audio (the shriek sting), other Watchers (chain alert —
   * `patrol → alert` without a shriek of their own while within
   * `WATCHER_FSM_CONFIG.chainAlertRadiusM`). `origin` is structural xyz —
   * `core/events` must not import three.js or entities.
   */
  'watcher:shrieked': { origin: { x: number; y: number; z: number } };
  /**
   * A Watcher's STUN state flipped (E16 #17, SPEC 08 §3): emitted by
   * `WatcherAutomaton` on each edge into/out of the `stunned` FSM state.
   * The boss F2 conductor consumes it to hold the "3 Vigías neutralizados
   * ≥ 10 s" opening co-condition; every other emitter instance is ignored
   * by id prefix. `watcherId` is the emitting automaton's id.
   */
  'watcher:stun-changed': { watcherId: string; stunned: boolean };
  /**
   * A Searchlight Turret was frozen forever (RF-063, E18 task 3 / issue #19):
   * emitted by `SearchlightTurret` on the ABSORB EDGE that flips its FSM to
   * `frozen` (motor absorbed at ~48 Hz) — strictly once per turret, then
   * latched by the save flag. Receivers: audio (the "detención de torreta"
   * motor-decay sting, SPEC 12 §5). `turretId` is the emitting turret's id.
   */
  'turret:frozen': { turretId: string };
  /**
   * Stability changed (SPEC 02 §2.3 `harmony:changed`). Emitted by the
   * minimal `harmonyStore` slice; `source` is a free-form origin tag.
   */
  'harmony:changed': { value: number; delta: number; source: string };
  /**
   * Stability damage applied by a hazard source (SPEC 05 §1.1). Emitted by
   * `harmonyStore.tickHarmony` per applied source; `source` mirrors the
   * `HarmonyDamageSourceId` union (kept as a string so `core/events` stays
   * structural). Not emitted for the Resonance Pulse cost (that goes
   * through `harmony:changed` with source `'pulse'`).
   */
  'harmony:damaged': { source: string; amount: number; value: number };
  /**
   * Stability reached 0 → Desynchronization (SPEC 05 §1.3). Emitted ONCE
   * by `harmonyStore` when the value crosses to 0 (not re-emitted while
   * the player stays at 0); the death flow (E01) consumes this signal.
   */
  'harmony:desynced': { value: 0 };
  /**
   * Schematic vision toggled (SPEC 04 / issue #5). Emitted by
   * `visionStore.setVisionActive`; the scene's vision system applies or
   * restores materials from this signal (store remains the source of truth).
   */
  'vision:toggled': { previous: boolean; next: boolean };
  /**
   * Calibration Station channel STARTED (SPEC 05 §2, issue #6 part 4).
   * Emitted once per channel start by `CalibrationStation`; the player
   * movement is already locked at this point (controller pin `interacting`).
   */
  'calibration:started': { stationId: string };
  /**
   * Calibration Station channel COMPLETED (SPEC 05 §2). Emitted AFTER
   * `harmonyStore.restore()` applied — `restored` reports whether the
   * Stability value actually changed (a re-calibration at full Stability
   * still re-requests the checkpoint but reports `restored: false`).
   */
  'calibration:completed': { stationId: string; restored: boolean };
  /**
   * Checkpoint save requested (SPEC 05 §3 / SPEC 02 §4 `furiapolis.save.v1`).
   * Part 5 (save system) consumes this; until then it is observable on the
   * bus only. Emitted at calibration completion AND at balance confirmation
   * (SPEC 05 §4.1: the valve checkpoint points at the NEXT level's entry
   * station). Payload identifies the level and the station that produced it
   * (`stationId` may be `null` only for spawn baselines — never for balance
   * confirmations). `origin` is the station/spawn position the in-memory
   * respawn checkpoint (part 7) stores as the respawn transform; when absent
   * the capture resolves the level config's spawn baseline — the persistent
   * save never carries free position (SPEC 05 §3), this field is session-only.
   */
  'checkpoint:requested': {
    stationId: string | null;
    levelId: string;
    origin?: { x: number; y: number; z: number } | null;
  };
  /**
   * Player death routed to the respawn flow (issue #6 part 7): desynchronization
   * (harmony 0) uses the SAME respawn pipeline as falling (RF-004) — the
   * `Player` respawn state machine pins `dead` and teleports to the last
   * checkpoint. Not emitted by kill volumes (they keep `player:fell`).
   */
  'player:died': { sourceId: string };
  /**
   * One footfall (issue #188): emitted per stride-distance step while the
   * player moves on the ground. `running` mirrors the resolved gait
   * (walk-to-run threshold with hysteresis); `wading` is true while the
   * feet are submerged in a registered water sheet (SPEC 09 §N4), so the
   * audio layer plays a splash instead of a dry step. Payload is structural
   * (booleans only) — `core/events` must not import from `core/systems`.
   */
  'player:footstep': { running: boolean; wading: boolean };
  /** Player jump takeoff (issue #188): grounded → airborne while rising. Deliberate jumps only — walking off a ledge does NOT emit. */
  'player:jumped': Record<string, never>;
  /**
   * Player landed (issue #188): airborne → grounded while descending.
   * `impact01` normalizes the landing's vertical speed against the
   * controller's terminal fall speed, clamped 0..1, so the audio scales the
   * thump with how hard the ground was hit.
   */
  'player:landed': { impact01: number };
  /**
   * A loaded save was discarded (corrupt payload or `schemaVersion`
   * mismatch, SPEC 02 §4). The game starts clean; the on-screen notice is
   * E19 — consumers react to the state flag + this event for now.
   */
  'save:discarded': { reason: string };
  /**
   * Balanza decision confirmed at the level-end valve (SPEC 05 §4.1 /
   * RF-044 irreversible). Emitted by `balanceStore.confirmDecision` after
   * the registry updated. `index` is the 1-based decision n; `cristal` /
   * `hierro` are the running totals for the decision screen (SPEC 05 §5).
   */
  'balance:decision-confirmed': {
    index: number;
    side: 'cristal' | 'hierro';
    cristal: number;
    hierro: number;
  };
  /**
   * Balanza effect matrix resolved for the NEXT level's parameters (SPEC 05
   * §4.2). Emitted by `balanceStore.confirmDecision` right after the
   * decision event. `effects` mirrors the config matrix values (multipliers
   * or additive deltas keyed by param id, kept structural so `core/events`
   * never imports from `core/systems`).
   */
  'balance:effects-applied': {
    levelIndex: number;
    levelId: string;
    effects: Record<string, number>;
  };
  /**
   * Level completed (SPEC 09: level-end valve / Válvula de Balanza). Emitted
   * by the level progression system (E07 part 6); until then it is only
   * observable on the bus. Payload is structural (ids only).
   */
  'level:completed': { levelId: string; nextLevelId: string | null };
  /**
   * A puzzle latch was registered (RF-087 family, E09b part 6). Emitted by
   * `saveStore.markPuzzleSolved` ONCE per puzzle (the latch is idempotent, so
   * re-solving never re-emits). Consumers map it to the story engine's
   * gameplay id `puzzle:<puzzleId>` (SPEC 10 §6 trigger convention) — e.g.
   * `puzzle:PUZ-01-C` fires Vance's substation beat. Payload is structural
   * (ids only).
   */
  'puzzle:solved': { puzzleId: string };
  /**
   * Story beat STARTED (SPEC 10 §6 / RF-094, issue #41). Emitted by the
   * narrative runtime when the pure story engine starts a beat; the
   * subtitle layer listens to the bus ONLY (ui/ ↔ scene/ never import
   * each other). `channel` mirrors `StoryChannel` (kept as a plain union
   * so `core/events` stays structural).
   */
  'story:beat-started': {
    beatId: string;
    channel: 'clara-tube' | 'vance-screen' | 'varga-speaker';
    /**
     * The beat's line keys, in order — the subtitle layer (ui/) resolves
     * them via `t()` at display time so it never reads the story engine
     * directly (RF-093: subtitles listen to the bus ONLY).
     */
    lines: string[];
  };
  /** Story beat finished (completed or skipped — SPEC 10 §1.1). */
  'story:beat-completed': { beatId: string };
  /**
   * One subtitle line became visible (SPEC 10 §1.1, issue #41 part 4).
   * Emitted by the subtitle layer when a line is displayed (the first line
   * on `story:beat-started`, later lines on auto-advance OR skip) so the
   * voice murmur runs under EACH line and follows skips. `line` is the
   * RESOLVED text — the murmur meters its prosody off it without importing
   * the i18n layer.
   */
  'story:line-started': {
    beatId: string;
    channel: 'clara-tube' | 'vance-screen' | 'varga-speaker';
    line: string;
  };
  /**
   * Slot-upgrade interlude (RF-088, issue #41 part 5) STARTED: emitted by
   * `interludeStore` right after the Confitería beat begins (scripted
   * camera + card overlay on). Payload is structural ids/counts only.
   */
  'interlude:started': { beatId: string; unlockedSlots: number };
  /** Interlude finished (beat completed OR skipped — same release). */
  'interlude:finished': { beatId: string };
  /**
   * Internal trigger for the interlude's story beat (SPEC 10 §3): the
   * interlude conductor emits it after registering the beat; `storyStore`
   * maps it to the engine's gameplay event
   * `interlude:slot-upgrade` (event-trigger convention, SPEC 10 §6).
   */
  'interlude:beat-trigger': { beatId: string };
  'debug:panel-toggled': { enabled: boolean };
  /**
   * Boss MOLOCH phase advanced (E16 / SPEC 08 §2–§4). Emitted by
   * `bossStore` on phase entry (including a retry re-entry). Payload is
   * structural (config-level ids only).
   */
  'boss:phase-changed': { previous: BossPhaseId | null; next: BossPhaseId };
  /** A phase attack timer fired (behaviors subscribe in E16 parts 3–5). */
  'boss:attack-fired': { timerId: string; phase: BossPhaseId };
  /** A boss regulator was neutralized (SPEC 08 §2–§3 apertura counters). */
  'boss:regulator-destroyed': { phase: BossPhaseId; total: number; required: number };
  /**
   * Armonía Cero (RF-072, SPEC 08 §4): the phase-3 victory sequence
   * completed — the Heart's desfase reached 0 Hz and the boss is defeated
   * (`bossStore.defeated` latched). The finale/cinematic (E17, SPEC 10)
   * consumes this; arena visuals (rings parking, post-F3 override) react.
   */
  'boss:defeated': { phase: BossPhaseId };
  /**
   * A dome reflector accepted an ALTA injection (issue #129, SPEC 08 §3):
   * its flare re-armed. Emitted by `bossStore.noteReflectorInjected`;
   * scene FX (the reflector's own glow/cone) subscribe.
   */
  'boss:reflector-lit': { reflectorId: string };
  /**
   * The dome-reflector blind flipped (issue #129): `active` true means ALL
   * THREE phase-2 watchers are blinded (enough reflectors flaring).
   * EDGE event only — the blind conductor mirrors it into the generic
   * detection suppression runtime for the entities.
   */
  'boss:watchers-blinded': { active: boolean };
  /**
   * The ending scene was selected (RF-043, E17 part 3 / issue #18): the
   * EndingDirector resolved the decision sequence at Armonía Cero and the
   * 1-based mapping picked one of the 3 scenes (SPEC 10 §4). The ending
   * scene renderer (E17 part 4) subscribes to hand off playback; payload
   * is structural (config-level scene id only).
   */
  'ending:started': { sceneId: EndingSceneId };
  //
  // E17 part 4 seam (issue #18): the playing ending scene finished its
  // cinematic — fired ONCE by `endingStore.markSceneFinished` after the
  // scripted camera + composition + title-card sequence. Part 5 (rótulo +
  // Balanza summary + credits, SPEC 10 §4) consumes this event.
  'ending:scene-finished': { sceneId: EndingSceneId };
}

/** Bus singleton compartido por todos los sistemas (dentro y fuera de React). */
export const gameEvents = new TypedEventBus<GameEventMap>();
