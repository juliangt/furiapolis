import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../config';
import { isTranslationKey } from '../i18n';
import { gameEvents } from '../events';
import type { BalanceSide } from '../config';
import { buildEndingSummary, resolveEndingSceneId } from '../systems/endings';
import { useBalanceStore } from './balanceStore';
import { useCampaignStore } from './campaignStore';
import { useEndingFlowStore } from './endingFlowStore';
import { useEndingStore } from './endingStore';
import { useGameStore } from './gameStore';
import { useSaveStore } from './saveStore';
import { attachEndingFlow } from './endingFlowStore';
import { useToolStore } from './toolStore';

// ---------------------------------------------------------------------------
// Mocked localStorage (same pattern as saveStore.test.ts — the save store is
// the only I/O owner; `startNewGame` wipes through `clearSave`).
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

/** Seeded decision sequences per RF-043 outcome (SPEC 05 §4.3). */
const SEQUENCES: Array<{ name: string; decisions: BalanceSide[]; sceneId: string }> = [
  {
    name: 'mediador 4/4',
    decisions: ['cristal', 'cristal', 'hierro', 'cristal', 'hierro', 'hierro', 'cristal', 'hierro'],
    sceneId: 'ending-mediador',
  },
  {
    name: 'torre-cristal 5-8',
    decisions: ['cristal', 'cristal', 'cristal', 'cristal', 'cristal', 'hierro', 'hierro', 'hierro'],
    sceneId: 'ending-torre-cristal',
  },
  {
    name: 'subsuelo-hierro 5-8',
    decisions: ['hierro', 'hierro', 'hierro', 'hierro', 'hierro', 'cristal', 'cristal', 'cristal'],
    sceneId: 'ending-subsuelo-hierro',
  },
];

describe('buildEndingSummary (E17 part 5)', () => {
  it('returns null before the 8 decisions are in', () => {
    expect(buildEndingSummary([])).toBeNull();
    expect(buildEndingSummary(['cristal', 'hierro'])).toBeNull();
  });

  it.each(SEQUENCES)('$name: one row per decision, decision n → level n', ({ decisions }) => {
    const summary = buildEndingSummary(decisions);
    expect(summary).not.toBeNull();
    expect(summary).toHaveLength(LEVELS.length);
    summary!.forEach((entry, i) => {
      expect(entry.index).toBe(i + 1);
      expect(entry.levelId).toBe(LEVELS[i].id);
      expect(entry.levelName).toBe(LEVELS[i].name);
      expect(entry.side).toBe(decisions[i]);
    });
  });

  it('reflects the ACTUAL played sequence (first-cristal run differs from first-hierro)', () => {
    const a = buildEndingSummary(SEQUENCES[1].decisions)!;
    const b = buildEndingSummary(SEQUENCES[2].decisions)!;
    expect(a[0].side).toBe('cristal');
    expect(b[0].side).toBe('hierro');
    expect(a.map((e) => e.levelId)).toEqual(b.map((e) => e.levelId));
  });

  it('every summary row derives the same scene the store resolves', () => {
    for (const { decisions, sceneId } of SEQUENCES) {
      expect(resolveEndingSceneId(decisions)).toBe(sceneId);
    }
  });
});

describe('endingFlowStore (E17 part 5)', () => {
  beforeEach(() => {
    storage.clear();
    vi.clearAllMocks();
    useEndingFlowStore.getState().reset();
    useEndingStore.getState().reset();
    useBalanceStore.getState().reset();
    useToolStore.setState({ slots: [{ kind: 'empty' }, { kind: 'locked' }, { kind: 'locked' }] });
  });

  /** Drive the flow into `postCredits` through the real seams. */
  function startFlowWith(decisions: BalanceSide[]): void {
    useBalanceStore.getState().restore(decisions);
    useEndingStore.setState({ sceneId: resolveEndingSceneId(decisions) });
    useEndingFlowStore.setState({ stage: 'summary' });
  }

  it('idle → summary on bus `ending:scene-finished` (the Part-4 seam)', () => {
    attachEndingFlow();
    expect(useEndingFlowStore.getState().stage).toBe('idle');
    useEndingStore.setState({ sceneId: 'ending-mediador' });
    gameEvents.emit('ending:scene-finished', { sceneId: 'ending-mediador' });
    expect(useEndingFlowStore.getState().stage).toBe('summary');
  });

  it('advances summary → credits → postCredits stage by stage', () => {
    startFlowWith(SEQUENCES[0].decisions);
    useEndingFlowStore.getState().showCredits();
    expect(useEndingFlowStore.getState().stage).toBe('credits');
    useEndingFlowStore.getState().showPostCredits();
    expect(useEndingFlowStore.getState().stage).toBe('postCredits');
  });

  it('stage transitions are guarded (no skipping backwards)', () => {
    useEndingFlowStore.setState({ stage: 'postCredits' });
    useEndingFlowStore.getState().showCredits();
    expect(useEndingFlowStore.getState().stage).toBe('postCredits');
    useEndingFlowStore.getState().showPostCredits();
    expect(useEndingFlowStore.getState().stage).toBe('postCredits');
  });

  it('CONTINUE keeps the save and decisions (post-game state, SPEC 05 §4.3)', () => {
    startFlowWith(SEQUENCES[1].decisions);
    useSaveStore.getState().requestCheckpoint('level-08', 'station-arena');
    expect(useSaveStore.getState().hasSave()).toBe(true);

    useEndingFlowStore.getState().showCredits();
    useEndingFlowStore.getState().showPostCredits();
    useEndingFlowStore.getState().continuePostGame();

    expect(useEndingFlowStore.getState().stage).toBe('idle');
    // Save untouched: decisions survive (RF-044) and the checkpoint stays.
    expect(useSaveStore.getState().hasSave()).toBe(true);
    expect(useBalanceStore.getState().decisions).toEqual(SEQUENCES[1].decisions);
    expect(useSaveStore.getState().lastCheckpoint?.levelId).toBe('level-08');
    expect(useEndingStore.getState().sceneId).toBe('ending-torre-cristal');
  });

  it('NEW GAME clears the save, decisions, ending latch and reboots level 1', () => {
    startFlowWith(SEQUENCES[2].decisions);
    useSaveStore.getState().requestCheckpoint('level-08', 'station-arena');
    useToolStore.setState({ slots: [{ kind: 'empty' }, { kind: 'empty' }, { kind: 'empty' }] });
    useGameStore.getState().setPhase('playing');

    useEndingFlowStore.getState().startNewGame();

    // Save wiped and run-scoped stores reset.
    expect(useSaveStore.getState().hasSave()).toBe(false);
    expect(useBalanceStore.getState().decisions).toEqual([]);
    expect(useEndingStore.getState().sceneId).toBeNull();
    expect(useToolStore.getState().slots[0].kind).toBe('empty');
    expect(useToolStore.getState().slots[1].kind).toBe('locked');
    // Campaign rewound to level 1 through the loading phase.
    expect(useCampaignStore.getState().levelId).toBe(LEVELS[0].id);
    expect(useGameStore.getState().phase).toBe('loading');
    expect(useEndingFlowStore.getState().stage).toBe('idle');
  });

  it('credits keys in credits.config are all catalog keys (RF-109)', async () => {
    const { creditsKeys } = await import('../config/credits.config');
    for (const key of creditsKeys()) {
      expect(isTranslationKey(key), key).toBe(true);
    }
  });
});
