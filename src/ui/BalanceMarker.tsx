import { useBalanceStore } from '@/core/store';
import { t } from '@/core/i18n';
import './ui.css';

/**
 * Balance tally marker (RF-042 / SPEC 05 §5 / SPEC 11 §2): the running
 * "2 Cristal · 1 Hierro" computation, top-left and discreet. Reads the
 * decision registry — one store subscription, zero per-frame work.
 * Extracted from `HUD.tsx` (issue #20 part 2) so the HUD only composes.
 */
export function BalanceMarker() {
  // Subscribe to the decisions ARRAY (stable reference between decisions —
  // a fresh-object selector here would loop useSyncExternalStore), derive
  // the tally outside the store.
  const decisions = useBalanceStore((state) => state.decisions);
  const cristal = decisions.filter((side) => side === 'cristal').length;
  const hierro = decisions.length - cristal;
  return (
    <div className="balance-marker" role="status">
      {t('balance.tally', { cristal, hierro })}
    </div>
  );
}
