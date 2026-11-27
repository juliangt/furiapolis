import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Mesh, MeshStandardMaterial } from 'three';
import { BOSS_CONFIG, JUMP_CONFIG } from '@/core/config';
import { gameEvents } from '@/core/events';
import { getGameDelta } from '@/core/time';
import { useBossStore, useToolStore } from '@/core/store';
import {
  creditPhase3Absorb,
  creditPhase3Invert,
  phase3UpwardImpulseMps2,
  initialPhase3Sequence,
  isPhase3AbsorbWindowOpen,
  isPhase3BacklashActive,
  isPhase3PulseActive,
  resetPhase3BeatTimers,
  resolvePhase3Projection,
  startPhase3Backlash,
  startPhase3Beat,
  tickPhase3BeatTimers,
  type Phase3BeatTimers,
  type Phase3SequenceState,
} from '@/core/systems/bossPhase3';
import {
  createHeatWave,
  heatWaveBandHalfWidth,
  isHeatWaveHit,
  tickHeatWave,
  type HeatWaveConfig,
  type HeatWaveState,
} from '@/core/systems/heatWave';
import {
  registerGravityZone,
  setGravityZoneEnabled,
  type GravityZoneDef,
} from '@/core/systems/gravityZones';
import { setEmitterActive } from './frequencyNodeRuntime';
import { FrequencyNode } from './FrequencyNode';
import { InteractiveNode } from './InteractiveNode';
import {
  registerDamageVolume,
  setDamageVolumeInside,
  unregisterDamageVolume,
} from './damageVolumeRuntime';
import { playerRuntime } from './playerRuntime';

/**
 * BOSS Phase-3 "El Pulso de Diez Horas" beat composition (RF-072 / RF-073,
 * SPEC 08 §4 — E16 part 5, issue #17). Mounted ONCE by the level; renders
 * only while `bossStore.phase === 'phase-3'` (reactive select — flips on a
 * phase change, never per frame). All tunables live in `BOSS_CONFIG.phase3`;
 * the pure beat/sequence rules live in `core/systems/bossPhase3.ts`.
 *
 * - HEARTBEAT PULSE (RF-072): each `heartbeat` `boss:attack-fired` firing
 *   opens, for 3 s, an ARENA-WIDE low-gravity zone registered into the E15
 *   gravity-zone registry (full reuse: `core/systems/gravityZones.ts`
 *   resolution + the Player probe — no new physics machinery) PLUS the
 *   SPEC 08 §6 rule-6 upward impulse (`upwardImpulseScale` × gravity,
 *   soft-capped) published through `playerRuntime.upwardImpulseMps2` — the
 *   float toward the Heart reads without ceiling gravity (issue #132: F3
 *   never requires walking on the ceiling).
 * - ABSORB WINDOW: the Heart's chaotic emitter (WHITE, out-of-band 133 Hz
 *   — SPEC 03 §1.2 special sample) is only ACTIVE for 2 s after each beat
 *   (`setEmitterActive`); the standard AbsorbSystem already refuses
 *   inactive emitters (§7 case 1), so the window is enforced for free.
 * - VICTORY SEQUENCE (RF-073): absorb the chaotic sample → invert its
 *   phase AT the central Calibration Station (the invert toggle inside the
 *   station radius is what credits the step) → project (inject) into the
 *   Heart receptor (`acceptsSpecial` — the only node in the game that takes
 *   a white sample). Full order + phase −1 → Armonía Cero:
 *   `bossStore.markDefeated()` + `boss:defeated` on the bus.
 * - VISUAL MARKS, NO TEXT (RF-073 readability / SPEC 08 §7.3): three
 *   geometric glyphs float above the Station in sequence order — inward
 *   arrows (absorb), up/down flip arrows (invert), outward burst (project).
 *   Pending glyphs are dim gray, the CURRENT one glows white (the absorb
 *   glyph additionally flares while a beat window is open, tying the marks
 *   to the heartbeat), completed ones settle GOLD. A trial player reads the
 *   order by watching which glyph is lit.
 * - BACKLASH (§4 "inyectar sin invertir → contragolpe"): a projection that
 *   arrives without the credited order (or with the uninverted sample)
 *   spawns a MASSIVE heat wave (the F1 wave family, 30 per contact —
 *   legible and non-lethal, §6 rule 5 jump window respected) plus 2 s of
 *   extra inverted gravity, and resets the sequence to step 0.
 *
 * Frame rules (AGENTS.md #1): beat timers, sequence and wave live in refs
 * shared with child components; meshes/materials are mutated per frame; no
 * React state in the loop. Retries (RF-074): `bossStore.resetForAttempt`
 * re-enters phase-3 and the conductor bumps a remount key, re-arming the
 * beat from zero.
 */

