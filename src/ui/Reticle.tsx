import { useEffect, useState } from 'react';
import { REJECTION_REASON_LABELS } from '@/core/config';
import { subscribeTargeting, type TargetingSnapshot } from '@/core/systems/targeting';
import './ui.css';

/**
 * Frequency reticle — RF-101 (issue #4 part 4). States: `idle` /
 * `hovering` / `locked-in-range` / `rejected` (+ reason label).
 *
 * Subscribes to the targeting snapshot CHANGES only (event rate, never
 * frame rate); the frame path lives in `scene/TargetingSystem`. Minimal
 * placeholder art — definitive art lands in E19.
 */
export function Reticle() {
  // Updated only on snapshot CHANGE (subscribeTargeting fires on change).
  const [snapshot, setSnapshot] = useState<TargetingSnapshot>({
    targetId: null,
    state: 'idle',
    reason: null,
    bandColorHex: null,
  });

  useEffect(() => subscribeTargeting(setSnapshot), []);

  const { state, reason } = snapshot;
  const bandClass =
    state === 'idle'
      ? 'reticle--idle'
      : state === 'rejected'
        ? 'reticle--rejected'
        : 'reticle--engaged';

  return (
    <div className={`reticle ${bandClass}`} aria-hidden>
      <span
        className="reticle__ring"
        style={state === 'idle' ? undefined : { borderColor: snapshot.bandColorHex ?? undefined }}
      />
      <span className="reticle__dot" />
      {state === 'rejected' && reason && (
        <span className="reticle__reason">{REJECTION_REASON_LABELS[reason] ?? reason}</span>
      )}
    </div>
  );
}
