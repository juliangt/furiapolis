import { BALANCE_CONFIG } from '@/core/config';

/**
 * Pure rules for the N8 arena gate (issue #112 — GDD §5.4 / SPEC 05 §4.1):
 * the final Balance Valve decision (the 8th) gates the boss fight. The
 * scene-side `ArenaGate08` component consumes these — no React in here, so
 * the gating contract is unit-testable (AGENTS.md #5, `scene/*Math.ts`
 * pattern).
 */

/**
 * Whether the gate OPENS on a `balance:decision-confirmed` event: only the
 * final decision (1-based index 8) opens it — earlier confirms keep the
 * bar closed.
 */
export function arenaGateOpensOnDecision(index: number): boolean {
  return index === BALANCE_CONFIG.totalDecisions;
}

/**
 * Whether the gate mounts ALREADY OPEN: a save restored with all 8 balance
 * decisions in (a run saved mid-fight / past the gate) must not be locked
 * out of the arena — and `bossStore` boots engaged for exactly the same
 * runs (`initialBossEngaged`), so the two stay consistent.
 */
export function arenaGateStartsOpen(decisionCount: number): boolean {
  return decisionCount >= BALANCE_CONFIG.totalDecisions;
}
