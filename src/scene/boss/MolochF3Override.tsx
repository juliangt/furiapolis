import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { BOSS_CONFIG } from '@/core/config';
import { gameEvents } from '@/core/events';
import { getGameDelta } from '@/core/time';
import { useBossStore } from '@/core/store';
import { isF3OverrideActive } from '@/core/systems/bossPhases';
import {
  approachValue,
  f3FlashAmount,
  f3FlashColorForBeat,
} from '@/core/systems/bossPhases';
import { MolochF3Effect } from './MolochF3Effect';

/**
 * F3 expressionist post-process override driver (SPEC 08 §4 "escena en
 * expresionismo puro: B/N de alto contraste con destellos rojos y dorados" —
 * E16 part 6, issue #17).
 *
 * REUSE of the issue-#5 override machinery: a custom `postprocessing` Effect
 * (`MolochF3Effect`, sibling of `SchematicOutlineEffect`) mounted as a
 * primitive INSIDE the shared EffectComposer in `PostFX`, with an
 * imperative per-frame uniform driver (the `HarmonyFeedbackDriver`
 * pattern). Fully unmounted — zero GPU cost — whenever the gate is off.
 *
 * GATE (SPEC 08 §4: "override de post-proceso propio de la fase"): active
 * ONLY during boss phase 3 and latched OFF on defeat (Armonía Cero returns
 * the color). The gate is the pure `isF3OverrideActive` rule, read per frame
 * from the `bossStore` snapshot via `getState()` (the boss-entity pattern —
 * no subscription, no re-render). Phase exit and `resetForAttempt` both flip
 * the gate, ramping the override back out over `transitionS`.
 *
 * DESTELLOS: each `heartbeat` `boss:attack-fired` firing (the 6 s F3 beat,
 * `boss.config`) starts one flash that decays over `flashDecayS`; the accent
 * alternates RED / GOLD per beat (`f3FlashColorForBeat`).
 *
 * MOUNT LIFECYCLE: the effect mounts as soon as the gate turns on and stays
 * mounted until the mix ramp has fully faded back out (so phase exit and
 * defeat get the same graceful 1.2 s fade instead of a hard cut), then
 * unmounts for zero cost. The mount flip is a one-shot composer rebuild —
 * the documented cost of the vision NormalPass toggle, not a per-frame one.
 *
 * Frame rules (AGENTS.md #1): ramp/flash state in refs, uniforms mutated per
 * frame, React state only for the mount gate (flips once per phase
 * transition).
 */

const CFG = BOSS_CONFIG.f3Override;
const FLASH_COLORS: Record<'red' | 'gold', string> = {
  red: CFG.redHex,
  gold: CFG.goldHex,
};

export function MolochF3Override() {
  // Mount gate: mounted from the first gate-on frame until the fade-out has
  // fully returned to zero. The flip is ONE-SHOT per phase transition — it is
  // decided in the frame loop below (against the store snapshot, the same
  // getState() pattern every boss entity uses) and never per frame, so
  // AGENTS.md rule 1 (no per-frame re-renders) holds.
  const [mounted, setMounted] = useState(false);

  const effect = useMemo(
    () => new MolochF3Effect({ contrast: CFG.contrast, blackFloor: CFG.blackFloor }),
    [],
  );
  useEffect(() => () => effect.dispose(), [effect]);

  // Frame-mutable state refs (AGENTS.md #1); the mounted mirror is synced
  // after each commit (ref write, not setState).
  const mountedRef = useRef(mounted);
  const mixRef = useRef(0);
  const flashRef = useRef({ remainingS: 0, beatIndex: 0 });

  useEffect(() => {
    mountedRef.current = mounted;
  }, [mounted]);

  // Heartbeat destello: one decaying flash per F3 beat, red/gold alternating.
  useEffect(() => {
    return gameEvents.on('boss:attack-fired', ({ timerId, phase }) => {
      if (timerId !== 'heartbeat' || phase !== 'phase-3') return;
      flashRef.current.remainingS = CFG.flashDecayS;
      flashRef.current.beatIndex += 1;
    });
  }, []);

  useFrame(() => {
    const delta = getGameDelta();

    // Gate from the store snapshot (never a subscription — no re-render).
    const { phase, defeated } = useBossStore.getState();
    const gateOn = isF3OverrideActive(phase, defeated);

    // One-shot mount when the gate turns on (covers PostFX mounting while
    // the fight is ALREADY in phase 3 — level switch / hot reload).
    if (gateOn && !mountedRef.current) setMounted(true);

    // B/W ramp on the GAME clock (RF-137: freezes while paused, same as the
    // vision mix ramp); reversible mid-ramp (retry re-entry mid-fade works).
    const step = delta / CFG.transitionS;
    mixRef.current = approachValue(mixRef.current, gateOn ? 1 : 0, step);

    // Flash envelope decay (also on the game clock — a paused beat holds).
    const flash = flashRef.current;
    if (flash.remainingS > 0) flash.remainingS = Math.max(0, flash.remainingS - delta);

    effect.setMix(mixRef.current);
    effect.setFlash(f3FlashAmount(flash.remainingS, CFG));
    effect.setFlashColor(FLASH_COLORS[f3FlashColorForBeat(flash.beatIndex)]);

    // Fully faded out and gate off → unmount (zero composer cost until the
    // next phase-3 entry). One-shot flip, not a per-frame setState.
    if (mountedRef.current && !gateOn && mixRef.current === 0) {
      setMounted(false);
    }
  });

  if (!mounted) return null;
  return <primitive object={effect} dispose={null} />;
}
