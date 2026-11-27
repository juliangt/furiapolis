/**
 * core/audio lifecycle + game-event hooks (issue #4 part 8).
 *
 * `attachAudio(target)` mirrors `attachInput`'s lifecycle convention:
 * - Registers the engine's gesture listeners (autoplay policy, SPEC 12 §1).
 * - Applies current settings volumes and keeps them live via the store.
 * - Subscribes the tool hooks on the event bus (no polling):
 *   - `frequency:absorbed`   → brief band chord (SPEC 12 §5 "Absorción").
 *   - `tool:absorb-tick`     → progress-pitched channel tick.
 *   - `frequency:injected`   → rising resolve at the band's tone.
 *   - `frequency:rejected`   → dissonant blip (SPEC 12 §5 "Rechazo").
 *   - `tool:invert-toggled`  → phase-flip blip at the slot's tone.
 *   - `pulse:released`       → low boom (pitch drop 120→40 Hz); the ambience
 *     is ducked to silence for the 0.5 s before the hit (SPEC 12 §3,
 *     RF-114) via the pulse-charge store edges.
 * - Harmony feedback (SPEC 05 §1.2, E05 part 3): a synthesized heartbeat on
 *   the ambient bus follows `harmonyStore`'s feedback snapshot (BPM from the
 *   curve, irregular in the last tier, loudness from the vignette curve);
 *   `harmony:desynced` stops it cleanly and plays the "desarme armónico"
 *   placeholder sting.
 * - Voice murmur (SPEC 10 §1.1 rule D-12, issue #41 part 4): a synthetic
 *   per-channel signature speaks under each displayed dialogue line —
 *   subscribed to `story:line-started` (resolved text) and cut by
 *   `story:beat-completed`.
 *
 * Returns `detachAudio()`; safe to call twice.
 */

import {
  AUDIO_BUS_IDS,
  FREQUENCY_BANDS,
  LEVELS,
  subtitleLineDurationMs,
  type AudioBusId,
  type Band,
  type MusicPresetId,
} from '../config';
import { gameEvents } from '../events';
import { useCampaignStore, useGameStore, useHarmonyStore, useSettingsStore, useToolStore } from '../store';
import { AmbienceScheduler } from './ambience';
import { audioEngine, type AudioEventTarget } from './engine';
import { HeartbeatScheduler, heartbeatIntensity } from './heartbeat';
import { MurmurScheduler } from './murmur';
import { MusicScheduler } from './music';
import {
  balanceConfirmedSpec,
  calibrationBellSpec,
  diapasonLockSpec,
  diapasonUnlockSpec,
  dualGateOpenSpec,
  dualGateProgressSpec,
  dualGateResetStingSpec,
  captureCompletedSpec,
  chainOpenChordSpec,
  chainProgressSpec,
  chainResetStingSpec,
  channelTickSpec,
  harmonicDisarmStingSpec,
  harmonyZeroSpec,
  injectRejectedSpec,
  injectSuccessSpec,
  invertBlipSpec,
  footstepSpec,
  jumpTakeoffSpec,
  landingSpec,
  pulseBoomSpec,
  sustainedBandVoiceSpec,
  turretStopSpec,
  watcherShriekSpec,
} from './tones';

/** Wiring options (tests inject a fake engine / bare event target). */
export interface AudioHooksOptions {
  engine?: typeof audioEngine;
}

/**
 * Representative base Hz per band (mid-point of the SPEC 03 §1.1 ranges).
 * Used only when an event payload carries the band but not the exact Hz.
 */
function bandBaseHz(band: Band): number {
  const def = FREQUENCY_BANDS.find((entry) => entry.id === band);
  return def ? (def.minHz + def.maxHz) / 2 : 45;
}

/**
 * Audio fallback for special samples (SPEC 03 §1.2): the 0 Hz brake and
 * out-of-band values have no band tone — the exact `hz` (0 for the brake)
 * pitches the spec, so only the band choice falls back to `media`.
 */
function audioBand(band: Band | null): Band {
  return band ?? 'media';
}

