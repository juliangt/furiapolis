/**
 * Event-routing tests for the audio hooks NOT covered by audio.test.ts
 * (issue #99 phase 3): watcher/calibration/chain/dual-gate stings, sample
 * discard, the voice-murmur pairing, the pause game-clock gate and the
 * dev-only `__audioProbe`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameEvents } from '../events';
import { useCampaignStore, useGameStore, useSettingsStore, useToolStore } from '../store';
import { MUSIC_CONFIG } from '../config';
import { attachAudio } from './hooks';
import {
  chainOpenChordSpec,
  chainProgressSpec,
  chainResetStingSpec,
  calibrationBellSpec,
  channelTickSpec,
  dualGateOpenSpec,
  dualGateProgressSpec,
  dualGateResetStingSpec,
  footstepSpec,
  invertBlipSpec,
  jumpTakeoffSpec,
  landingSpec,
  sustainedBandVoiceSpec,
  watcherShriekSpec,
  type ToneSpec,
} from './tones';

interface FakeEngine {
  played: Array<{ spec: ToneSpec; bus: string }>;
  spatial: Array<{ id: string; spec: unknown; gain: number; pan: number }>;
  released: string[];
}

function recordingEngine(): FakeEngine & Record<string, unknown> {
  const played: Array<{ spec: ToneSpec; bus: string }> = [];
  const spatial: Array<{ id: string; spec: unknown; gain: number; pan: number }> = [];
  const released: string[] = [];
  let usedCounter = 0;
  return {
    played,
    spatial,
    released,
    setVolume: () => {},
    attach: () => {},
    detachGesture: () => {},
    playTone: (spec: ToneSpec, bus: string) => played.push({ spec, bus }),
    updateSpatialEmitter: (id: string, spec: unknown, gain: number, pan: number) => {
      spatial.push({ id, spec, gain, pan });
      usedCounter++;
    },
    releaseSpatialEmitter: (id: string) => {
      released.push(id);
      if (usedCounter > 0) usedCounter--;
    },
    releaseAllSpatialEmitters: () => {},
    contextTime: 0,
    spatialVoiceCount: 0,
    contextState: 'uninitialized' as const,
    get voiceBudgetUsage() {
      return { used: usedCounter, capacity: 24 };
    },
  };
}

interface AudioProbe {
  info(): {
    stratum: string | null;
    ambienceVoices: number;
    contextState: string;
    music: string | null;
    musicPhase: string;
  };
  budget(): { used: number; capacity: number; spatialVoices: number; contextState: string };
  stress(n: number): { requested: number; spawned: number };
  releaseStress(): void;
  shot(priority?: string): void;
}

const probe = () => (globalThis as { __audioProbe?: AudioProbe }).__audioProbe!;

let engine: ReturnType<typeof recordingEngine>;
let detach: () => void;

beforeEach(() => {
  engine = recordingEngine();
  // Issue #181: music defaults to OFF (volume 0) — these suites exercise the
  // #172 layer wiring, so enable it before attachAudio seeds the scheduler.
  useSettingsStore.setState({ musicVolume: 1 });
  detach = attachAudio(undefined, { engine: engine as never });
});

afterEach(() => {
  detach();
  gameEvents.clear();
  probe()?.releaseStress();
  vi.restoreAllMocks();
});

describe('remaining event routing (issue #99)', () => {
  it('routes watcher shriek + calibration bell to the mechanics bus', () => {
    gameEvents.emit('watcher:shrieked', { origin: { x: 0, y: 1, z: 0 } });
    gameEvents.emit('calibration:completed', { stationId: 'st1', restored: true });
    expect(engine.played.map((p) => p.bus)).toEqual(['mechanics', 'mechanics']);
    expect(engine.played[0]?.spec).toEqual(watcherShriekSpec());
    expect(engine.played[1]?.spec).toEqual(calibrationBellSpec());
  });

  it('routes chain progress/failed/success', () => {
    gameEvents.emit('chain:progress', { chainId: 'c', resonatorId: 'r', orderIndex: 1, total: 4 });
    gameEvents.emit('chain:failed', { chainId: 'c', reason: 'wrong-order' });
    gameEvents.emit('chain:success', { chainId: 'c' });
    expect(engine.played.map((p) => p.spec)).toEqual([
      chainProgressSpec(1),
      chainResetStingSpec(),
      chainOpenChordSpec(),
    ]);
  });

  it('routes dual-gate progress/failed/success', () => {
    gameEvents.emit('gate:dual-progress', { gateId: 'g', band: 'media', credited: 1, total: 2 });
    gameEvents.emit('gate:dual-failed', { gateId: 'g' });
    gameEvents.emit('gate:dual-success', { gateId: 'g' });
    expect(engine.played.map((p) => p.spec)).toEqual([
      dualGateProgressSpec(),
      dualGateResetStingSpec(),
      dualGateOpenSpec(),
    ]);
  });

  it('sample discard blips on the ui bus (pitched at the sample when filled)', () => {
    gameEvents.emit('tool:sample-discarded', { slotIndex: 0 });
    const played = engine.played[0];
    expect(played).toBeDefined();
    expect(played.bus).toBe('ui');
    // The spec family is the inversion blip (RF-058 reuse).
    expect(played.spec).toEqual(
      expect.objectContaining({ durationS: invertBlipSpec('media', 45).durationS }),
    );
  });
});

describe('locomotion cue routing (issue #188)', () => {
  it('routes footstep (gait + wading), jump and landing cues to the mechanics bus', () => {
    gameEvents.emit('player:footstep', { running: true, wading: false });
    gameEvents.emit('player:footstep', { running: false, wading: true });
    gameEvents.emit('player:jumped', {});
    gameEvents.emit('player:landed', { impact01: 0.5 });
    expect(engine.played.map((p) => p.bus)).toEqual([
      'mechanics',
      'mechanics',
      'mechanics',
      'mechanics',
    ]);
    expect(engine.played[0]?.spec).toEqual(footstepSpec(true, false));
    expect(engine.played[1]?.spec).toEqual(footstepSpec(false, true));
    expect(engine.played[2]?.spec).toEqual(jumpTakeoffSpec());
    expect(engine.played[3]?.spec).toEqual(landingSpec(0.5));
  });
});

describe('voice murmur pairing (story:line-started / beat-completed)', () => {
  it('speaks a murmur per line and cuts it on beat completion', () => {
    vi.useFakeTimers();
    try {
      gameEvents.emit('story:line-started', {
        beatId: 'b1',
        channel: 'clara-tube',
        line: 'La caldera está por explotar.',
      });
      vi.advanceTimersByTime(2000);
      // The murmur speaks on the ambient bus (VOICE_MURMUR_CONFIG.bus).
      const murmurTone = engine.played.find((p) => p.bus === 'ambient');
      expect(murmurTone).toBeDefined();
      // Beat completion cuts any tail: advancing further adds nothing.
      const afterStop = engine.played.length;
      gameEvents.emit('story:beat-completed', { beatId: 'b1' });
      vi.advanceTimersByTime(2000);
      expect(engine.played.length).toBe(afterStop);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not speak while the game is paused (game-clock gate)', () => {
    vi.useFakeTimers();
    try {
      gameEvents.emit('game:phase-changed', { previous: 'playing', next: 'paused' });
      gameEvents.emit('story:line-started', { beatId: 'b2', channel: 'clara-tube', line: '...' });
      vi.advanceTimersByTime(5000);
      expect(engine.played).toHaveLength(0);
      // Resuming re-arms heartbeat + ambience and murmur speaks again.
      gameEvents.emit('game:phase-changed', { previous: 'paused', next: 'playing' });
      gameEvents.emit('story:line-started', { beatId: 'b3', channel: 'clara-tube', line: '¡Corré!' });
      vi.advanceTimersByTime(2000);
      expect(engine.played.some((p) => p.bus === 'ambient')).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('dev-only __audioProbe', () => {
  it('exposes info/budget/stress/shot controls on globalThis', () => {
    expect(probe()).toBeDefined();
    const before = engine.spatial.length;
    const usedBefore = probe().budget().used;
    expect(probe().budget().capacity).toBe(24);

    const stress = probe().stress(3);
    expect(stress.requested).toBe(3);
    expect(stress.spawned).toBe(3);
    expect(engine.spatial).toHaveLength(before + 3);
    // Stress voices are sustained band recipes, quiet.
    expect(engine.spatial.at(-1)?.spec).toEqual(sustainedBandVoiceSpec('media', 110));
    expect(engine.spatial.at(-1)?.gain).toBe(0.1);
    expect(probe().budget().used).toBe(usedBefore + 3);

    probe().releaseStress();
    expect(engine.released).toHaveLength(3);
    expect(probe().budget().used).toBe(usedBefore);

    probe().shot('ui');
    expect(engine.played.at(-1)?.spec).toEqual(channelTickSpec('media', 45, 0.5));
    probe().shot(); // default priority argument is spatial, bus stays ui
    expect(engine.played.at(-1)?.bus).toBe('ui');
  });
});

describe('music layer wiring (issue #172)', () => {
  beforeEach(() => {
    // In-game: the menu overlay must not override the level presets.
    useGameStore.getState().setPhase('playing');
  });
  afterEach(() => {
    useCampaignStore.setState({ levelId: 'level-01' });
    useGameStore.getState().setPhase('menu');
  });

  it('fades the level preset pad in on level entry and out on ambience-only levels', () => {
    // level-03 declares `music: 'docks'` (issue #172 manifest). Drop the
    // attach-time push (default level-01 subte flavor) first.
    engine.spatial.length = 0;
    useCampaignStore.setState({ levelId: 'level-03' });
    const fadeIn = engine.spatial.filter((u) => u.id === 'music:pad' && u.gain > 0);
    expect(fadeIn).toHaveLength(1);
    expect(fadeIn[0]?.gain).toBe(MUSIC_CONFIG.presets.docks.pad?.gain);
    // Ambience-only level (N2): the pad ramps to 0 (crossfade out).
    engine.spatial.length = 0;
    useCampaignStore.setState({ levelId: 'level-02' });
    const fadeOut = engine.spatial.filter((u) => u.id === 'music:pad');
    expect(fadeOut.some((u) => u.gain === 0)).toBe(true);
  });

  it('pausing releases the music pad; resuming re-fades it', () => {
    engine.spatial.length = 0;
    useCampaignStore.setState({ levelId: 'level-03' });
    expect(engine.spatial.some((u) => u.id === 'music:pad' && u.gain > 0)).toBe(true);
    gameEvents.emit('game:phase-changed', { previous: 'playing', next: 'paused' });
    expect(engine.released).toContain('music:pad');
    engine.spatial.length = 0;
    gameEvents.emit('game:phase-changed', { previous: 'paused', next: 'playing' });
    expect(engine.spatial.some((u) => u.id === 'music:pad' && u.gain > 0)).toBe(true);
  });

  it('ducks the music with the ambience on the pulse-charge edges', () => {
    useCampaignStore.setState({ levelId: 'level-03' });
    engine.spatial.length = 0;
    useToolStore.setState({ pulseCharge: { ...useToolStore.getState().pulseCharge, active: true } });
    expect(engine.spatial.some((u) => u.id === 'music:pad' && u.gain === 0)).toBe(true);
    useToolStore.setState({ pulseCharge: { ...useToolStore.getState().pulseCharge, active: false } });
    expect(
      engine.spatial.some((u) => u.id === 'music:pad' && u.gain === MUSIC_CONFIG.presets.docks.pad?.gain),
    ).toBe(true);
  });
});

describe('music overlays: menu / interludes / endings (issue #172)', () => {
  beforeEach(() => {
    useGameStore.getState().setPhase('playing');
  });
  afterEach(() => {
    useCampaignStore.setState({ levelId: 'level-01' });
    useGameStore.getState().setPhase('menu');
  });

  function lastPadGain(): number | undefined {
    return engine.spatial.filter((u) => u.id === 'music:pad').at(-1)?.gain;
  }

  it('the menu phase plays the menu theme over the level preset', () => {
    gameEvents.emit('game:phase-changed', { previous: 'playing', next: 'menu' });
    expect(lastPadGain()).toBe(MUSIC_CONFIG.presets.menu.pad?.gain);
    // Entering the game clears the overlay: back to the level preset —
    // N1's distant 'subte' flavor (phase 5).
    gameEvents.emit('game:phase-changed', { previous: 'menu', next: 'playing' });
    expect(lastPadGain()).toBe(MUSIC_CONFIG.presets.subte.pad?.gain);
  });

  it('the Confitería interlude milonga overrides the level and restores on finish', () => {
    useCampaignStore.setState({ levelId: 'level-03' });
    engine.spatial.length = 0;
    gameEvents.emit('interlude:started', { beatId: 'b', unlockedSlots: 2 });
    expect(lastPadGain()).toBe(MUSIC_CONFIG.presets.confiteria.pad?.gain);
    gameEvents.emit('interlude:finished', { beatId: 'b' });
    expect(lastPadGain()).toBe(MUSIC_CONFIG.presets.docks.pad?.gain);
  });

  it('each ending plays its own preset and finishes back to silence', () => {
    useCampaignStore.setState({ levelId: 'level-08' }); // N8: no music of its own
    engine.spatial.length = 0;
    gameEvents.emit('ending:started', { sceneId: 'ending-mediador' });
    expect(lastPadGain()).toBe(MUSIC_CONFIG.presets['ending-mediador'].pad?.gain);
    gameEvents.emit('ending:scene-finished', { sceneId: 'ending-mediador' });
    expect(lastPadGain()).toBe(0);
  });

  it('the interlude overlay wins over the level until finished', () => {
    useCampaignStore.setState({ levelId: 'level-03' });
    gameEvents.emit('interlude:started', { beatId: 'b', unlockedSlots: 2 });
    // A campaign store re-push (any level event) must NOT drop the overlay.
    useCampaignStore.setState({ levelId: 'level-03' });
    expect(lastPadGain()).toBe(MUSIC_CONFIG.presets.confiteria.pad?.gain);
    gameEvents.emit('interlude:finished', { beatId: 'b' });
  });
});
