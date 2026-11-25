/**
 * Unit tests for the voice budget / eviction policy (SPEC 12 §6, E18 task 5,
 * issue #19). Pure bookkeeping — no Web Audio involved.
 */
import { describe, expect, it } from 'vitest';
import { VOICE_PRIORITY_RANK, VoiceBudget } from './voiceBudget';

describe('VoiceBudget', () => {
  it('grants allocations that fit the capacity', () => {
    const budget = new VoiceBudget(4);
    const id = budget.allocate('sting', 2, () => {});
    expect(id).not.toBeNull();
    expect(budget.used).toBe(2);
    expect(budget.allocationCount).toBe(1);
  });

  it('refuses requests bigger than the whole budget (no eviction loop)', () => {
    const budget = new VoiceBudget(4);
    expect(budget.allocate('heartbeat', 5, () => {})).toBeNull();
    expect(budget.allocate('sting', 0, () => {})).toBeNull();
    expect(budget.used).toBe(0);
  });

  it('refuses allocation when the cap is held by equal priority', () => {
    const budget = new VoiceBudget(4);
    budget.allocate('sting', 3, () => {});
    const evictions: string[] = [];
    expect(budget.allocate('sting', 2, () => evictions.push('x'))).toBeNull();
    expect(evictions).toHaveLength(0);
    expect(budget.used).toBe(3);
  });

  it('refuses allocation that would need stealing a HIGHER priority', () => {
    const budget = new VoiceBudget(4);
    budget.allocate('heartbeat', 4, () => {});
    // Spatial can never steal heartbeat, even though 4 voices are "used".
    expect(budget.allocate('spatial', 1, () => {})).toBeNull();
    expect(budget.used).toBe(4);
  });

  it('evicts the lowest priority first (spatial before ambience)', () => {
    const budget = new VoiceBudget(4);
    const evicted: string[] = [];
    budget.allocate('ambience', 1, () => evicted.push('ambience'));
    budget.allocate('spatial', 2, () => evicted.push('spatial-1'));
    budget.allocate('spatial', 1, () => evicted.push('spatial-2'));

    const id = budget.allocate('sting', 3, () => {});
    expect(id).not.toBeNull();
    // Lowest priority stolen first; the ambience bed survives a 3-voice steal.
    expect(evicted).toEqual(['spatial-1', 'spatial-2']);
    expect(budget.used).toBe(4); // ambience(1) + new sting(3)
    expect(budget.allocationCount).toBe(2);
  });

  it('evicts oldest-first within the same priority tier (FIFO)', () => {
    const budget = new VoiceBudget(2);
    const evicted: number[] = [];
    const first = budget.allocate('spatial', 1, () => evicted.push(1));
    const second = budget.allocate('spatial', 1, () => evicted.push(2));
    const id = budget.allocate('sting', 1, () => {});
    expect(id).not.toBeNull();
    expect(evicted).toEqual([1]);
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    // Releasing an already-evicted id is a safe no-op.
    budget.release(first as number);
    expect(budget.used).toBe(2); // second spatial + new sting
  });

  it('frees capacity on release so later allocations fit again', () => {
    const budget = new VoiceBudget(4);
    budget.allocate('heartbeat', 4, () => {});
    expect(budget.allocate('sting', 1, () => {})).toBeNull();
    budget.release(1);
    expect(budget.allocate('sting', 1, () => {})).not.toBeNull();
    expect(budget.used).toBe(1);
  });

  it('releaseAll clears the ledger without invoking any eviction callback', () => {
    const budget = new VoiceBudget(2);
    let evictions = 0;
    budget.allocate('spatial', 2, () => evictions++);
    budget.releaseAll();
    expect(budget.used).toBe(0);
    expect(budget.allocationCount).toBe(0);
    expect(evictions).toBe(0);
  });

  it('never invokes onEvict for the allocation that is being granted', () => {
    const budget = new VoiceBudget(4);
    budget.allocate('spatial', 3, () => {});
    let selfEvicted = false;
    budget.allocate('sting', 2, () => {
      selfEvicted = true;
    });
    expect(selfEvicted).toBe(false);
    // The sting evicted the 3-voice spatial allocation to fit.
    expect(budget.used).toBe(2);
    expect(budget.allocationCount).toBe(1);
  });

  it('priority ranks follow heartbeat > sting > murmur > ambience > spatial', () => {
    expect(VOICE_PRIORITY_RANK.heartbeat).toBeLessThan(VOICE_PRIORITY_RANK.sting);
    expect(VOICE_PRIORITY_RANK.sting).toBeLessThan(VOICE_PRIORITY_RANK.murmur);
    expect(VOICE_PRIORITY_RANK.murmur).toBeLessThan(VOICE_PRIORITY_RANK.ambience);
    expect(VOICE_PRIORITY_RANK.ambience).toBeLessThan(VOICE_PRIORITY_RANK.spatial);
  });
});
