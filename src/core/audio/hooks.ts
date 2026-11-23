/**
 * core/audio lifecycle + game-event hooks (issue #4 part 8).
 *
 * `attachAudio(target)` mirrors `attachInput`'s lifecycle convention:
 * - Registers the engine's gesture listeners (autoplay policy, SPEC 12 §1).
 * - Applies current settings volumes and keeps them live via the store.
 * - Subscribes the tool hooks on the event bus (no polling):
 *   - `tool:capture-completed` → brief band chord (SPEC 12 §5 "Absorción").
 *   - `tool:absorb-tick`       → progress-pitched channel tick.
 *   - `tool:inject-success`    → rising resolve at the band's tone.
 *   - `tool:inject-rejected`   → dissonant blip (SPEC 12 §5 "Rechazo").
 *   - `tool:invert-toggled`    → phase-flip blip at the slot's tone.
 *   - `pulse:released`         → low boom (pitch drop 120→40 Hz).
 *
 * Returns `detachAudio()`; safe to call twice.
 */

import {
  AUDIO_BUS_IDS,
  FREQUENCY_BANDS,
  type AudioBusId,
  type Band,
} from '../config';
import { gameEvents } from '../events';
import { useSettingsStore, useToolStore } from '../store';
import { audioEngine, type AudioEventTarget } from './engine';
import {
  captureCompletedSpec,
  channelTickSpec,
  injectRejectedSpec,
  injectSuccessSpec,
  invertBlipSpec,
  pulseBoomSpec,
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

  // --- Tool hooks (event bus, no polling) ---------------------------------
  const offs = [
    gameEvents.on('tool:capture-completed', ({ sample }) => {
      engine.playTone(captureCompletedSpec(sample.band, sample.hz), 'mechanics');
    }),
    gameEvents.on('tool:absorb-tick', ({ hz, band, progress }) => {
      engine.playTone(channelTickSpec(band, hz, progress), 'mechanics');
    }),
    gameEvents.on('tool:inject-success', ({ band }) => {
      engine.playTone(injectSuccessSpec(band, bandBaseHz(band)), 'mechanics');
    }),
    gameEvents.on('tool:inject-rejected', () => {
      engine.playTone(injectRejectedSpec(), 'ui');
    }),
    gameEvents.on('tool:invert-toggled', ({ slotIndex }) => {
      // Pitch the blip at the toggled slot's sample when it exists.
      const slot = useToolStore.getState().slots[slotIndex];
      const sample = slot && slot.kind === 'filled' ? slot.sample : null;
      const hz = sample ? sample.hz : bandBaseHz('media');
      const band: Band = sample ? sample.band : 'media';
      engine.playTone(invertBlipSpec(band, hz), 'ui');
    }),
    gameEvents.on('pulse:released', () => {
      engine.playTone(pulseBoomSpec(), 'mechanics');
    }),
  ];

  return () => {
    for (const off of offs) off();
    unsubscribeStore();
    engine.detachGesture();
  };
}

// Re-export so consumers of the barrel can type against the bus id without
// reaching into config directly.
export type { AudioBusId };
