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
 * Backdrop (issue #131): the REAL `landmark.molino-aereo` Confitería is
 * mounted in the N2/N5 scenes at the fixed composition point the scripted
 * `confiteria` camera drift frames (camera.config pose + level kit
 * placements) — the former "landmark or card" card option is retired; the
 * HUD keeps only the slot strip. The flow stays.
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
 * Registry (RF-088 timing). REAL per-level entries since E10 part 5 — SPEC 09
 * is the source of truth: 1 slot from N1 (no interlude), 2 after N2's valve,
 * 3 after N5's. The former N1 DEMO entry (decision 1 granting to 3) is gone:
 * it only stood in while level-02 was missing from the manifest, and keeping
 * it would double-grant against the N2 entry. Grants are ABSOLUTE targets
 * (`expandUnlockedSlots`), so a save carried over from the demo era (already
 * at 3 slots) can never regress — the conductor's `unlockedNow >= target`
 * gate simply skips the interlude.
 */
export const SLOT_UPGRADE_INTERLUDES: readonly SlotUpgradeInterlude[] = [
  {
    beatId: 'story.interlude.confiteria.n2',
    levelId: 'level-02',
    atDecision: 2,
    unlockedSlots: 2,
    lines: ['story.interlude.confiteria.2'],
  },
  // N5 (E13 part 6, issue #14): decision 5 (Válvula #5) grants the THIRD
  // slot (SPEC 03 §2 / SPEC 09 §N5 interlude) at the Confitería.
  {
    beatId: 'story.interlude.confiteria.n5',
    levelId: 'level-05',
    atDecision: 5,
    unlockedSlots: 3,
    lines: ['story.interlude.confiteria.5'],
  },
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
