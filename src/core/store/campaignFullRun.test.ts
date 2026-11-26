import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LEVELS, type BalanceSide } from '../config';
import { SAVE_SCHEMA_VERSION, SAVE_STORAGE_KEY, parseSave, type SaveData } from '../systems/save';
import { gameEvents } from '../events';
import { buildEndingSummary, resolveEndingSceneId } from '../systems/endings';
import { attachSavePersistence, useSaveStore } from './saveStore';
import { attachEndingFlow, useEndingFlowStore } from './endingFlowStore';
import { useEndingStore } from './endingStore';
import { useBalanceStore } from './balanceStore';
import { useCampaignStore } from './campaignStore';
import { useBossStore } from './bossStore';
import { useGameStore } from './gameStore';
import { useHarmonyStore } from './harmonyStore';
import { useToolStore } from './toolStore';

// ---------------------------------------------------------------------------
// FULL-CAMPAIGN QA (E17 part 6, issue #18 — M3 acceptance).
//
// Simulated end-to-end campaign N1→N8→ending through the REAL store wiring
// (save persistence + ending flow + boss checkpoint sync attached exactly
// like `main.tsx`), one run per RF-043 ending. What the in-browser scripted
// session cannot cover in one run (deep traversal, save continuity across a
// long session) is covered here at the store/seam level:
//   - every level boots from the manifest, advances through the REAL
//     `advanceTo` path (checkpoint at the next level's entry, SPEC 05 §4.1),
//   - decisions accumulate through `confirmDecision` (irreversible, RF-044)
//     and every intermediate checkpoint contains them,
//   - save→reload→continue round-trips happen MID-campaign (after N3 and
//     after N7) and POST-ending,
//   - boss retry-at-phase (RF-074) works inside the N8 campaign context,
//   - the 3 endings resolve exactly per RF-043 and flow summary → credits →
//     post-credits with CONTINUE (save untouched) and NEW GAME (full wipe).
// ---------------------------------------------------------------------------

const storage = new Map<string, string>();
const localStorageMock = {
  getItem: vi.fn((key: string) => storage.get(key) ?? null),
  setItem: vi.fn((key: string, value: string) => {
    storage.set(key, value);
  }),
  removeItem: vi.fn((key: string) => {
    storage.delete(key);
  }),
};
vi.stubGlobal('localStorage', localStorageMock);

// Real app wiring, exactly as `main.tsx` attaches it (idempotent attaches).
attachSavePersistence();
attachEndingFlow();
gameEvents.on('checkpoint:requested', ({ stationId }) => {
  // Boss checkpoint sync (RF-074) — main.tsx wires this via
  // `attachBossCheckpointSync`; replicate the store call (the attach also
  // wires watcher stuns / defeat resets covered by bossStore.test.ts).
  if (stationId) useBossStore.getState().noteCheckpointStation(stationId);
});
// The EndingDirector seam (scene layer, React): `boss:defeated` →
// `beginEnding`. Replicated here so the simulated defeat drives the same
// ending start a real arena defeat does.
gameEvents.on('boss:defeated', () => {
  useEndingStore.getState().beginEnding();
});

/** The three RF-043 paths (SPEC 05 §4.3) — one full campaign run each. */
const RUNS: Array<{ name: string; decisions: BalanceSide[]; sceneId: string }> = [
  {
    name: 'Mediador (4/4)',
    decisions: ['cristal', 'hierro', 'cristal', 'hierro', 'cristal', 'hierro', 'cristal', 'hierro'],
    sceneId: 'ending-mediador',
  },
  {
    name: 'Torre de Cristal (>=5 cristal)',
    decisions: ['cristal', 'cristal', 'hierro', 'cristal', 'cristal', 'hierro', 'cristal', 'cristal'],
    sceneId: 'ending-torre-cristal',
  },
  {
    name: 'Subsuelo de Hierro (>=5 hierro)',
    decisions: ['hierro', 'hierro', 'cristal', 'hierro', 'hierro', 'cristal', 'hierro', 'hierro'],
    sceneId: 'ending-subsuelo-hierro',
  },
];

/**
 * Simulate a page reload mid-run: wipe the in-memory run-scoped stores to
 * their fresh-boot values (the save on "disk" keeps everything), then run
 * the real boot path (`loadSave` + `bootFromSave`).
 */
function simulateReload(): void {
  useBalanceStore.getState().reset();
  useEndingStore.getState().reset();
  useEndingFlowStore.getState().reset();
  useBossStore.getState().reset();
  useCampaignStore.setState({ levelId: LEVELS[0].id });
  useSaveStore.setState({ lastCheckpoint: null, puzzlesSolved: [], storyBeatsFired: [] });
  useToolStore.setState({
    slots: [{ kind: 'empty' }, { kind: 'locked' }, { kind: 'locked' }],
    activeSlotIndex: 0,
  });
  useSaveStore.getState().loadSave();
  useCampaignStore.getState().bootFromSave();
}

