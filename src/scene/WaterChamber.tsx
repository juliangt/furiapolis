import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
  type RefObject,
} from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider } from '@react-three/rapier';
import type { RapierRigidBody } from '@react-three/rapier';
import type { Mesh, ShaderMaterial } from 'three';
import { WATER_CONFIG, VISION_CONFIG, WORLD_PALETTE, type Vec3 } from '@/core/config';
import { getGameDelta } from '@/core/time';
import {
  createWaterLevel,
  floatDeckCenterY,
  tickWaterLevel,
  type WaterChamberConfig,
  type WaterLevelState,
} from '@/core/systems/waterLevel';
import { registerWadeVolume } from '@/core/systems/wadeRegistry';
import { isRidingCarrier } from '@/core/systems/carrier';
import { getFrequencyNode } from '@/entities/frequencyNodeRuntime';
import { offerCarrierRide, playerRuntime } from '@/entities/playerRuntime';
import { BaseActor } from '@/entities/BaseActor';
import { makeWaterSurfaceMaterial } from './waterSurfaceMaterial';
import { wrapShaderTime } from './waterSurfaceMath';

/**
 * ===========================================================================
 * Water chamber family (E12 N4, issue #13 part 1 — SPEC 02 §2 "Floodgate"
 * slot, SPEC 09 §N4 water rule): a SEALED chamber whose water surface level
 * animates (rises/falls) driven by a pump receiver's injected effect
 * direction, floating rigid platforms on top of it.
 * ===========================================================================
 *
 * Composition (rules live in `core/systems/waterLevel.ts`, scene composes):
 *
 * - `<WaterChamber>`: owns the pure `WaterLevelState` in a frame-mutable
 *   ref (rule 1), ticks it with the GAME delta (RF-137) from the pump
 *   command derived from the receiver's `currentEffect` (the SAME accepted-
 *   injection write `InjectSystem` performs for every puzzle receiver —
 *   phase +1 fills, phase −1 drains, no effect = hold), and moves a
 *   lightweight procedural water surface (issue #197: dual-scrolling ripple
 *   `ShaderMaterial` + Fresnel tint + shore foam — still NO sim; SPEC 09 §N4:
 *   the water is a tool, never a hazard).
 * - `<FloatingPlatform>` (child): a rigid `kinematicPosition` buoy that
 *   FOLLOWS the chamber level at a fixed freeboard. It reuses the SPEC 13
 *   §5 carry contract verbatim (`isRidingCarrier` + `offerCarrierRide`):
 *   the rider gets the exact per-frame deck delta + deck velocity, so there
 *   is no sliding and no jump fling beyond the inheritance cap — the same
 *   machinery as `KinematicCarrier` vertical mode, but its target height is
 *   the WATER LEVEL instead of a fixed ping-pong cycle (a `KinematicCarrier`
 *   cycle runs between fixed extremes; a float must track an external,
 *   puzzle-driven height, hence this follower mode of the same family).
 *
 * Collision-tunneling safety (DoD 1): the level is RATE-LIMITED pure math
 * (`tickWaterLevel`), so the deck's per-frame delta is bounded by
 * `rate · dt` (e.g. 2 cm/frame at the default 1.2 m/s / 60 Hz) — far below
 * any tunneling threshold, and the ride delta moves the player EXACTLY as
 * far as the deck moved, so a standing rider can never be clipped through.
 *
 * Water rule (SPEC 09 §N4): water NEVER damages — this family emits no
 * damage/hazard of any kind, and deep tanks stay out of reach by geometry
 * (level data). Wade behavior (≤ 0.5 m sheets at 60 % speed) is a PLAYER
 * movement rule: each chamber registers its sheet in the wade registry
 * (`core/systems/wadeRegistry.ts`) and the Player probes it per frame.
 *
 * No per-frame React state anywhere: refs + three/Rapier mutations only.
 */

// ---------------------------------------------------------------------------
// Chamber ↔ floats binding (frame-mutable mirror, never React state)
// ---------------------------------------------------------------------------

/** Per-frame water mirror the floating platforms read. */
export interface WaterLevelMirror {
  /** Current surface level, world Y (m). */
  level: number;
  /** Signed surface velocity, m/s (+ rising, − draining, 0 holding). */
  velocity: number;
  /** Current pump sense (+1 fill, −1 drain, 0 hold). */
  pump: -1 | 0 | 1;
}

const WaterLevelContext = createContext<RefObject<WaterLevelMirror> | null>(null);

// ---------------------------------------------------------------------------
// WaterChamber
// ---------------------------------------------------------------------------

