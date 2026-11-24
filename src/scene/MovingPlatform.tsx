import { useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { KinematicCarrier } from '@/entities/KinematicCarrier';
import { getFrequencyNode } from '@/entities/frequencyNodeRuntime';

/**
 * Reusable cinematic moving platform (SPEC 02 §2: scene component, not an
 * actor; E11 N3 / issue #12 part 1). A thin, CONFIG-DRIVEN wrapper over the
 * `KinematicCarrier` entity (RF-134): the entity keeps owning the body, the
 * eased/rotor cycle and the SPEC 13 §5 carry contract (no sliding, jump
 * velocity inheritance, highest-deck-wins overlap) — this component adds
 * only the level-facing configuration layer:
 *
 * - DECLARATIVE CYCLE: `linear` (A↔B on one world axis — barquilla del
 *   transbordador), `rotor` (spinning deck about its center — grúa pórtico)
 *   or `ring` (deck riding a circle at `radius`, orientation kept —
 *   contenedor suspendido on a curved rail).
 * - FREQUENCY GOVERNANCE (RF-016, SPEC 03 §6): with `frequency` configured,
 *   the receiver's `currentEffect` (the same delivery path every puzzle
 *   receiver uses — `InjectSystem` writes it, puzzles read the runtime)
 *   slows the cycle to `slowSpeedScale` (0 = full stop) while an injection
 *   is in effect; without one the platform runs at full speed.
 * - GATING / EDGES: `active` parks the platform (puzzle logic owns when);
 *   `onArrive` is forwarded for one-way rides. All motion, carrying and
 *   telemetry stay inside the carrier entity.
 *
 * Governance plumbing note (rule 1): the factor lives in a frame-mutable
 * ref the carrier reads inside its own tick — effect transitions are rare
 * (one per injection), but a React state mirror re-rendered SECONDS late
 * under the running frame loop, so refs are the contract for frame data.
 *
 * La Balanza scaling (SPEC 05 §4.2) is applied by LEVEL code to the speeds
 * before building the config, exactly as the level-01/02 puzzles do — this
 * component stays balance-agnostic.
 */

/** Cycle geometry/motion of a moving platform (units: m, s, rad). */
export interface MovingPlatformConfig {
  /** Stable carrier id (telemetry + ride-offer diagnostics). */
  id: string;
  /** `linear`: ping-pong on `axis`; `rotor`: spinning deck; `ring`: circle. */
  mode: 'linear' | 'rotor' | 'ring';
  /** Linear: drive axis. Rotor/ring ignore it. */
  axis?: 'x' | 'y' | 'z';
  /**
   * Linear: deck center at extreme A. Rotor: disc center. Ring: orbit axis
   * XZ; the Y component is the deck center height.
   */
  origin: [number, number, number];
  /** Linear only: deck center at extreme B. */
  target?: [number, number, number];
  /**
   * Deck size [w, h, d]. Rotor: size[0] is the disc DIAMETER, size[1] its
   * thickness. Ring: box riding the circle (orientation kept).
   */
  size: [number, number, number];
  /** Linear: cruise speed m/s, ease accel m/s², dwell seconds at extremes. */
  cruiseSpeed?: number;
  accel?: number;
  dwellS?: number;
  /** Linear: initial travel direction (1 = toward `target`). */
  initialDirection?: 1 | -1;
  /** Rotor/ring: signed angular speed rad/s and start angle. */
  angularSpeed?: number;
  startAngle?: number;
  /** Ring only: orbit radius in meters (> 0). */
  radius?: number;
  /** XZ boarding margin ([x, z], defaults per SPEC 13 §5). */
  rideMarginXZ?: [number, number];
  /** Carry band height above the deck top, meters (default 1.2). */
  rideBandAbove?: number;
  /** Deck color (graybox visual). */
  color?: string;
  /** Gate: false = parked at its mount pose (cycle + carry frozen). */
  active?: boolean;
  /** Fired once when a linear cycle snaps to an extreme (one-way rides). */
  onArrive?: (extreme: 'origin' | 'target') => void;
  /**
   * Rotor/ring mirror (PUZ-03-B crane alignment): invoked each tick with the
   * live spin angle (rad). Read-only.
   */
  onOrbitTick?: (angleRad: number) => void;
}

/** Frequency governance binding (RF-016): receiver effect slows the cycle. */
export interface MovingPlatformFrequency {
  /** Receiver whose `currentEffect` governs the platform speed. */
  receiverId: string;
  /**
   * Speed factor while an injection effect is in effect on the receiver
   * (0 = full stop, 0.3 = 30 % speed…). Without an effect the platform
   * runs at full speed.
   */
  slowSpeedScale: number;
}

export interface MovingPlatformProps {
  config: MovingPlatformConfig;
  frequency?: MovingPlatformFrequency;
  /**
   * Optional visual mounted INSIDE the carrier's moving group (PUZ-05-C: the
   * prop.n5.tram cabin rides its own carrier — prop.n1.funicular convention:
   * the mesh is walk-through visual, the carrier deck is the collision).
   */
  children?: ReactNode;
}

export function MovingPlatform({ config, frequency, children }: MovingPlatformProps) {
  // Governance factor (frame-mutable, rule 1): mutated only when the
  // receiver's effect presence changes — an injection event, never a
  // per-frame occurrence. The carrier reads `.current` inside its own tick,
  // so a factor flip applies the very next frame with NO React re-render.
  const scaleRef = useRef(1);

  useFrame(() => {
    if (!frequency) return;
    const governed = !!getFrequencyNode(frequency.receiverId)?.currentEffect;
    const next = governed ? frequency.slowSpeedScale : 1;
    if (scaleRef.current !== next) {
      scaleRef.current = next;
      writeGovernance(config.id, next);
    }
  });

  return (
    <KinematicCarrier
      id={config.id}
      axis={config.mode === 'linear' ? (config.axis ?? 'x') : 'orbit'}
      origin={config.origin}
      target={config.target ?? config.origin}
      size={config.size}
      cruiseSpeed={config.cruiseSpeed}
      accel={config.accel}
      dwellS={config.dwellS}
      initialDirection={config.initialDirection}
      orbitAngularSpeed={config.angularSpeed}
      orbitStartAngle={config.startAngle}
      orbitRadius={config.mode === 'ring' ? (config.radius ?? 0) : 0}
      governanceRef={frequency ? scaleRef : undefined}
      rideMarginXZ={config.rideMarginXZ}
      rideBandAbove={config.rideBandAbove}
      color={config.color}
      active={config.active}
      onArrive={config.onArrive}
      onOrbitTick={config.onOrbitTick}
    >
      {children}
    </KinematicCarrier>
  );
}

/** Dev-only governance telemetry for headless verification (read via the
    sandbox room's `__platforms()` bridge). */
function writeGovernance(id: string, scale: number): void {
  if (!import.meta.env.DEV) return;
  const bridge = globalThis as unknown as Record<string, unknown>;
  const registry = (bridge.__platformGovernance ??= {}) as Record<string, unknown>;
  registry[id] = scale;
}
