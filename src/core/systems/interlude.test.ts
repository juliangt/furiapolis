import { describe, expect, it } from 'vitest';
import { isTranslationKey } from '../i18n';
import { expandUnlockedSlots, createSlots } from './frequency';
import type { SlotState } from './frequency';
import {
  findInvalidInterludeLines,
  findSlotUpgradeInterlude,
  interludeStoryBeat,
  interludeTriggerEventId,
  isInterludeBeat,
  SLOT_UPGRADE_INTERLUDES,
} from './interlude';

describe('interlude registry', () => {
  it('finds the N2 entry by level + decision index (SPEC 09: 2 after N2)', () => {
    const found = findSlotUpgradeInterlude('level-02', 2);
    expect(found).not.toBeNull();
    expect(found?.beatId).toBe('story.interlude.confiteria.n2');
    expect(found?.unlockedSlots).toBe(2);
  });

  it('finds the N5 entry by level + decision index (SPEC 09 §N5: 3 after N5)', () => {
    const found = findSlotUpgradeInterlude('level-05', 5);
    expect(found).not.toBeNull();
    expect(found?.beatId).toBe('story.interlude.confiteria.n5');
    expect(found?.unlockedSlots).toBe(3);
  });

  it('returns null for other decisions or unknown levels (N1 grants nothing)', () => {
    expect(findSlotUpgradeInterlude('level-02', 1)).toBeNull();
    expect(findSlotUpgradeInterlude('level-01', 1)).toBeNull();
    expect(findSlotUpgradeInterlude('level-05', 4)).toBeNull();
    expect(findSlotUpgradeInterlude('level-99', 2)).toBeNull();
  });

  it('classifies its own beats', () => {
    expect(isInterludeBeat('story.interlude.confiteria.n2')).toBe(true);
    expect(isInterludeBeat('story.interlude.confiteria.n5')).toBe(true);
    expect(isInterludeBeat('story.other')).toBe(false);
  });

  it('builds a unique clara-tube beat with the event trigger convention', () => {
    const beat = interludeStoryBeat(SLOT_UPGRADE_INTERLUDES[0]);
    expect(beat.channel).toBe('clara-tube');
    expect(beat.unique).toBe(true);
    expect(beat.levelId).toBe('level-02');
    expect(beat.trigger).toEqual({
      kind: 'event',
      eventId: interludeTriggerEventId(beat.id),
    });
  });

  it('uses only catalog keys for its lines (RF-109)', () => {
    expect(findInvalidInterludeLines()).toEqual([]);
    for (const interlude of SLOT_UPGRADE_INTERLUDES) {
      for (const key of interlude.lines) {
        expect(isTranslationKey(key)).toBe(true);
      }
    }
  });

  it('reports unknown line keys through the guard', () => {
    const fake = { ...SLOT_UPGRADE_INTERLUDES[0], lines: ['not.a.key'] };
    expect(findInvalidInterludeLines([fake])).toEqual(['not.a.key']);
  });
});

describe('expandUnlockedSlots', () => {
  it('raises the unlocked count (1 → 2): locked slots become empty', () => {
    const next = expandUnlockedSlots(createSlots(1), 2);
    expect(next).toEqual([
      { kind: 'empty' },
      { kind: 'empty' },
      { kind: 'locked' },
    ]);
  });

  it('never regresses the count (absolute target)', () => {
    const slots = createSlots(3);
    expect(expandUnlockedSlots(slots, 2)).toBe(slots);
  });

  it('preserves captured content while unlocking around it', () => {
    const filled: SlotState[] = [
      { kind: 'filled', sample: { hz: 40, phase: 1, band: 'media', sourceId: 'n1' } },
      { kind: 'locked' },
      { kind: 'locked' },
    ];
    const next = expandUnlockedSlots(filled, 3);
    expect(next[0]).toEqual(filled[0]);
    expect(next[1]).toEqual({ kind: 'empty' });
    expect(next[2]).toEqual({ kind: 'empty' });
  });

  it('returns the same reference when nothing changes', () => {
    const slots = createSlots(2);
    expect(expandUnlockedSlots(slots, 2)).toBe(slots);
  });

  it('clamps the target to the configured slot count', () => {
    const next = expandUnlockedSlots(createSlots(1), 99);
    expect(next).toHaveLength(3);
    expect(next.every((slot) => slot.kind !== 'locked')).toBe(true);
  });
});
