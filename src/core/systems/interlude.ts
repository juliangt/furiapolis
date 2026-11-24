import { isTranslationKey } from '../i18n';
import type { StoryBeat } from './story';

/**
 * Slot-upgrade interlude rules (RF-088 / RF-090, SPEC 10 §3, issue #41
 * part 5). Pure data + rules — no three.js / React / stores (pattern of
 * `carrier.ts` / `story.ts`); the runtime conductor is
 * `core/store/interludeStore.ts`.
 *
 * The Confitería del Molino Aéreo delivers a Diapasón slot diegetically
 * after a Balanza decision is recorded (SPEC 05 §4.1: the decision IS the
 * level end). The interlude is a scripted camera + one Clara line through
 * the real story-beat machinery (subtitles + murmur + debounce), then the
 * grant persists via the save's `slotsUnlocked` field.
 *
 * Backdrop: `landmark.molino-aereo` has no asset yet (SPEC 09 table), so
 * the Confitería shows as a CARD (catalog text over the scripted camera
 * drift) — the plan's "landmark or card" option. When the landmark lands,
 * swap the card for the composed backdrop; the flow stays.
 */

/** One slot-upgrade interlude, declared entirely in data. */
export interface SlotUpgradeInterlude {
  /** Story-beat id (unique, latched in `SaveData.storyBeatsFired`). */
  beatId: string;
  /** Level whose end valve/decision triggers it. */
  levelId: string;
  /**
   * 1-based Balanza decision (`index` of `balance:decision-confirmed`)
   * that fires the interlude: end of N2 = decision 2, end of N5 = 5.
   */
  atDecision: number;
  /**
   * TOTAL unlocked slots after the grant (SPEC 03 §2: 1 from N1, 2 after
   * N2, 3 after N5). Grant is absolute, so a replayed/latched state can
   * never regress the count.
   */
  unlockedSlots: number;
  /** Clara's lines — i18n catalog keys (RF-109). */
  lines: string[];
}

/**
 * Registry (RF-088 timing). ⚠️ DEMO entry: only N1 exists in the manifest,
 * so its single decision stands in for the campaign's first interlude and
 * delivers BOTH remaining slots (1 → 3). When level-02 / level-05 join
 * `LEVELS`, replace it with the per-level entries shown below (SPEC 09).
 */
export const SLOT_UPGRADE_INTERLUDES: readonly SlotUpgradeInterlude[] = [
  {
    beatId: 'story.interlude.confiteria',
    levelId: 'level-01',
    atDecision: 1,
    unlockedSlots: 3,
    lines: ['story.interlude.confiteria.1'],
  },
  // Future (RF-088), once the manifest grows:
  // { beatId: 'story.interlude.confiteria.n2', levelId: 'level-02', atDecision: 2, unlockedSlots: 2, lines: [...] },
  // { beatId: 'story.interlude.confiteria.n5', levelId: 'level-05', atDecision: 5, unlockedSlots: 3, lines: [...] },
];

/**
 * The interlude beat fires through the real engine via this gameplay id
 * (event-trigger convention `<bus-event>:<id>`, SPEC 10 §6): the runtime
 * conductor registers the beat and emits bus `interlude:beat-trigger`,
 * which `storyStore` maps here.
 */
export function interludeTriggerEventId(beatId: string): string {
  return `interlude:beat-trigger:${beatId}`;
}

/** The interlude's story beat (Clara by the voice tube — SPEC 10 §3). */
export function interludeStoryBeat(interlude: SlotUpgradeInterlude): StoryBeat {
  return {
    id: interlude.beatId,
    levelId: interlude.levelId,
    channel: 'clara-tube',
    trigger: { kind: 'event', eventId: interludeTriggerEventId(interlude.beatId) },
    lines: [...interlude.lines],
    unique: true,
  };
}

/**
 * Which interlude (if any) fires for this level + confirmed decision.
 * Returns `null` when the level/decision has no interlude.
 */
export function findSlotUpgradeInterlude(
  levelId: string,
  decisionIndex: number,
): SlotUpgradeInterlude | null {
  return (
    SLOT_UPGRADE_INTERLUDES.find(
      (entry) => entry.levelId === levelId && entry.atDecision === decisionIndex,
    ) ?? null
  );
}

/** Whether `beatId` belongs to any declared interlude. */
export function isInterludeBeat(beatId: string): boolean {
  return SLOT_UPGRADE_INTERLUDES.some((entry) => entry.beatId === beatId);
}

/**
 * RF-109 guard: every interlude line must be a catalog key. Accepts a
 * custom key-set for tests (same contract as `findInvalidStoryBeats`).
 */
export function findInvalidInterludeLines(
  interludes: readonly SlotUpgradeInterlude[] = SLOT_UPGRADE_INTERLUDES,
  keySet?: ReadonlySet<string>,
): string[] {
  const invalid: string[] = [];
  for (const interlude of interludes) {
    for (const key of interlude.lines) {
      const known = keySet ? keySet.has(key) : isTranslationKey(key);
      if (!known && !invalid.includes(key)) invalid.push(key);
    }
  }
  return invalid;
}