export interface WaterChamberProps {
  /** Stable chamber id (telemetry + diagnostics). */
  id: string;
  /** Chamber XZ center; the Y component is ignored (levels are absolute). */
  center: Vec3;
  /** Sheet extents [width, depth], meters. */
  size: [number, number];
  /** Surface Y when fully drained (chamber floor). */
  minLevel: number;
  /** Surface Y when completely full. */
  maxLevel: number;
  /** Surface Y at mount (clamped into the band). Default: `minLevel`. */
  startLevel?: number;
  /**
   * Pump rate magnitude m/s, fill AND drain (rate limit). Default:
   * `WATER_CONFIG.pumpRate`.
   */
  rate?: number;
  /**
   * Pump receiver id: while it holds a `currentEffect`, the effect's
   * `direction` (+1 default) drives fill/drain; without an effect the
   * level holds. Omit for an always-held chamber driven by dev bridges.
   */
  receiverId?: string;
  /** Water tint (default `WATER_CONFIG.surfaceColor`). */
  color?: string;
  /** Read-only per-frame mirror for puzzle logic / dressing. */
  onLevelTick?: (mirror: Readonly<WaterLevelMirror>) => void;
  /** Floating platforms (and any submerged dressing) bound to this level. */
  children?: ReactNode;
}