/** Fresh game state (empty storage, run-scoped stores reset). */
function freshGame(): void {
  storage.clear();
  simulateReload();
}

beforeEach(() => {
  localStorageMock.setItem.mockClear();
  freshGame();
});

describe('full campaign N1→N8→ending (M3 QA, issue #18)', () => {
  it.each(RUNS)('$name: decisions accumulate, saves round-trip, ending per RF-043', ({ decisions, sceneId }) => {
    // --- New game: boots N1 with no save -----------------------------------
    expect(useCampaignStore.getState().levelId).toBe('level-01');
    expect(useSaveStore.getState().hasSave()).toBe(false);

    // Levels 1..7: enter, confirm the valve decision, advance.
    for (let i = 0; i < 7; i++) {
      const level = LEVELS[i];
      expect(useCampaignStore.getState().levelId).toBe(level.id);

      // Level-entry calibration captures a checkpoint (persists the save).
      gameEvents.emit('checkpoint:requested', {
        stationId: level.stationIds[0],
        levelId: level.id,
      });
      const saved = parseSave(storage.get(SAVE_STORAGE_KEY)!);
      expect(saved.ok).toBe(true);
      if (saved.ok) {
        // Every intermediate checkpoint carries the decisions SO FAR
        // (SPEC 05 §3: decisions are checkpoint content, RF-044).
        expect(saved.data.balance).toEqual(decisions.slice(0, i));
        expect(saved.data.levelId).toBe(level.id);
      }

      // Mid-campaign continuity probe: reload after N3 and after N7.
      if (i === 2 || i === 6) {
        simulateReload();
        expect(useSaveStore.getState().discardedReason).toBeNull();
        // The run continues where the save said (no soft-lock, no replay).
        expect(useCampaignStore.getState().levelId).toBe(level.id);
        expect(useBalanceStore.getState().decisions).toEqual(decisions.slice(0, i));
      }

      // Valve: confirm decision n (irreversible — no revert call exists to
      // even attempt). The confirm itself persists the NEXT level's entry
      // checkpoint (SPEC 05 §4.1).
      useBalanceStore.getState().confirmDecision(decisions[i], level.id);
      expect(useBalanceStore.getState().decisions).toEqual(decisions.slice(0, i + 1));

      // Level complete → advance (same store call the CampaignScene
      // conductor makes on `level:completed` when a next level exists).
      useCampaignStore.getState().advanceTo(LEVELS[i + 1].id);
    }

    // --- N8: entry checkpoint, 8th decision, boss, Armonía Cero -----------
    const n8 = LEVELS[7];
    expect(useCampaignStore.getState().levelId).toBe(n8.id);
    gameEvents.emit('checkpoint:requested', {
      stationId: n8.stationIds[0],
      levelId: n8.id,
    });

    // Decision 8: no next level exists — the confirm checkpoint falls back
    // to N8's own entry (never null stationId, SPEC 05 §4.1).
    useBalanceStore.getState().confirmDecision(decisions[7], n8.id);
    expect(useBalanceStore.getState().decisions).toHaveLength(8);
    const savedN8 = parseSave(storage.get(SAVE_STORAGE_KEY)!);
    expect(savedN8.ok).toBe(true);
    if (savedN8.ok) expect(savedN8.data.balance).toEqual(decisions);

    // Boss fight in the campaign context: reach F2 through the real inputs
    // (regulator quota + watcher hold via the phase transition rule), die,
    // and retry AT the reached phase (RF-074 — never back to F1).
    // Issue #112: decision 8 (above) opened the N8 arena gate → engage.
    useBossStore.getState().beginFight();
    const phase1Quota = 3; // quota is small; drive via real register calls
    for (let r = 0; r < phase1Quota + 1; r++) {
      useBossStore.getState().registerRegulatorDestroyed(`boss.reg-${r}`);
    }
    expect(useBossStore.getState().phase).toBe('phase-2');
    useBossStore.getState().resetForAttempt();
    expect(useBossStore.getState().phase).toBe('phase-2'); // retry anchor
    expect(useBossStore.getState().regulatorsDestroyed).toBe(0);
    useBossStore.getState().noteCheckpointStation(n8.stationIds[n8.stationIds.length - 1]);
    useBossStore.getState().resetForAttempt();

    // Armonía Cero → the EndingDirector seam resolves the scene (RF-043).
    useBossStore.getState().markDefeated();
    expect(useBossStore.getState().defeated).toBe(true);
    expect(useEndingStore.getState().sceneId).toBe(sceneId);
    // Latched: a re-fired defeat (or re-entry) cannot restart the flow.
    useEndingStore.getState().beginEnding();
    expect(useEndingStore.getState().sceneId).toBe(sceneId);

    // --- Post-ending flow: summary → credits → post-credits ---------------
    useEndingStore.getState().markSceneFinished();
    expect(useEndingFlowStore.getState().stage).toBe('summary');

    // Summary: 8 rows, one per decision, decision n → level n, and every
    // row consistent with the run that produced the ending (RF-042).
    const summary = buildEndingSummary(useBalanceStore.getState().decisions);
    expect(summary).not.toBeNull();
    expect(summary!.map((row) => row.levelId)).toEqual(LEVELS.map((l) => l.id));
    expect(summary!.map((row) => row.side)).toEqual(decisions);
    // The persisted decisions re-resolve to the SAME scene (derived, never
    // stored — a reload cannot pick a different ending).
    expect(resolveEndingSceneId(decisions)).toBe(sceneId);

    useEndingFlowStore.getState().showCredits();
    useEndingFlowStore.getState().showPostCredits();

    // CONTINUE (post-game): the save stays EXACTLY as it is; a reload boots
    // from it and re-resolves the same ending.
    useEndingFlowStore.getState().continuePostGame();
    expect(useEndingFlowStore.getState().stage).toBe('idle');
    simulateReload();
    expect(useSaveStore.getState().discardedReason).toBeNull();
    expect(useSaveStore.getState().lastCheckpoint?.levelId).toBe(n8.id);
    expect(useBalanceStore.getState().decisions).toEqual(decisions);
    expect(resolveEndingSceneId(useBalanceStore.getState().decisions)).toBe(sceneId);

    // NEW GAME: full wipe — save gone, decisions/ending latch cleared,
    // campaign rewound to N1 through the loading phase.
    useEndingFlowStore.getState().showCredits();
    useEndingFlowStore.getState().showPostCredits();
    useEndingFlowStore.getState().startNewGame();
    expect(useEndingFlowStore.getState().stage).toBe('idle');
    expect(useSaveStore.getState().hasSave()).toBe(false);
    expect(storage.has(SAVE_STORAGE_KEY)).toBe(false);
    expect(useBalanceStore.getState().decisions).toEqual([]);
    expect(useEndingStore.getState().sceneId).toBeNull();
    expect(useCampaignStore.getState().levelId).toBe('level-01');
    expect(useGameStore.getState().phase).toBe('loading');
    // The slots are back to the 1-slot campaign baseline.
    expect(useToolStore.getState().slots.filter((s) => s.kind !== 'locked')).toHaveLength(1);
    expect(useHarmonyStore.getState().stability).toBe(100);
  });

  it('save schema stays v1 across the whole campaign (no-regression guard)', () => {
    const run = RUNS[0];
    for (let i = 0; i < 8; i++) {
      useBalanceStore.getState().confirmDecision(run.decisions[i], LEVELS[i].id);
    }
    const stored = JSON.parse(storage.get(SAVE_STORAGE_KEY)!) as SaveData;
    expect(stored.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    // Exact v1 key set (additive-optional storyBeatsFired included — the
    // frozen schema surface any new field must extend, never replace).
    expect(Object.keys(stored).sort()).toEqual(
      [
        'schemaVersion',
        'levelId',
        'checkpointId',
        'harmony',
        'slots',
        'slotsUnlocked',
        'balance',
        'puzzlesSolved',
        'settings',
        'storyBeatsFired',
      ].sort(),
    );
    // Decisions past 8 are rejected (RF-044 bounded) — no overflow regressions.
    useBalanceStore.getState().confirmDecision('cristal', LEVELS[0].id);
    expect(useBalanceStore.getState().decisions).toHaveLength(8);
  });

  it('a save from a finished run written by the REAL flow reloads into N8 with decisions intact', () => {
    // Regression shape of issue #15: the last written checkpoint (decision 8
    // fallback) must keep levelId + a non-null stationId so a reload boots
    // N8, not N1, and loadSave still restores slots/Stability.
    const run = RUNS[1];
    for (let i = 0; i < 8; i++) {
      useBalanceStore.getState().confirmDecision(run.decisions[i], LEVELS[i].id);
    }
    const stored = parseSave(storage.get(SAVE_STORAGE_KEY)!);
    expect(stored.ok).toBe(true);
    if (stored.ok) {
      expect(stored.data.levelId).toBe('level-08');
      expect(stored.data.checkpointId).not.toBeNull();
    }
    simulateReload();
    expect(useCampaignStore.getState().levelId).toBe('level-08');
    expect(useBalanceStore.getState().decisions).toEqual(run.decisions);
    expect(useToolStore.getState().slots[0].kind).not.toBe('locked');
    expect(useHarmonyStore.getState().stability).toBe(100);
  });
});
