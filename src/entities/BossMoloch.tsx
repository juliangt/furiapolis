import { useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { BlenderAsset } from '@/assets-pipeline';
import type { ModelAssetId } from '@/assets-pipeline/registry';
import { BOSS_CONFIG } from '@/core/config';
import { useBossStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import type { Vec3 } from '@/core/config';
import { BaseActor } from './BaseActor';
import { RingWalkway } from './RingWalkway';

/**
 * BOSS MOLOCH (ENM-05, SPEC 08 §1) — E16 parts 2–3: phase-driven
 * composition + walkable ring carriers.
 *
 * Composes the 5 registered assets into the armillary boss:
 * - the CORE (`boss.moloch.core`, Ø12 armillary sphere) suspended over the
 *   arena's central platform — VISUAL only, never walkable. Its rotation is
 *   the ERRATIC one (SPEC 08 §6 rule 2: 0.3–1.2 rad/s with 4 s random
 *   ramps in F1, dropping to the 0.1 rad/s "opened" threshold once the
 *   phase quota is met — i.e. in later phases);
 * - the 4 RING-WALKWAYS (`boss.moloch.ring-a..d`) mounted as
 *   `RingWalkway` ANNULAR KINEMATIC CARRIERS (SPEC 08 §6: walkable
 *   pasarelas at ≤ 0.12 rad/s, annular collision — never a solid disc),
 *   with speeds/radii from `BOSS_CONFIG.rings` (single source of truth
 *   shared with the carry math). The Blender ring visual rides INSIDE each
 *   carrier body, so visual rotation and angular carry agree by
 *   construction.
 *
 * ORCHESTRATION: the boss state machine lives in `bossStore`
 * (phase, regulators, attack timers — data-driven from `boss.config.ts`).
 * This entity only DRIVES it: `useFrame` calls `useBossStore.getState()
 * .tick(deltaS)`; attack behaviors subscribe to `boss:attack-fired`
 * (`HeatWave` + steam vents live in the level composition).
 *
 * Frame rule (AGENTS.md #1): no React state — rotation mutates group refs
 * and the store is accessed via `getState()` inside `useFrame` (no
 * subscription → no re-render per frame). The BaseActor mounts a fixed
 * body (children provided, so no placeholder visual / auto collider).
 */

/** Ring visuals by config index (`BOSS_CONFIG.rings[i].id` = ring-a..d). */
const RING_ASSETS: readonly ModelAssetId[] = [
  'boss.moloch.ring-a',
  'boss.moloch.ring-b',
  'boss.moloch.ring-c',
  'boss.moloch.ring-d',
];

/** Core rotation state kept in refs (never React state — AGENTS.md #1). */
interface CoreSpinState {
  /** Current angular speed (rad/s), eased toward `target` each ramp. */
  current: number;
  /** Speed the current ramp eases toward. */
  target: number;
  /** Seconds left in the current ramp. */
  rampLeftS: number;
}

/** Random erratic target within the configured F1 band (§2). */
function nextErraticTarget(): number {
  const { erraticMinRadPerS, erraticMaxRadPerS } = BOSS_CONFIG.core;
  return erraticMinRadPerS + Math.random() * (erraticMaxRadPerS - erraticMinRadPerS);
}

export interface BossMolochProps {
  /** Arena center (ring plane origin; the core hangs above it). */
  position?: Vec3;
  /** Core suspension height above `position` (m, default 7 — center of the Ø12 sphere). */
  coreHeight?: number;
  /** false → rings hold still (F3 Armonía Cero alignment / tests). */
  spinning?: boolean;
  /** Extra dressing INSIDE the fixed body (none for the graybox). */
  children?: ReactNode;
}

export function BossMoloch({
  position = [0, 0, 0],
  coreHeight = 7,
  spinning = true,
  children,
}: BossMolochProps) {
  const coreRef = useRef<Group>(null);
  const coreSpin = useRef<CoreSpinState>({ current: 0, target: 0, rampLeftS: 0 });

  useFrame(() => {
    // Issue #187: consume the SIMULATION clock (RF-137), not the raw R3F
    // delta — attack timers, phase clocks and Phase 2 reflector windows
    // must freeze while the Pause menu / Keymap overlay is open. `dt` is 0
    // while paused (and clamped to 0.1 s on tab refocus).
    const dt = getGameDelta();
    if (dt === 0) return;
    const boss = useBossStore.getState();

    // Drive the boss state machine (phase clock + attack timers). Attacks
    // subscribe to `boss:attack-fired` (HeatWave + steam vents in the level).
    boss.tick(dt);

    // Core erratic rotation (visual only, SPEC 08 §6 rule 2): in phase 1
    // re-roll the ramp target every `erraticRampS`; later phases hold the
    // slow "opened" speed (apertura: rotation brakes to 0.1 rad/s).
    const spin = coreSpin.current;
    const erratic = boss.phase === 'phase-1';
    if (spinning && erratic) {
      if (spin.rampLeftS <= 0) {
        spin.target = nextErraticTarget();
        spin.rampLeftS = BOSS_CONFIG.core.erraticRampS;
      }
      spin.rampLeftS -= dt;
    } else {
      // Apertura (§2) / parked: rotation brakes to the slow opened threshold.
      spin.target = BOSS_CONFIG.core.openedRadPerS;
    }
    // Linear ease toward the ramp target at the full-band ramp rate.
    const easeRate =
      (BOSS_CONFIG.core.erraticMaxRadPerS - BOSS_CONFIG.core.erraticMinRadPerS) /
      BOSS_CONFIG.core.erraticRampS;
    const gap = spin.target - spin.current;
    const step = Math.sign(gap) * Math.min(Math.abs(gap), easeRate * dt);
    spin.current += step;
    if (coreRef.current) coreRef.current.rotation.y += spin.current * dt;
  });

  return (
    // Fixed body (RF-131): the boss CORE visuals never collide. The rings
    // are NOT children of this body — each mounts its own RingWalkway
    // kinematic carrier (annular collision + angular carry, SPEC 08 §6),
    // positioned in world space so the walkable bands align with the
    // graybox arena radii.
    <BaseActor id="boss.moloch" kind="scenery" dynamic={false} position={position}>
      {/* Core — suspended armillary sphere (Ø12, local origin at center). */}
      <group position={[0, coreHeight, 0]}>
        <group ref={coreRef}>
          <BlenderAsset asset="boss.moloch.core" />
        </group>
      </group>
      {children}
    </BaseActor>
  );
}

/**
 * The 4 walkable ring carriers (mounted NEXT to the boss body by the level:
 * world-space kinematic bodies, one per `BOSS_CONFIG.rings` entry). Kept as
 * a sibling composition so `BossMoloch`'s fixed body stays purely visual.
 * `spinning: false` (F3 Armonía Cero) parks the carriers and the core alike.
 */
export function BossMolochRings({ spinning = true }: { spinning?: boolean }) {
  return (
    <>
      {BOSS_CONFIG.rings.map((ring, index) => (
        <RingWalkway
          key={ring.id}
          id={`boss.carrier.${ring.id}`}
          origin={[0, 0, 0]} // deck top = thickness/2 = 0.3 (matches the ENM-05 ring assets)
          innerRadiusM={ring.innerRadiusM}
          outerRadiusM={ring.outerRadiusM}
          angularSpeedRadPerS={ring.speedRadPerS}
          active={spinning}
        >
          <BlenderAsset asset={RING_ASSETS[index]} />
        </RingWalkway>
      ))}
    </>
  );
}