/** `attachAudio(target, options?)` — mirrors `attachInput(target)`'s shape. */
export function attachAudio(
  target?: AudioEventTarget,
  options: AudioHooksOptions = {},
): () => void {
  const engine = options.engine ?? audioEngine;

  // Volumes: seed from settings, then follow store changes (master included;
  // per-bus changes additionally emit `settings:volume-changed` for others).
  const settings = useSettingsStore;
  for (const bus of [...AUDIO_BUS_IDS, 'master'] as const) {
    engine.setVolume(bus, settings.getState().audioVolumes[bus]);
  }
  const unsubscribeStore = settings.subscribe((state, previous) => {
    for (const bus of [...AUDIO_BUS_IDS, 'master'] as const) {
      if (state.audioVolumes[bus] !== previous.audioVolumes[bus]) {
        engine.setVolume(bus, state.audioVolumes[bus]);
      }
    }
  });

  // Gesture bootstrap (autoplay policy; per SPEC 12 §1).
  if (target) engine.attach(target);

  // --- Voice murmur (SPEC 10 §1.1, issue #41 part 4) -----------------------
  // Cancellable speaker: one murmur in flight at a time; started per line
  // by the story hooks below, stopped when the beat finishes.
  const murmur = new MurmurScheduler(engine);

  // --- Harmony heartbeat (SPEC 05 §1.2, E05 part 3) -----------------------
  // playTone no-ops pre-gesture / without Web Audio, so the scheduler can
  // follow the store unconditionally; volumes and gating stay in the engine.
  // RF-137: the beat follows GAME time — pausing stops the scheduler (the
  // wall-clock interval would otherwise keep beating through the pause
  // screen); resuming re-arms it from the current feedback snapshot.
  const heartbeat = new HeartbeatScheduler(engine);
  // Game-clock gate (E18 task 5 audit): while the game is paused nothing may
  // (re)arm audio timers — store subscriptions keep firing during a pause,
  // so each push checks the phase first. Cleared/set by `game:phase-changed`
  // below (which also stops the schedulers outright).
  let paused = false;
  const pushHeartbeat = () => {
    if (paused) {
      heartbeat.stop();
      return;
    }
    const feedback = useHarmonyStore.getState().feedback;
    heartbeat.update({
      bpm: feedback.heartbeatBpm,
      irregular: feedback.heartbeatIrregular,
      intensity: heartbeatIntensity(feedback),
    });
  };
  pushHeartbeat();
  const unsubscribeHarmony = useHarmonyStore.subscribe(pushHeartbeat);

  // --- Stratum ambience (SPEC 12 §3, D-16 — E18 task 2, issue #19) --------
  // The level manifest declares one stratum per level (`levels.config.ts`);
  // entering a level crossfades the ambience preset over 3 s (same-stratum
  // level changes are engine-side no-ops). Like the heartbeat it follows
  // GAME time: pausing releases every ambience voice and stops the event
  // scheduler; resuming re-fades the current stratum in.
  const ambience = new AmbienceScheduler(engine);
  // Tango porteño music layer (issue #172, SPEC 12 §7): per-level presets
  // from the manifest (`LevelDefinition.music`) crossfade ON TOP of the
  // stratum ambience — same store subscription, same game-clock contract.
  // Overlay scenes (main menu, Confitería interludes, endings) override the
  // level preset while active, in that precedence; the menu theme and the
  // ending ids come over the event bus / phase changes, never via ui/ →
  // scene/ imports. `applyMusic()` re-resolves the effective preset after
  // ANY of the three sources moves.
  const music = new MusicScheduler(engine);
  // Music volume (issue #181): the layer defaults to OFF (volume 0); the
  // scheduler follows the settings store here so the slider applies live
  // (0 stops the layer, >0 re-anchors it on the current preset).
  music.setVolume(settings.getState().musicVolume);
  const unsubscribeMusicVolume = settings.subscribe((state, previous) => {
    if (state.musicVolume !== previous.musicVolume) {
      music.setVolume(state.musicVolume);
    }
  });
  // Seed the overlay from the CURRENT phase: on a fresh boot the game is
  // already in 'menu' with no `game:phase-changed` edge (the store's initial
  // state), so the menu theme must be resolved here, not only on the event.
  let overlayMusic: MusicPresetId | null =
    useGameStore.getState().phase === 'menu' ? 'menu' : null;
  const pushAmbience = () => {
    const level = LEVELS.find((entry) => entry.id === useCampaignStore.getState().levelId);
    ambience.setStratum(level?.stratum ?? null);
    music.setPreset(overlayMusic ?? level?.music ?? null);
  };
  pushAmbience();
  const unsubscribeCampaign = useCampaignStore.subscribe(pushAmbience);
  // Pulse duck (SPEC 12 §3, RF-114, E18 task 4, issue #19): the Resonance
  // Pulse silences the ambience 0.5 s (suction) before its low hit. Driven
  // from the pulse-charge store edges (data-only, no new game events): charge
  // start begins the duck (ramp-in 0.1 s + silence 0.5 s = `PULSE_CONFIG
  // .holdTime`, so the silence ends exactly on the boom) and the charge
  // ending — hit (`cancelPulseCharge` before `pulse:released`) or early
  // release — restores the ambience at `pulseDuck.rampOutS` speed. The music
  // layer ducks WITH the ambience (issue #172) — same edges, same timings.
  // Pause drops the duck with the rest of the ambience voices (`ambience.stop`).
  const unsubscribePulseCharge = useToolStore.subscribe((state, previous) => {
    if (state.pulseCharge.active === previous.pulseCharge.active) return;
    if (state.pulseCharge.active) {
      ambience.duck();
      music.duck();
    } else {
      ambience.cancelDuck();
      music.cancelDuck();
    }
  });
  // Dev-only audio probe (RenderPerfProbe precedent): lets browser smoke
  // checks and ear tests read the ambience state / drive a preset change
  // without touching game state. `stress(n)` / `releaseStress()` drive the
  // 24-voice stress test (E18 task 6): spawn sustained probe voices at the
  // lowest priority and read the budget + context. Stripped from prod builds.
  if (import.meta.env.DEV) {
    const stressIds: string[] = [];
    (globalThis as {
      __audioProbe?: {
        info(): {
          stratum: string | null;
          ambienceVoices: number;
          contextState: string;
          music: string | null;
          musicPhase: string;
        };
        setStratum(stratum: Parameters<typeof ambience.setStratum>[0]): void;
        budget(): { used: number; capacity: number; spatialVoices: number; contextState: string };
        /** Spawn `n` sustained probe voices (spatial priority, 1 voice each). */
        stress(n: number): { requested: number; spawned: number; used: number; capacity: number };
        releaseStress(): void;
        /** Fire one test one-shot (default priority `spatial`). */
        shot(priority?: 'heartbeat' | 'sting' | 'murmur' | 'ambience' | 'spatial'): void;
      };
    }).__audioProbe = {
      info: () => ({
        stratum: ambience.stratum,
        ambienceVoices: engine.spatialVoiceCount,
        contextState: engine.contextState,
        music: music.preset,
        musicPhase: music.phase,
      }),
      setStratum: (stratum) => ambience.setStratum(stratum),
      budget: () => ({
        ...engine.voiceBudgetUsage,
        spatialVoices: engine.spatialVoiceCount,
        contextState: engine.contextState,
      }),
      stress: (n) => {
        let spawned = 0;
        for (let i = stressIds.length; i < n; i++) {
          const id = `probe.stress.${i}`;
          const before = engine.voiceBudgetUsage.used;
          // Audible but quiet sustained tone, lowest priority tier.
          engine.updateSpatialEmitter(id, sustainedBandVoiceSpec('media', 110), 0.1, 0);
          if (engine.voiceBudgetUsage.used > before) {
            stressIds.push(id);
            spawned++;
          } else {
            break; // budget full: the engine refused, stop asking
          }
        }
        return { requested: n, spawned, ...engine.voiceBudgetUsage };
      },
      releaseStress: () => {
        for (const id of stressIds) engine.releaseSpatialEmitter(id);
        stressIds.length = 0;
      },
      shot: (priority = 'spatial') => {
        engine.playTone(channelTickSpec('media', 45, 0.5), 'ui', priority);
      },
    };
  }
  const offPhaseChanged = gameEvents.on('game:phase-changed', ({ next }) => {
    if (next === 'paused') {
      paused = true;
      heartbeat.stop();
      ambience.stop();
      music.stop(); // the music layer follows the same game-clock gate
      murmur.stop(); // pending syllable timers must not speak through pause
    } else if (next === 'playing') {
      paused = false;
      overlayMusic = null; // leaving the menu: back to the level preset
      pushHeartbeat();
      ambience.resume();
      music.resume();
      pushAmbience();
    } else if (next === 'menu') {
      // Main-menu bandoneón theme (issue #172): overrides the level preset
      // while the menu is on screen; playing clears the overlay.
      overlayMusic = 'menu';
      pushAmbience();
    }
  });
  // Ending music (issue #172): each ending scene has its own preset whose id
  // mirrors `EndingSceneId` — the mediador resolves INTO `harmonyZero`'s
  // pure major chord. `ending:scene-finished` clears the overlay.
  const offEndingStarted = gameEvents.on('ending:started', ({ sceneId }) => {
    overlayMusic = sceneId;
    pushAmbience();
  });
  const offEndingFinished = gameEvents.on('ending:scene-finished', () => {
    overlayMusic = null;
    pushAmbience();
  });

  const offDesync = gameEvents.on('harmony:desynced', () => {
    heartbeat.stop();
    engine.playTone(harmonicDisarmStingSpec(), 'ui');
  });

  // --- Tool hooks (event bus, no polling) ---------------------------------
  const offs = [
    gameEvents.on('frequency:absorbed', ({ band, hz }) => {
      engine.playTone(captureCompletedSpec(audioBand(band), hz), 'mechanics');
    }),
    gameEvents.on('tool:absorb-tick', ({ hz, band, progress }) => {
      engine.playTone(channelTickSpec(audioBand(band), hz, progress), 'mechanics');
    }),
    // RF-110 (E18 task 6): the resolve is pitched at the injected sample's
    // EXACT Hz (payload), not the band midpoint — two samples of the same
    // band sound as different notes, so the puzzle resolves by ear alone.
    // The 0 Hz brake sample (band null, hz 0) has no pitch: band midpoint.
    gameEvents.on('frequency:injected', ({ band, hz }) => {
      const resolved = audioBand(band);
      engine.playTone(injectSuccessSpec(resolved, hz > 0 ? hz : bandBaseHz(resolved)), 'mechanics');
    }),
    // RF-110: the dissonance is pitched at the ATTEMPTED sample's carrier
    // (read from the still-filled slot), so a wrong pick is audibly distinct
    // from the emitter's sustained reference tone. Empty-slot rejections
    // keep the config base pitch.
    gameEvents.on('frequency:rejected', () => {
      const slot = useToolStore.getState().slots[useToolStore.getState().activeSlotIndex];
      const sample = slot && slot.kind === 'filled' ? slot.sample : null;
      engine.playTone(
        injectRejectedSpec(sample ? sample.hz : 0, sample ? audioBand(sample.band) : 'media'),
        'ui',
      );
    }),
    gameEvents.on('tool:invert-toggled', ({ slotIndex }) => {
      // Pitch the blip at the toggled slot's sample when it exists.
      const slot = useToolStore.getState().slots[slotIndex];
      const sample = slot && slot.kind === 'filled' ? slot.sample : null;
      const hz = sample ? sample.hz : bandBaseHz('media');
      const band: Band = sample ? audioBand(sample.band) : 'media';
      engine.playTone(invertBlipSpec(band, hz), 'ui');
    }),
    // RF-058 (SPEC 03 §2.1): the discarded sample plays a short downward
    // blip — reuse the inversion blip pitched at the sample being emptied.
    gameEvents.on('tool:sample-discarded', ({ slotIndex }) => {
      const slot = useToolStore.getState().slots[slotIndex];
      const sample = slot && slot.kind === 'filled' ? slot.sample : null;
      engine.playTone(
        invertBlipSpec(sample ? audioBand(sample.band) : 'media', sample ? sample.hz : 0),
        'ui',
      );
    }),
    gameEvents.on('pulse:released', () => {
      engine.playTone(pulseBoomSpec(), 'mechanics');
    }),
    // Watcher shriek (SPEC 07 §1, E09 part 4): the alarm cry that lands the
    // Diapasón lock — the audio half of the mandatory dual feedback (the
    // reticle/HUD gray-out is the visual half).
    gameEvents.on('watcher:shrieked', () => {
      engine.playTone(watcherShriekSpec(), 'mechanics');
    }),
    // Calibration Station completed (SPEC 05 §2, issue #6 part 4): the low
    // bell is the station's single audio signature, on the mechanics bus
    // (world signal, not UI).
    gameEvents.on('calibration:completed', () => {
      engine.playTone(calibrationBellSpec(), 'mechanics');
    }),
    // Resonance chain (E14 part 2, SPEC 09 §N6): diegetic feedback — a soft
    // step blip per correct-order echo (stacks with the sustained echo
    // tones), a dissonant downward sting on the NON-punitive soft reset and
    // a rising triad when the acoustic door latches open. All on the
    // mechanics bus: world signals, not UI.
    gameEvents.on('chain:progress', ({ orderIndex }) => {
      engine.playTone(chainProgressSpec(orderIndex), 'mechanics');
    }),
    gameEvents.on('chain:failed', () => {
      engine.playTone(chainResetStingSpec(), 'mechanics');
    }),
    gameEvents.on('chain:success', () => {
      engine.playTone(chainOpenChordSpec(), 'mechanics');
    }),
    // Dual-window gate (E14 part 4, SPEC 09 §N6 PUZ-06-C): diegetic
    // feedback on the mechanics bus — a blip when the shared window opens,
    // the wider near-miss dissonance on the non-punitive miss, and the
    // two-band consonant dyad when the gate latches open.
    gameEvents.on('gate:dual-progress', () => {
      engine.playTone(dualGateProgressSpec(), 'mechanics');
    }),
    gameEvents.on('gate:dual-failed', () => {
      engine.playTone(dualGateResetStingSpec(), 'mechanics');
    }),
    gameEvents.on('gate:dual-success', () => {
      engine.playTone(dualGateOpenSpec(), 'mechanics');
    }),
    // Remaining SPEC 12 §5 stings (E18 task 3, issue #19). All strictly once
    // per event: each source emits on a state EDGE only.
    // Turret stop: the ENM-03 motor winding down at the freeze edge (RF-063).
    gameEvents.on('turret:frozen', () => {
      engine.playTone(turretStopSpec(), 'mechanics');
    }),
    // Balanza confirmed: pressure air + metallic double clack at the level-end
    // valve decision (world signal → mechanics bus).
    gameEvents.on('balance:decision-confirmed', () => {
      engine.playTone(balanceConfirmedSpec(), 'mechanics');
    }),
    // Armonía Cero: 1 s of true silence, then a pure major chord in 220 Hz —
    // the resolution after the boss falls.
    gameEvents.on('boss:defeated', () => {
      engine.playTone(harmonyZeroSpec(), 'mechanics');
    }),
    // Diapasón lock/unlock (SPEC 03 §3.2): metallic seize / release click —
    // tool-state feedback → ui bus.
    gameEvents.on('tool:locked', () => {
      engine.playTone(diapasonLockSpec(), 'ui');
    }),
    gameEvents.on('tool:unlocked', () => {
      engine.playTone(diapasonUnlockSpec(), 'ui');
    }),
    // Locomotion cues (issue #188): stride-distance footsteps (splash while
    // wading, SPEC 09 §N4), jump takeoff and impact-scaled landing thump.
    // All diegetic world signals → mechanics bus; the events are per-frame
    // gameplay edges, so the pause gate below never needs to stop them.
    gameEvents.on('player:footstep', ({ running, wading }) => {
      engine.playTone(footstepSpec(running, wading), 'mechanics');
    }),
    gameEvents.on('player:jumped', () => {
      engine.playTone(jumpTakeoffSpec(), 'mechanics');
    }),
    gameEvents.on('player:landed', ({ impact01 }) => {
      engine.playTone(landingSpec(impact01), 'mechanics');
    }),
    // Voice murmur (SPEC 10 §1.1 rule D-12, issue #41 part 4): the
    // subtitle layer announces each displayed line (`story:line-started`,
    // resolved text) and the scheduler speaks it with the channel's
    // synthetic signature, spanning a fraction of the RF-093 display
    // duration. `story:beat-completed` cuts any tail (skip on the last
    // line, queue advancing, beat replaced). Pre-gesture the engine
    // no-ops, per-bus/master muting applies unchanged.
    gameEvents.on('story:line-started', ({ beatId, channel, line }) => {
      if (paused) return; // game clock: no dialogue murmur while paused
      murmur.start({
        channel,
        seed: beatId,
        text: line,
        durationMs: subtitleLineDurationMs(line),
      });
    }),
    gameEvents.on('story:beat-completed', () => {
      murmur.stop();
    }),
    // Confitería del Molino Aéreo interludes (RF-088, issue #172): the
    // milonga is diegetic to the confitería — overlay while the interlude
    // card is active, back to the level preset on finish (either path:
    // completed or skipped).
    gameEvents.on('interlude:started', () => {
      overlayMusic = 'confiteria';
      pushAmbience();
    }),
    gameEvents.on('interlude:finished', () => {
      overlayMusic = null;
      pushAmbience();
    }),
  ];

  return () => {
    for (const off of offs) off();
    offDesync();
    offPhaseChanged();
    offEndingStarted();
    offEndingFinished();
    unsubscribeHarmony();
    heartbeat.dispose();
    ambience.dispose();
    music.dispose();
    unsubscribeCampaign();
    unsubscribePulseCharge();
    unsubscribeMusicVolume();
    murmur.dispose();
    unsubscribeStore();
    engine.detachGesture();
  };
}

// Re-export so consumers of the barrel can type against the bus id without
// reaching into config directly.
export type { AudioBusId };
