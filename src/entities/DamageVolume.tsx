import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CylinderGeometry, type Group, type Material, type Mesh, type MeshStandardMaterial } from 'three';
import { VISION_CONFIG } from '@/core/config';
import type { Vec3 } from '@/core/config';
import { gameEvents } from '@/core/events';
import { useHarmonyStore } from '@/core/store';
import { getGameDelta } from '@/core/time';
import { isHazardActive, type HazardCycleConfig } from '@/core/systems/hazardCycle';
import type { HarmonyDamageSourceId } from '@/core/config';
import { InteractiveNode } from './InteractiveNode';
import { playerRuntime } from './playerRuntime';
import { volumeContains, type VolumeShapeProps } from './volumeShape';
import {
  collectActiveDamageSources,
  registerDamageVolume,
  setDamageVolumeInside,
  unregisterDamageVolume,
} from './damageVolumeRuntime';
import { makeDesyncShellMaterial, makeSteamColumnMaterial } from './volumeVfxMaterials';

/**
 * Reusable damage volumes (E05 part 2 / E07c hazards v2, RF-133).
 *
 * Each volume is a level-data-driven region: per frame it tests
 * `playerRuntime.position` against its shape (oriented box, sphere or beam —
 * same cheap O(1) model as `KillVolume` — no Rapier sensors needed for a
 * kinematic player) and writes the boolean into the module registry. It NEVER
 * writes the store: the single `DamageVolumeCoordinator` (mounted once, after
 * the volumes) collects the sources and drives `harmonyStore.tickHarmony`
 * exactly once per frame. See `damageVolumeRuntime.ts` for the coordinator
 * rationale.
 *
 * Cycles (RF-133, SPEC 13 §9): an optional `cycle` config gives the volume an
 * on/off square wave — period, ON duration and phase all come from level
 * data. The wave is driven by an accumulator on the GAME clock (RF-137: the
 * cycle freezes while paused), and the pure math lives in
 * `core/systems/hazardCycle.ts` (unit-tested to the ±5 % acceptance bound —
 * in fact exact). While OFF, the volume neither damages nor shows its
 * placeholder hitbox, so "todo peligro es visible y audible antes de hacer
 * daño" reads on the emitter itself.
 *
 * Visible hitboxes (SPEC 05 §1.1 "hitbox volumétrico visible"):
 * - `steam-jet`     → soft vertical-noise billowing shader column, faded at
 *   the silhouette and both ends (issue #197).
 * - `desync-zone`   → Fresnel interference-wave shader shell; annulled 8 s
 *   by the Resonance Pulse (see coordinator).
 * - `electric-coil` → coil geometry whose emissive FLASHES on discharge
 *   (30 damage per contact, 1 s re-application cooldown owned by the
 *   store's contact clock — volumes add nothing).
 * - `turret-beam`   → placeholder beam box (rate-only; real turret E-later).
 *
 * Frame rules: no React state; refs/meshes mutated only.
 */

export type DamageVolumeKind = 'steam-jet' | 'desync-zone' | 'electric-coil' | 'turret-beam';

/** Source id each sandbox kind feeds into the harmony damage table. */
const KIND_SOURCE: Record<DamageVolumeKind, HarmonyDamageSourceId> = {
  'steam-jet': 'steam-jet',
  'desync-zone': 'desync-zone',
  'electric-coil': 'electric-discharge',
  'turret-beam': 'turret-beam',
};

export interface DamageVolumeProps extends VolumeShapeProps {
  id: string;
  kind: DamageVolumeKind;
  /** Volume center in world space (from level data). BEAM: segment base. */
  position?: Vec3;
  /**
   * Optional on/off cycle (RF-133): period / ON duration / phase in level
   * data. Absent = always active (E05 behavior).
   */
  cycle?: HazardCycleConfig;
}

/** Kind-specific hitbox colors (single-place palette for the volumes). */
const KIND_COLOR: Record<DamageVolumeKind, string> = {
  'steam-jet': '#dfe9f2',
  'desync-zone': '#7f5fd4',
  'electric-coil': '#ffe97a',
  'turret-beam': '#ff8c5a',
};

const DEFAULT_SIZE: Vec3 = [1.5, 1.5, 1.5];

