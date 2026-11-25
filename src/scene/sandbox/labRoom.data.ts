import type { Band } from '@/core/config';
import type { WatcherRouteDef } from '@/core/config';
import type { StoryBeat } from '@/core/systems/story';
import {
  EMITTER_DISCONNECT_FLAG_PREFIX,
  type CoilCorridorSegment,
  type EmitterDisconnectStepDef,
} from '@/core/systems';

/**
 * `?scene=lab` sandbox data (E15 part 4, issue #16): PUZ-07-C coil corridor
 * + PUZ-07-D Varga's lab. Declared data-first (same convention as level
 * data) so Part 5/6 can move it into the level-07 module with minimal
 * churn. All player-facing strings are i18n catalog keys (RF-109).
 */

/** Story level id for the sandbox beats (story engine scopes beats by it). */
export const LAB_STORY_LEVEL_ID = 'level-07-lab';

export const VARGA_ID = 'npc.n7.varga';
export const PUZ07_C_TRIGGER_ID = 'zone.n7.lab.entry';
export const PUZ07_D_PUZZLE_ID = 'PUZ-07-D' as const;
export const PUZ07_C_PUZZLE_ID = 'PUZ-07-C' as const;

// ---------------------------------------------------------------------------
// PUZ-07-C — coil-stretch route (swarm pressure + rod safe corridors)
// ---------------------------------------------------------------------------

export const LAB_COIL_EMITTERS = [
  { id: 'em.n7.lab.coil-1', position: [-6, -6] as [number, number] },
  { id: 'em.n7.lab.coil-2', position: [6, -6] as [number, number] },
] as const;

export const LAB_RODS = [
  { id: 'rod.n7.lab.1', position: [-7, -4] as [number, number] },
  { id: 'rod.n7.lab.2', position: [7, -4] as [number, number] },
] as const;

export const LAB_CORRIDOR_SEGMENTS: CoilCorridorSegment[] = [
  {
    id: 'seg.n7.lab.1',
    emitters: [{ id: LAB_COIL_EMITTERS[0].id, position: LAB_COIL_EMITTERS[0].position }],
    rods: [{ id: LAB_RODS[0].id, position: LAB_RODS[0].position, catchRadiusM: 2 }],
    checkpointId: 'st-n7-lab-spawn',
  },
  {
    id: 'seg.n7.lab.calm',
    emitters: [],
    rods: [],
  },
  {
    id: 'seg.n7.lab.2',
    emitters: [{ id: LAB_COIL_EMITTERS[1].id, position: LAB_COIL_EMITTERS[1].position }],
    rods: [{ id: LAB_RODS[1].id, position: LAB_RODS[1].position, catchRadiusM: 2 }],
    checkpointId: 'st-n7-lab-mid',
  },
];

// ---------------------------------------------------------------------------
// PUZ-07-D — 3-step emitter disconnection (ordered; per-step Watcher setback)
// ---------------------------------------------------------------------------

export const LAB_DISCONNECT_STEPS: EmitterDisconnectStepDef[] = [
  { id: 'em.n7.lab.disconnect-1', position: [-5, -9], watcherId: 'watcher.n7.lab.1' },
  { id: 'em.n7.lab.disconnect-2', position: [0, -10], watcherId: 'watcher.n7.lab.2' },
  { id: 'em.n7.lab.disconnect-3', position: [5, -9], watcherId: 'watcher.n7.lab.3' },
];

/** Setback patrol routes (mounted when their step completes — #10 spawn API). */
export const LAB_WATCHER_ROUTES: WatcherRouteDef[] = [
  {
    id: 'watcher.n7.lab.1',
    waypoints: [
      [-7, -7],
      [-3, -7],
      [-3, -3],
      [-7, -3],
    ],
    groundY: 0,
    patrolSpeedMps: 1.0,
  },
  {
    id: 'watcher.n7.lab.2',
    waypoints: [
      [-2, -8],
      [2, -8],
      [2, -4],
      [-2, -4],
    ],
    groundY: 0,
    patrolSpeedMps: 1.1,
  },
  {
    id: 'watcher.n7.lab.3',
    waypoints: [
      [3, -7],
      [7, -7],
      [7, -3],
      [3, -3],
    ],
    groundY: 0,
    patrolSpeedMps: 1.2,
  },
];

/** Story beat → setback watcher route lookup. */
export function watcherRouteFor(watcherId: string): WatcherRouteDef | undefined {
  return LAB_WATCHER_ROUTES.find((route) => route.id === watcherId);
}

/** Latch flag names for the three steps (1-based, save-stable). */
export const LAB_STEP_FLAGS = LAB_DISCONNECT_STEPS.map(
  (_, index) => `${EMITTER_DISCONNECT_FLAG_PREFIX}${index + 1}`,
);

// ---------------------------------------------------------------------------
// Story beats (SPEC 10 §6): Varga confrontation via 'varga-speaker'.
// PLACEHOLDER text — production lines arrive with SPEC 10 (see catalog).
// ---------------------------------------------------------------------------

export const LAB_STORY_BEATS: StoryBeat[] = [
  {
    id: 'beat.n7.lab.entrada',
    levelId: LAB_STORY_LEVEL_ID,
    channel: 'varga-speaker',
    trigger: { kind: 'zone', volumeId: PUZ07_C_TRIGGER_ID },
    lines: ['story.n7.varga.entrada.1', 'story.n7.varga.entrada.2'],
    unique: true,
  },
  {
    id: 'beat.n7.lab.paso1',
    levelId: LAB_STORY_LEVEL_ID,
    channel: 'varga-speaker',
    trigger: { kind: 'event', eventId: `puzzle:${LAB_STEP_FLAGS[0]}` },
    lines: ['story.n7.varga.paso1.1'],
    unique: true,
  },
  {
    id: 'beat.n7.lab.paso2',
    levelId: LAB_STORY_LEVEL_ID,
    channel: 'varga-speaker',
    trigger: { kind: 'event', eventId: `puzzle:${LAB_STEP_FLAGS[1]}` },
    lines: ['story.n7.varga.paso2.1'],
    unique: true,
  },
  {
    id: 'beat.n7.lab.paso3',
    levelId: LAB_STORY_LEVEL_ID,
    channel: 'varga-speaker',
    trigger: { kind: 'event', eventId: `puzzle:${LAB_STEP_FLAGS[2]}` },
    lines: ['story.n7.varga.paso3.1'],
    unique: true,
  },
  {
    id: 'beat.n7.lab.finale',
    levelId: LAB_STORY_LEVEL_ID,
    channel: 'varga-speaker',
    trigger: { kind: 'event', eventId: `puzzle:${PUZ07_D_PUZZLE_ID}` },
    lines: ['story.n7.varga.finale.1', 'story.n7.varga.finale.2'],
    unique: true,
  },
];

/** Alta band literal (emitter bands typing). */
export const LAB_COIL_BANDS: Band[] = ['alta'];
