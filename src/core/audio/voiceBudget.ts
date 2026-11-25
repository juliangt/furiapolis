/**
 * Voice budget — the 24-voice cap + eviction policy (SPEC 12 §6, E18 task 5,
 * issue #19).
 *
 * Pure TypeScript bookkeeping, zero Web Audio: allocations carry a priority
 * and a voice count; the engine wires the actual node stopping / releasing
 * through the `onEvict` callbacks. Priority order (lower rank = kept):
 *
 *   heartbeat (0) > sting (1) > murmur (2) > ambience (3) > spatial (4)
 *
 * Eviction policy: when a new allocation does not fit, strictly-lower-
 * priority active allocations are stolen — lowest priority first, oldest
 * first within a tier (FIFO, so sustained beds degrade in creation order).
 * Same-or-higher priority is NEVER stolen: if even evicting every
 * strictly-lower-priority voice would not free enough budget, the new
 * allocation is refused (`allocate` returns `null` — the caller drops it).
 * This matches the spec's degradation rule ("los emisores lejanos se
 * degradan a silencio"): the most peripheral layers lose audio first, the
 * Stability heartbeat always sounds.
 */

/** Allocation priority tiers (rank 0 = most important, never evicted). */
export type VoicePriority = 'heartbeat' | 'sting' | 'murmur' | 'ambience' | 'spatial';

/** Rank per priority — exported for diagnostics / tests. */
export const VOICE_PRIORITY_RANK: Readonly<Record<VoicePriority, number>> = {
  heartbeat: 0,
  sting: 1,
  murmur: 2,
  ambience: 3,
  spatial: 4,
};

/** One live allocation (its budget id is the map key). */
interface ActiveAllocation {
  priority: VoicePriority;
  count: number;
  /** Monotonic creation sequence (oldest-first eviction within a tier). */
  createdAt: number;
  /** Engine callback that stops/releases the underlying voices. */
  onEvict: () => void;
}

/** Monotonic allocation id (starts at 1, so ids are always truthy). */
type AllocationId = number;

export class VoiceBudget {
  private nextId: AllocationId = 1;
  private nextCreatedAt = 0;
  private readonly active = new Map<AllocationId, ActiveAllocation>();

  constructor(readonly capacity: number) {}

  /** Currently reserved voices (diagnostics / tests). */
  get used(): number {
    let total = 0;
    for (const allocation of this.active.values()) total += allocation.count;
    return total;
  }

  /** Number of live allocations (diagnostics / tests). */
  get allocationCount(): number {
    return this.active.size;
  }

  /**
   * Reserve `count` voices at `priority`. Returns the allocation id, or
   * `null` when the request is refused (bigger than the whole budget, or
   * not fittable without stealing same-or-higher priority). May call
   * `onEvict` on OTHER allocations (never on the returned one).
   */
  allocate(priority: VoicePriority, count: number, onEvict: () => void): AllocationId | null {
    if (count <= 0 || count > this.capacity) return null;
    const free = this.capacity - this.used;
    if (count > free) {
      // Plan the eviction set first: only strictly-lower-priority voices
      // (higher rank), lowest priority first, oldest first within a tier.
      // Nothing is evicted unless the whole request becomes fittable.
      const rank = VOICE_PRIORITY_RANK[priority];
      const evictable = [...this.active.entries()]
        .filter(([, allocation]) => VOICE_PRIORITY_RANK[allocation.priority] > rank)
        .sort(([, a], [, b]) => {
          const byRank =
            VOICE_PRIORITY_RANK[b.priority] - VOICE_PRIORITY_RANK[a.priority];
          return byRank !== 0 ? byRank : a.createdAt - b.createdAt;
        });
      const ids: AllocationId[] = [];
      let freed = 0;
      for (const [id, allocation] of evictable) {
        if (freed >= count - free) break;
        ids.push(id);
        freed += allocation.count;
      }
      if (freed < count - free) return null; // would need same/higher priority
      for (const id of ids) {
        const allocation = this.active.get(id);
        if (!allocation) continue;
        this.active.delete(id);
        allocation.onEvict();
      }
    }
    const id = this.nextId++;
    this.active.set(id, {
      priority,
      count,
      createdAt: this.nextCreatedAt++,
      onEvict,
    });
    return id;
  }

  /** Free an allocation (voice ended / released). Idempotent. */
  release(id: AllocationId): void {
    this.active.delete(id);
  }

  /** Free everything without invoking any `onEvict` (dispose / teardown). */
  releaseAll(): void {
    this.active.clear();
  }
}