export function DamageVolume({ id, kind, position = [0, 0, 0], cycle, ...shape }: DamageVolumeProps) {
  // Animatable visuals (mutated per frame; no React state).
  const groupRef = useRef<Group>(null);
  const coilMaterialRef = useRef<MeshStandardMaterial>(null);
  /** Electric flash countdown (s), driven by `harmony:damaged` events. */
  const flashRemainingRef = useRef(0);
  /** Game-time accumulator for the cycle (RF-137: freezes while paused). */
  const gameTimeRef = useRef(0);
  /**
   * VFX clock (RF-137: freezes while paused). Separate from `gameTimeRef`
   * because the cycle clock only advances when a `cycle` is configured —
   * always-on steam jets (no cycle) must still billow (issue #197).
   */
  const vfxTimeRef = useRef(0);
  // Stable props snapshot (frame code never allocates per frame).
  const shapeRef = useRef(shape);
  const size = shape.size ?? DEFAULT_SIZE;
  /** Procedural VFX mesh (steam column / desync shell) — clock reads its material. */
  const vfxMeshRef = useRef<Mesh>(null);
  // Procedural VFX materials (issue #197): soft billowing steam column and
  // Fresnel interference desync shell. One per volume; disposed on unmount.
  const vfxMaterial = useMemo(
    () =>
      kind === 'steam-jet'
        ? makeSteamColumnMaterial(KIND_COLOR['steam-jet'])
        : kind === 'desync-zone'
          ? makeDesyncShellMaterial(KIND_COLOR['desync-zone'])
          : null,
    [kind],
  );
  useEffect(() => () => vfxMaterial?.dispose(), [vfxMaterial]);
  const steamGeometry = useMemo(
    () => new CylinderGeometry(0.55, 0.75, 1, 24, 1, true),
    [],
  );
  useEffect(() => () => steamGeometry.dispose(), [steamGeometry]);
  /** Steam column radius from the (box) volume footprint. */
  const steamRadius = Math.max(size[0], size[2]) * 0.45;
  /** Last containment result (for DEV telemetry only). */
  const insideRef = useRef(false);

  useEffect(() => {
    registerDamageVolume(id, KIND_SOURCE[kind]);
    return () => unregisterDamageVolume(id);
  }, [id, kind]);

  // Electric coil visual: flash whenever an electric contact is APPLIED
  // (the store emits `harmony:damaged` after the pure system resolved the
  // cooldown, so the flash is truthful — once per real application).
  useEffect(() => {
    if (kind !== 'electric-coil') return;
    return gameEvents.on('harmony:damaged', (payload) => {
      if (payload.source === 'electric-discharge') flashRemainingRef.current = 0.25;
    });
  }, [kind]);

  useFrame(() => {
    // --- Cycle (RF-133): advance the game clock and evaluate the wave. ---
    let active = true;
    if (cycle) {
      gameTimeRef.current += getGameDelta();
      active = isHazardActive(cycle, gameTimeRef.current);
    }

    // --- Containment: O(1) shape test, boundary counts as inside. -------
    // An OFF-cycle volume is not a damage source regardless of position.
    const inside = active && volumeContains(shapeRef.current, position, playerRuntime.position);
    insideRef.current = inside;
    setDamageVolumeInside(id, inside);

    // --- Hitbox presentation (refs only). ------------------------------
    const t = gameTimeRef.current;
    // Procedural shader clocks (issue #197): advance the steam billow /
    // desync interference phase through the mesh's material (rule-1 frame
    // mutation — no React state). The VFX clock advances every frame (game
    // delta — 0 while paused), independent of the cycle gate above, so
    // always-on jets animate too.
    vfxTimeRef.current += getGameDelta();
    const vfxMat = vfxMeshRef.current?.material as
      | (Material & { uniforms?: Record<string, { value: number }> })
      | undefined;
    const uTime = vfxMat?.uniforms?.uTime;
    if (uTime) uTime.value = vfxTimeRef.current;
    const coil = coilMaterialRef.current;
    if (coil) {
      if (flashRemainingRef.current > 0) {
        // Flash is gameplay feedback (RF-137): freezes with the game clock,
        // so a pause mid-flash holds the lit coil.
        flashRemainingRef.current = Math.max(0, flashRemainingRef.current - getGameDelta());
        coil.emissiveIntensity = 3;
      } else {
        coil.emissiveIntensity = 0.4 + 0.2 * Math.sin(t * 2.2);
      }
    }
    // Cycle feedback: hide the whole hitbox while OFF (RF-133 — the hazard
    // is only visible while it can hurt). Electric coils keep the coil
    // electrode visible but unlit-flashing is handled above.
    if (cycle && groupRef.current) {
      groupRef.current.visible = active;
    }

    // Dev-only telemetry for headless verification (read `__hazards()`):
    // active state, containment and game time so cycle timing and damage
    // gating can be sampled in-browser.
    if (import.meta.env.DEV) {
      const bridge = globalThis as unknown as Record<string, unknown>;
      const registry = (bridge.__hazards ??= {}) as Record<string, unknown>;
      const entry: Record<string, unknown> = { inside: insideRef.current, t: +t.toFixed(3) };
      if (cycle) entry.active = active;
      registry[id] = entry;
    }
  });

  return (
    <InteractiveNode id={id} position={position}>
      <group ref={groupRef}>
        {/* Steam jet: soft billowing noise column (open-ended cylinder,
            faded at the silhouette and both ends — issue #197). Tagged
            `excludeVision` so the schematic swap never grabs the
            ShaderMaterial. */}
        {kind === 'steam-jet' ? (
          <mesh
            ref={vfxMeshRef}
            rotation-y={shape.yawRad ?? 0}
            scale={[steamRadius, size[1], steamRadius]}
            userData={{ [VISION_CONFIG.excludeTag]: true }}
          >
            <primitive object={steamGeometry} attach="geometry" />
            {vfxMaterial && <primitive object={vfxMaterial} attach="material" />}
          </mesh>
        ) : kind === 'desync-zone' ? (
          /* Desync zone: Fresnel interference-wave shell over the volume. */
          <mesh
            ref={vfxMeshRef}
            rotation-y={shape.yawRad ?? 0}
            userData={{ [VISION_CONFIG.excludeTag]: true }}
          >
            <boxGeometry args={size} />
            {vfxMaterial && <primitive object={vfxMaterial} attach="material" />}
          </mesh>
        ) : (
          /* Legacy translucent hitbox (coil / turret-beam placeholder). */
          <mesh rotation-y={shape.yawRad ?? 0}>
            <boxGeometry args={size} />
            <meshStandardMaterial
              color={KIND_COLOR[kind]}
              emissive={KIND_COLOR[kind]}
              emissiveIntensity={0.25}
              transparent
              opacity={0.2}
              depthWrite={false}
            />
          </mesh>
        )}
        {/* Electric coil: a physical coil electrode whose flash marks the
            discharge; the box above is its (smaller) contact zone. */}
        {kind === 'electric-coil' && (
          <mesh position={[0, size[1] / 2 + 0.25, 0]} castShadow>
            <torusKnotGeometry args={[0.22, 0.07, 48, 8]} />
            <meshStandardMaterial
              ref={coilMaterialRef}
              color="#c9b458"
              emissive={KIND_COLOR[kind]}
              emissiveIntensity={0.4}
              roughness={0.35}
              metalness={0.6}
            />
          </mesh>
        )}
      </group>
    </InteractiveNode>
  );
}