const CFG = BOSS_CONFIG.phase3;
const HEART = CFG.heart;
const PULSE = CFG.pulse;

/** Plan-view distance from the player to the station mark column. */
function distToStationXZ(x: number, z: number): number {
  const [sx, , sz] = CFG.station.positionM;
  return Math.hypot(x - sx, z - sz);
}

// ---------------------------------------------------------------------------
// Gravity zones — E15 registry reuse (pulse + backlash, disabled at mount)
// ---------------------------------------------------------------------------

const PULSE_ZONE_ID = 'boss.phase3-pulse';
const BACKLASH_ZONE_ID = 'boss.phase3-backlash';

/** Registers the arena-wide beat zones; containment is a cylinder probe. */
function Phase3GravityZones() {
  useEffect(() => {
    const { radiusM, baseYM, heightM } = CFG.pulseZone;
    const contains = (p: { x: number; y: number; z: number }): boolean =>
      Math.hypot(p.x, p.z) <= radiusM && p.y >= baseYM && p.y <= baseYM + heightM;
    // NOT sign-inverted (issue #132 — SPEC 08 §6 rule 6: F3 never requires
    // ceiling walking): the zones hold 0.3× while the conductor publishes
    // the rule-6 upward impulse via playerRuntime.upwardImpulseMps2.
    const pulseDef: GravityZoneDef = {
      id: PULSE_ZONE_ID,
      scale: CFG.pulseZone.scale,
      priority: CFG.pulseZone.priority,
      inverted: false,
      enabled: false,
    };
    const backlashDef: GravityZoneDef = {
      id: BACKLASH_ZONE_ID,
      scale: CFG.pulseZone.scale,
      priority: CFG.pulseZone.backlashPriority, // outranks the beat pulse
      inverted: false,
      enabled: false,
    };
    const unregisterPulse = registerGravityZone({ def: pulseDef, contains });
    const unregisterBacklash = registerGravityZone({ def: backlashDef, contains });
    return () => {
      unregisterPulse();
      unregisterBacklash();
      // Never leak an enabled zone past the phase (retry remount safety).
      setGravityZoneEnabled(PULSE_ZONE_ID, false);
      setGravityZoneEnabled(BACKLASH_ZONE_ID, false);
    };
  }, []);
  return null;
}

// ---------------------------------------------------------------------------
// Heartbeat core visual — white pulsating shell on the suspended core
// ---------------------------------------------------------------------------

function HeartbeatCore({ timersRef }: { timersRef: MutableRefObject<Phase3BeatTimers> }) {
  const shellRef = useRef<Mesh>(null);
  const materialRef = useRef<MeshStandardMaterial>(null);
  // Game-clock accumulator for the beat rhythm (RF-137: freezes paused).
  const beatPhaseRef = useRef(0);

  useFrame(() => {
    const delta = getGameDelta();
    beatPhaseRef.current += delta;
    const shell = shellRef.current;
    if (!shell) return;
    const active = isPhase3PulseActive(timersRef.current);
    // §4: the Heart "latea como un corazón gigante" — a 1.2 m pulsation on
    // the Ø12 core while the pulse zone is open; a faint idle breathing
    // otherwise so the Heart reads as the beat source before the first hit.
    const amp = active ? HEART.pulseScaleAmplitude : HEART.pulseScaleAmplitude * 0.15;
    const rhythm =
      0.5 + 0.5 * Math.sin((beatPhaseRef.current * 2 * Math.PI) / (active ? 0.9 : 3));
    shell.scale.setScalar(1 + amp * rhythm);
    if (materialRef.current) {
      materialRef.current.emissiveIntensity = active ? 1.4 + rhythm : 0.3 + rhythm * 0.2;
    }
  });

  return (
    <InteractiveNode id="boss.heartbeat-shell" position={[0, HEART.coreHeightM, 0]}>
      <mesh ref={shellRef}>
        <sphereGeometry args={[6, 32, 24]} />
        <meshStandardMaterial
          ref={materialRef}
          color="#f5f2ea"
          emissive="#ffffff"
          emissiveIntensity={0.3}
          transparent
          opacity={0.18}
          depthWrite={false}
        />
      </mesh>
    </InteractiveNode>
  );
}