export function WaterChamber({
  id,
  center,
  size,
  minLevel,
  maxLevel,
  startLevel,
  rate = WATER_CONFIG.pumpRate,
  receiverId,
  color = WATER_CONFIG.surfaceColor,
  onLevelTick,
  children,
}: WaterChamberProps) {
  // Initial surface level (pure value — no ref access during render).
  const initialLevel = startLevel ?? minLevel;
  // Pure water state (frame-owned, rule 1).
  const waterRef = useRef<WaterLevelState>(
    createWaterLevel(
      { minLevel, maxLevel, rate } satisfies WaterChamberConfig,
      initialLevel,
    ),
  );
  // Signed mirror floats read each frame (same mutable object, no state).
  const mirrorRef = useRef<WaterLevelMirror>({
    level: initialLevel,
    velocity: 0,
    pump: 0,
  });
  const surfaceRef = useRef<Mesh>(null);
  /** Accumulated GAME seconds driving the ripple phase (RF-137). */
  const elapsedRef = useRef(0);
  // Procedural water shader (issue #197): dual-scrolling ripples + Fresnel
  // tint + shore foam. One material per chamber; disposed on unmount. The
  // frame writes go through the ref (render-product mutation is lint-banned;
  // ref content mutation is the rule-1 pattern).
  const surfaceMaterial = useMemo(
    () => makeWaterSurfaceMaterial(color),
    [color],
  );
  useEffect(() => () => surfaceMaterial.dispose(), [surfaceMaterial]);

  // Wade rule registration (SPEC 09 §N4 part 2): the sheet is wadeable
  // while its depth stays legal; the Player probes this volume every frame
  // (live surface getter — the mirror ref object is stable for the body's
  // lifetime, so the closure never goes stale).
  useEffect(
    () =>
      registerWadeVolume({
        id,
        centerX: center[0],
        centerZ: center[2],
        halfX: size[0] / 2,
        halfZ: size[1] / 2,
        floorY: minLevel,
        getSurfaceY: () => mirrorRef.current.level,
      }),
    [id, center, size, minLevel],
  );

  useFrame(() => {
    // Simulation delta (RF-137): the level freezes while paused/hidden.
    const delta = getGameDelta();
    // Pump command: the receiver's injected effect direction (phase +1
    // fills, phase −1 drains via InvertSystem); no effect = hold.
    const effect = receiverId ? getFrequencyNode(receiverId)?.currentEffect : undefined;
    const pump: -1 | 0 | 1 = effect ? (effect.direction ?? 1) : 0;

    tickWaterLevel(waterRef.current, { minLevel, maxLevel, rate }, delta, pump);
    const state = waterRef.current;
    const mirror = mirrorRef.current;
    mirror.level = state.level;
    mirror.pump = state.direction;
    mirror.velocity = state.direction * state.velocity;

    // Cheap visual: translate the surface to the level and advance the
    // ripple clock (uniform write — no React state, rule 1).
    if (surfaceRef.current) surfaceRef.current.position.y = state.level;
    elapsedRef.current += delta;
    // Uniform write via the mesh's material (rule-1 frame mutation; the
    // compiler-visible effect link would flag the useMemo binding).
    const surfaceMat = surfaceRef.current?.material as ShaderMaterial | undefined;
    const uTime = surfaceMat?.uniforms.uTime;
    if (uTime) uTime.value = wrapShaderTime(elapsedRef.current);

    onLevelTick?.(mirror);
    writeTelemetry(id, {
      level: +state.level.toFixed(3),
      velocity: +mirror.velocity.toFixed(3),
      pump,
    });
  });

  return (
    <WaterLevelContext.Provider value={mirrorRef}>
      {/* Procedural surface (rotated to XZ, Y driven per frame): ripples
          displaced in the vertex stage; segmented so the waves read. Tagged
          `excludeVision` — the schematic swap must not grab the ShaderMaterial
          (issue #197). */}
      <mesh
        ref={surfaceRef}
        position={[center[0], initialLevel, center[2]]}
        rotation-x={-Math.PI / 2}
        userData={{ [VISION_CONFIG.excludeTag]: true }}
      >
        <planeGeometry args={[size[0], size[1], 48, 48]} />
        <primitive object={surfaceMaterial} attach="material" />
      </mesh>
      {children}
    </WaterLevelContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// FloatingPlatform
// ---------------------------------------------------------------------------

export interface FloatingPlatformProps {
  /** Stable carrier id (ride diagnostics, telemetry). */
  id: string;
  /** XZ deck center; the Y component is ignored (the water drives it). */
  position: [number, number];
  /** Deck size [w, h, d], meters. */
  size: Vec3;
  /**
   * Deck TOP height ABOVE the surface, meters (freeboard — the deck stays
   * dry and walkable). Default `WATER_CONFIG.deckFreeboard`.
   */
  freeboard?: number;
  /** XZ boarding margin ([x, z], defaults per SPEC 13 §5). */
  rideMarginXZ?: [number, number];
  /** Carry band height above the deck top, meters (default 1.2). */
  rideBandAbove?: number;
  /** Deck color (graybox visual). */
  color?: string;
  /** Puzzle dressing mounted INSIDE the moving body (rides with the deck). */
  children?: ReactNode;
}

export function FloatingPlatform({
  id,
  position,
  size,
  freeboard = WATER_CONFIG.deckFreeboard,
  rideMarginXZ = [0.45, 0.35],
  rideBandAbove = 1.2,
  color = '#3d6f7f',
  children,
}: FloatingPlatformProps) {
  const chamberRef = useContext(WaterLevelContext);
  // Draft: how deep the deck CENTER rides below the surface for this
  // freeboard (center = surface − draft ⇒ top = surface + freeboard).
  const draft = size[1] / 2 - freeboard;
  // First-frame latch: the mount pose holds until the mirror delivers the
  // chamber level (no ref access during render; first tick snaps the deck).
  const mountedRef = useRef(false);
  const prevYRef = useRef(0);
  const bodyRef = useRef<RapierRigidBody | null>(null);

  useFrame(() => {
    const body = bodyRef.current;
    const mirror = chamberRef?.current;
    if (!body || !mirror) return;

    // Floatation: rigid kinematic buoy at the mapped height (pure math).
    const centerY = floatDeckCenterY(mirror.level, draft);
    // First tick: snap to the surface (delta suppressed — no phantom ride).
    const first = !mountedRef.current;
    mountedRef.current = true;
    const deltaY = first ? 0 : centerY - prevYRef.current;
    prevYRef.current = centerY;
    body.setNextKinematicTranslation({ x: position[0], y: centerY, z: position[1] });

    // Carry offer (SPEC 13 §5, same contract as KinematicCarrier): exact
    // per-frame delta + deck velocity while the capsule center is in the
    // band over the deck. Tunneling-safe by construction: the offered
    // delta equals the deck's own motion this frame.
    const topY = centerY + size[1] / 2;
    const riding = isRidingCarrier(
      // Live player snapshot (same probe the carriers use).
      playerRuntime.position,
      {
        centerX: position[0],
        centerZ: position[1],
        topY,
        halfX: size[0] / 2,
        halfZ: size[2] / 2,
        marginX: rideMarginXZ[0],
        marginZ: rideMarginXZ[1],
      },
      rideBandAbove,
    );
    if (riding && (deltaY !== 0 || mirror.velocity !== 0)) {
      offerCarrierRide({
        carrierId: id,
        deckY: topY,
        delta: { x: 0, y: deltaY, z: 0 },
        velocity: { x: 0, y: mirror.velocity, z: 0 },
      });
    }

    writeTelemetry(id, {
      y: +centerY.toFixed(3),
      vy: +mirror.velocity.toFixed(3),
      level: +mirror.level.toFixed(3),
    });
  });

  return (
    <BaseActor
      id={id}
      kind="actor"
      bodyType="kinematicPosition"
      // Mount at the drained pose; the first tick snaps to the live mirror.
      position={[position[0], -draft, position[1]]}
      // Body capture (no per-frame React work): the frame logic runs in the
      // useFrame above; BaseActor's onTick only hands us the resolved body.
      onTick={(body) => {
        bodyRef.current = body;
      }}
    >
      <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]} />
      {children ?? (
        <>
          <mesh castShadow receiveShadow>
            <boxGeometry args={size} />
            <meshStandardMaterial color={color} roughness={0.6} metalness={0.4} />
          </mesh>
          {/* Gold walk-surface strip (same deck language as carriers). */}
          <mesh position={[0, size[1] / 2 + 0.01, 0]} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[size[0] * 0.9, size[2] * 0.9]} />
            <meshBasicMaterial color={WORLD_PALETTE.accentGold} />
          </mesh>
        </>
      )}
    </BaseActor>
  );
}

// --- Small helpers -----------------------------------------------------------

/** Dev-only telemetry for headless/browser verification (`__waterChambers()`). */
function writeTelemetry(id: string, entry: Record<string, unknown>): void {
  if (!import.meta.env.DEV) return;
  const bridge = globalThis as unknown as Record<string, unknown>;
  const registry = (bridge.__waterChambers ??= {}) as Record<string, unknown>;
  registry[id] = entry;
}