/**
 * Single tick owner (one per scene, mounted AFTER the volume instances so
 * the default-priority subscription order guarantees it reads this frame's
 * containment results). Responsibilities:
 * - Collect active sources from the registry → `harmonyStore.tickHarmony`
 *   ONCE per frame (timers — pulse immunity, electric cooldown — are owned
 *   by the store itself; volumes add nothing).
 * - Desync zones are pulse-annullable (SPEC 05 §1.1): the Resonance Pulse
 *   release event grants the 8 s immunity window here, once, regardless of
 *   how many desync volumes exist. Immunity only silences the
 *   `desync-zone` source inside the pure system; other sources keep biting.
 */
export function DamageVolumeCoordinator() {
  useEffect(
    () =>
      gameEvents.on('pulse:released', () => {
        useHarmonyStore.getState().grantPulseImmunity();
      }),
    [],
  );

  useFrame(() => {
    // Simulation delta (RF-137): damage timers freeze while paused/hidden.
    const delta = getGameDelta();
    useHarmonyStore.getState().tickHarmony({
      deltaS: delta,
      sources: collectActiveDamageSources(),
    });
    // Dev-only telemetry: live Stability so browser verification can read it.
    if (import.meta.env.DEV) {
      const bridge = globalThis as unknown as Record<string, unknown>;
      const registry = (bridge.__hazards ??= {}) as Record<string, unknown>;
      registry.__harmony = useHarmonyStore.getState().stability;
    }
  });

  return null;
}