// ---------------------------------------------------------------------------
// Heart nodes — chaotic white emitter (window-gated) + victory receptor
// ---------------------------------------------------------------------------

function HeartNodes() {
  return (
    <>
      {/* Chaotic frequency emitter (§4 "muestra blanca, fuera de banda"):
          bands [] → the special-sample WHITE; active ONLY during the 2 s
          window (the conductor flips `setEmitterActive` — AbsorbSystem's
          §7 case 1 validation enforces the window for free). */}
      <FrequencyNode
        id={HEART.emitterId}
        kind="emitter"
        bands={[]}
        hz={HEART.chaoticHz}
        range={HEART.emitterRangeM}
        position={[0, HEART.emitterHeightM, 0]}
      />
      {/* Victory receptor (RF-072 ④ "proyectar de vuelta al Corazón"): the
          ONLY `acceptsSpecial` node — a white sample injects here; the
          conductor resolves the sequence outcome off the accepted event. */}
      <FrequencyNode
        id={HEART.receptorId}
        kind="receiver"
        bands={[]}
        acceptsSpecial
        range={HEART.receptorRangeM}
        position={[0, HEART.receptorHeightM, 0]}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Station marks — the 3 taught steps as geometric glyphs (RF-073)
// ---------------------------------------------------------------------------

/** Glyph emissive states: pending dim / current white / done gold. */
const MARK_PENDING = 0.12;
const MARK_ACTIVE = 1.5;
const MARK_DONE = 0.9;
const GOLD = '#d9a441';

/** Shared prop: slot-keyed material ref factory (remount-safe setters). */
interface GlyphProps {
  materialRefFor: (slot: number) => (node: MeshStandardMaterial | null) => void;
}

const MARK_MAT = {
  color: '#f5f2ea',
  emissive: '#ffffff',
  emissiveIntensity: MARK_PENDING,
} as const;

/** Inward-arrow glyph (absorb): 4 cones pointing at the ring center. */
function InwardGlyph({ materialRefFor }: GlyphProps) {
  return (
    <>
      {[0, 90, 180, 270].map((deg, slot) => (
        <mesh
          key={deg}
          rotation={[0, (deg * Math.PI) / 180, Math.PI / 2]}
          position={[0.3, 0, 0]}
        >
          <coneGeometry args={[0.07, 0.22, 8]} />
          <meshStandardMaterial ref={materialRefFor(slot)} {...MARK_MAT} />
        </mesh>
      ))}
    </>
  );
}

/** Flip glyph (invert): opposed up/down cones. */
function FlipGlyph({ materialRefFor }: GlyphProps) {
  return (
    <>
      <mesh position={[0, 0.17, 0]}>
        <coneGeometry args={[0.08, 0.26, 8]} />
        <meshStandardMaterial ref={materialRefFor(0)} {...MARK_MAT} />
      </mesh>
      <mesh rotation={[Math.PI, 0, 0]} position={[0, -0.17, 0]}>
        <coneGeometry args={[0.08, 0.26, 8]} />
        <meshStandardMaterial ref={materialRefFor(1)} {...MARK_MAT} />
      </mesh>
    </>
  );
}

/** Outward-burst glyph (project): 4 cones radiating from the ring center. */
function OutwardGlyph({ materialRefFor }: GlyphProps) {
  return (
    <>
      {[0, 90, 180, 270].map((deg, slot) => (
        <mesh
          key={deg}
          rotation={[0, (deg * Math.PI) / 180, -Math.PI / 2]}
          position={[0.32, 0, 0]}
        >
          <coneGeometry args={[0.07, 0.22, 8]} />
          <meshStandardMaterial ref={materialRefFor(slot)} {...MARK_MAT} />
        </mesh>
      ))}
    </>
  );
}

/**
 * The three sequence glyphs floating in a row above the Station. Per frame
 * each mark's materials (halo ring + glyph cones, registered via ref
 * callbacks — the HeatWave `materialRefs` pattern) mirror the sequence ref
 * (pending → current → done); the current absorb mark flares while the
 * chaotic window is open. Zero React state — pure material mutation
 * (AGENTS.md rule 1).
 */
function StationMarks({
  sequenceRef,
  timersRef,
}: {
  sequenceRef: MutableRefObject<Phase3SequenceState>;
  timersRef: MutableRefObject<Phase3BeatTimers>;
}) {
  // Materials per mark (halo + glyph cones), registered by index-keyed ref
  // callbacks (the HeatWave `materialRefs` pattern — remount-safe: a null
  // callback clears its slot; AGENTS.md rule 1, no per-frame React state).
  const ringMats = useRef<Array<Array<MeshStandardMaterial | null>>>([[], [], []]);
  const glyphMats = useRef<Array<Array<MeshStandardMaterial | null>>>([[], [], []]);

  const ringRef = (mark: number) => (node: MeshStandardMaterial | null) => {
    ringMats.current[mark][0] = node;
  };
  const glyphRef =
    (mark: number, slot: number) => (node: MeshStandardMaterial | null) => {
      glyphMats.current[mark][slot] = node;
    };

  useFrame((state) => {
    const stepIndex = sequenceRef.current.stepIndex;
    const windowOpen = isPhase3AbsorbWindowOpen(timersRef.current);
    const flare =
      windowOpen ? 0.6 + 0.9 * (0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 6)) : 0;
    for (let mark = 0; mark < 3; mark++) {
      let intensity: number;
      let emissive: string;
      if (mark < stepIndex) {
        intensity = MARK_DONE;
        emissive = GOLD;
      } else if (mark === stepIndex) {
        // The current mark flares on the heartbeat cadence (absorb step only
        // while the chaotic window is actually open — a legible "now" cue).
        intensity = MARK_ACTIVE + (mark === 0 ? flare : 0);
        emissive = '#ffffff';
      } else {
        intensity = MARK_PENDING;
        emissive = '#ffffff';
      }
      for (const mat of ringMats.current[mark]) {
        if (!mat) continue;
        mat.emissive.set(emissive);
        mat.emissiveIntensity = intensity;
      }
      for (const mat of glyphMats.current[mark]) {
        if (!mat) continue;
        mat.emissive.set(emissive);
        mat.emissiveIntensity = intensity + 0.3;
      }
    }
  });

  const [mx, my, mz] = CFG.station.positionM;
  const glyphs: Array<{ key: string; node: ReactNode; dx: number }> = [
    { key: 'absorb', node: <InwardGlyph materialRefFor={(s) => glyphRef(0, s)} />, dx: -1.4 },
    { key: 'invert', node: <FlipGlyph materialRefFor={(s) => glyphRef(1, s)} />, dx: 0 },
    { key: 'project', node: <OutwardGlyph materialRefFor={(s) => glyphRef(2, s)} />, dx: 1.4 },
  ];

  return (
    <group position={[mx, my + CFG.station.marksHeightM, mz]}>
      {/* The three glyphs in taught order, left → right (−X → +X local). */}
      {glyphs.map((mark, i) => (
        <group key={mark.key} position={[mark.dx, 0, 0]}>
          {/* Halo ring framing the glyph. */}
          <mesh rotation-x={-Math.PI / 2}>
            <torusGeometry args={[0.55, 0.035, 8, 32]} />
            <meshStandardMaterial
              ref={ringRef(i)}
              color="#f5f2ea"
              emissive="#ffffff"
              emissiveIntensity={MARK_PENDING}
            />
          </mesh>
          {mark.node}
        </group>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// Backlash wave — the massive punishment wave (F1 heat-wave family)
// ---------------------------------------------------------------------------

const BACKLASH_WAVE: HeatWaveConfig = CFG.backlash.wave;
const BACKLASH_DECK_Y = 0.3;

/** Expanding punishment ring + its damage registry slot (`heat-wave` 30). */
function BacklashWave({ waveRef }: { waveRef: MutableRefObject<HeatWaveState> }) {
  const meshRef = useRef<Mesh>(null);
  const materialRef = useRef<MeshStandardMaterial>(null);

  useEffect(() => {
    registerDamageVolume('boss.backlash', 'heat-wave');
    return () => unregisterDamageVolume('boss.backlash');
  }, []);

  useFrame(() => {
    const wave = waveRef.current;
    tickHeatWave(wave, BACKLASH_WAVE, getGameDelta());

    const mesh = meshRef.current;
    const visible = !wave.finished && wave.radiusM > BACKLASH_WAVE.startRadiusM;
    if (mesh) {
      mesh.visible = visible;
      if (visible) {
        const half = heatWaveBandHalfWidth(BACKLASH_WAVE);
        mesh.scale.set(wave.radiusM, wave.radiusM, half);
        if (materialRef.current) {
          // Red-gold flash per the §4 expressionist accent palette.
          materialRef.current.opacity =
            0.55 * Math.min(1, (BACKLASH_WAVE.maxRadiusM - wave.radiusM) / 4 + 0.3);
        }
      }
    }

    const p = playerRuntime.position;
    const hit =
      !wave.finished &&
      isHeatWaveHit(wave, BACKLASH_WAVE, Math.hypot(p.x, p.z), p.y - BACKLASH_DECK_Y);
    setDamageVolumeInside('boss.backlash', hit);
  });

  return (
    <InteractiveNode id="boss.backlash-wave" position={[0, BACKLASH_DECK_Y, 0]}>
      <mesh ref={meshRef} rotation-x={-Math.PI / 2} visible={false}>
        <torusGeometry args={[1, 1, 8, 96]} />
        <meshStandardMaterial
          ref={materialRef}
          color="#ff3d2e"
          emissive="#d9a441"
          emissiveIntensity={2}
          transparent
          opacity={0.55}
          depthWrite={false}
        />
      </mesh>
    </InteractiveNode>
  );
}

// ---------------------------------------------------------------------------
// Conductor — beat windows + sequence resolution (the whole beat's brain)
// ---------------------------------------------------------------------------

function Phase3Conductor({
  timersRef,
  sequenceRef,
  waveRef,
}: {
  timersRef: MutableRefObject<Phase3BeatTimers>;
  sequenceRef: MutableRefObject<Phase3SequenceState>;
  waveRef: MutableRefObject<HeatWaveState>;
}) {
  // Edge latches: only write the registry/emitter on state FLIPS (the
  // setters emit bus events — never spam them per frame).
  const pulseWasRef = useRef(false);
  const backlashWasRef = useRef(false);
  const windowWasRef = useRef(false);

  useEffect(() => {
    // Start with the punishment wave idle (a backlash spawns a fresh one).
    waveRef.current.finished = true;
  }, [waveRef]);

  useEffect(() => {
    // Heartbeat fired (the configured 6 s `heartbeat` timer, boss.config):
    // open the gravity pulse + the chaotic absorb window.
    const offBeat = gameEvents.on('boss:attack-fired', ({ timerId, phase }) => {
      if (timerId !== 'heartbeat' || phase !== 'phase-3') return;
      startPhase3Beat(timersRef.current, PULSE);
    });

    // Step ① absorb: the committed chaotic sample credits the sequence.
    const offAbsorbed = gameEvents.on('frequency:absorbed', ({ sourceId }) => {
      sequenceRef.current = creditPhase3Absorb(sequenceRef.current, {
        sourceId,
        expectedSourceId: HEART.emitterId,
      });
    });

    // Step ② invert: the Diapasón's Q toggle counts ONLY inside the
    // Station radius with the chaotic sample (RF-073: the Station marks
    // teach the place; the radius credits the step).
    const offInvert = gameEvents.on('tool:invert-toggled', ({ slotIndex, phase }) => {
      const slot = useToolStore.getState().slots[slotIndex];
      const p = playerRuntime.position;
      sequenceRef.current = creditPhase3Invert(sequenceRef.current, {
        atStation: distToStationXZ(p.x, p.z) <= CFG.station.invertRadiusM,
        sourceId: slot.kind === 'filled' ? slot.sample.sourceId : '',
        phase,
        expectedSourceId: HEART.emitterId,
      });
    });

    // Step ③ project: an accepted injection into the Heart receptor resolves
    // the sequence — VICTORY (Armonía Cero) or the BACKLASH contragolpe.
    const offInjected = gameEvents.on('frequency:injected', ({ nodeId, phase }) => {
      const tool = useToolStore.getState();
      const slot = tool.slots[tool.activeSlotIndex];
      const result = resolvePhase3Projection(sequenceRef.current, {
        sourceId: slot.kind === 'filled' ? slot.sample.sourceId : '',
        phase,
        receptorId: nodeId,
        expectedReceptorId: HEART.receptorId,
        expectedSourceId: HEART.emitterId,
      });
      sequenceRef.current = result.state;
      if (result.outcome === 'victory') {
        // Armonía Cero (§4): desfase → 0, the boss state latches defeated
        // and `boss:defeated` fires for the finale/arena visuals.
        setEmitterActive(HEART.emitterId, false);
        useBossStore.getState().markDefeated();
      } else if (result.outcome === 'backlash') {
        // Contragolpe (§4): massive wave + extra inverted gravity — legible,
        // non-lethal; the sequence restarts at absorb.
        startPhase3Backlash(timersRef.current, PULSE.backlashGravityS);
        waveRef.current = createHeatWave(BACKLASH_WAVE);
      }
    });

    return () => {
      offBeat();
      offAbsorbed();
      offInvert();
      offInjected();
      // Never leak an open window / enabled zone / published impulse past
      // the phase.
      setEmitterActive(HEART.emitterId, false);
      setGravityZoneEnabled(PULSE_ZONE_ID, false);
      setGravityZoneEnabled(BACKLASH_ZONE_ID, false);
      playerRuntime.upwardImpulseMps2 = 0;
    };
  }, [sequenceRef, timersRef, waveRef]);

  useFrame(() => {
    const delta = getGameDelta();
    if (delta <= 0) return;
    const timers = timersRef.current;
    tickPhase3BeatTimers(timers, delta);

    // Flip-driven zone + emitter writes (registry setters emit bus events).
    const pulse = isPhase3PulseActive(timers);
    if (pulse !== pulseWasRef.current) {
      pulseWasRef.current = pulse;
      setGravityZoneEnabled(PULSE_ZONE_ID, pulse);
    }
    const backlash = isPhase3BacklashActive(timers);
    if (backlash !== backlashWasRef.current) {
      backlashWasRef.current = backlash;
      setGravityZoneEnabled(BACKLASH_ZONE_ID, backlash);
    }
    const open = isPhase3AbsorbWindowOpen(timers);
    if (open !== windowWasRef.current) {
      windowWasRef.current = open;
      setEmitterActive(HEART.emitterId, open);
    }

    // Rule-6 upward impulse (issue #132): published every frame (cheap pure
    // call, soft-ceiling gated) and cleared on cleanup/unmount below.
    playerRuntime.upwardImpulseMps2 = phase3UpwardImpulseMps2(
      pulse,
      playerRuntime.position.y,
      JUMP_CONFIG.gravity,
      {
        impulseScale: CFG.pulseZone.upwardImpulseScale,
        ceilingYM: CFG.pulseZone.upwardImpulseCeilingYM,
      },
    );
  });

  return null;
}

// ---------------------------------------------------------------------------
// Composition — the whole Phase-3 beat, remount-safe on retries
// ---------------------------------------------------------------------------

export function MolochPhase3() {
  // Shared mutable beat state FIRST (rules of hooks — the early return below
  // must sit after every hook). Refs — never React state (AGENTS.md #1).
  const timersRef = useRef<Phase3BeatTimers>(resetPhase3BeatTimers());
  const sequenceRef = useRef<Phase3SequenceState>(initialPhase3Sequence());
  const waveRef = useRef<HeatWaveState>(createHeatWave(BACKLASH_WAVE));

  // Reactive phase/defeat gates — flip only on a state change (never per
  // frame). Defeat unmounts the beat (the rings park via `boss:defeated`).
  const phase = useBossStore((s) => s.phase);
  const defeated = useBossStore((s) => s.defeated);

  // Retry remount (RF-074): resetForAttempt re-enters phase-3 — bump the key
  // so the sequence and beat re-arm from zero.
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    return gameEvents.on('boss:phase-changed', ({ previous, next }) => {
      if (previous === next && next === 'phase-3') setAttempt((n) => n + 1);
    });
  }, []);

  if (phase !== 'phase-3' || defeated) return null;

  return (
    <group key={attempt}>
      <Phase3GravityZones />
      <Phase3Conductor timersRef={timersRef} sequenceRef={sequenceRef} waveRef={waveRef} />
      <HeartbeatCore timersRef={timersRef} />
      <HeartNodes />
      <StationMarks sequenceRef={sequenceRef} timersRef={timersRef} />
      <BacklashWave waveRef={waveRef} />
    </group>
  );
}
