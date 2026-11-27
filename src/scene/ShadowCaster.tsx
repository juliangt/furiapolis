import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  CylinderGeometry,
  Quaternion,
  Vector3,
  type Group,
  type Object3D,
  type SpotLight as ThreeSpotLight,
} from 'three';
import { BlenderAsset, type NamedNodeMap } from '@/assets-pipeline';
import { FrequencyNode, type FrequencyNodeProps } from '@/entities/FrequencyNode';
import { getFrequencyNode } from '@/entities/frequencyNodeRuntime';
import type { Band, LightFocusParams } from '@/core/config';
import { QUALITY_CONFIG, VISION_CONFIG } from '@/core/config';
import { useSettingsStore, useVisionStore } from '@/core/store';
import {
  reflectorAimDirection,
  reflectorShadowBudget,
  reflectorShadowMapSize,
  registerReflectorFocus,
  stepReflectorRotor,
} from '@/core/systems/reflectorFocus';
import { reflectorLightIntensity } from '@/core/systems/visionSettings';
import { makeSoftVolumetricMaterial } from './softVolumetricMaterial';
import { REFLECTOR_BEAM, beamConeParams } from './volumetricBeamMath';

/**
 * Generic REFLECTOR with a real shadow-casting spotlight (SPEC 02 §2 family
 * — scene component, not an actor; E13 part 2, issue #14 — SPEC 09 §N5).
 *
 * The star tool of the shadow level: a pole-mounted lamp whose aim is
 * governed by a frequency receiver (receiver-controlled rotor — injection
 * rotates it, same governance path as the crane rotors / MovingPlatform).
 * Per frame it:
 *
 * 1. ROTOR: while the receiver's `currentEffect` is active, the aim yaw
 *    advances at `angularSpeedRadS` (pure `stepReflectorRotor`); without an
 *    injection it parks. The aim direction is pure math
 *    (`reflectorAimDirection`) written into the REGISTERED focus object.
 * 2. DETECTION INTEGRATION (D-17): the reflector registers a LIVE
 *    `LightFocusParams` in `core/systems/reflectorFocus` — the Watchers'
 *    condition 3 (`isIlluminated`) treats its lit volume as a zone focus,
 *    so geometry standing between the reflector and the player casts a REAL
 *    shadow that fails detection (the shadow-vs-detection loop since E09).
 * 3. LIGHT: a real spotlight aimed along the focus direction (imperative
 *    `.target` wiring, same convention as LevelAmbience E08) whose
 *    `castShadow` toggles by CAMERA PROXIMITY AND QUALITY BUDGET
 *    (`reflectorShadowBudget` — issue #194: the `low` preset never pays a
 *    reflector shadow map; map size = preset `shadowMapSize` capped at 1024;
 *    bias + normalBias suppress surface acne; plain three.js property writes,
 *    no React state). In normal vision a subtle additive Fresnel beam cone
 *    rides the aim (hidden while Schematic Vision draws its own volume).
 * 4. VISION: `scene/vision/ReflectorVolumes` draws the registered volume
 *    (light-volume reveal layer); this component adds nothing per frame for
 *    it — the registry write IS the whole contract.
 *
 * Dev bridge (DEV only): `__reflectors[id]()` → yaw / governed / castShadow.
 */

/** Focus + light parameters shared by every mount of one reflector. */
export interface ShadowCasterConfig {
  /** Unique id (registry key, telemetry, dev bridges). */
  id: string;
  /** Lamp head world position (focus apex + spotlight origin). */
  origin: [number, number, number];
  /** Initial aim yaw (rad, 0 = +Z). */
  startYawRad?: number;
  /** Rotor speed while governed (rad/s). */
  angularSpeedRadS: number;
  /** Fixed pitch below horizontal (rad, positive = aiming down). */
  pitchDownRad: number;
  /** FULL lit-cone angle (rad) — detection + Vision + spotlight share it. */
  focusAngleRad: number;
  /** Lit-cone slant reach (m). */
  focusDistanceM: number;
  /** Pole from the ground up to `origin` (m; 0 = no pole). Default 0. */
  poleHeightM?: number;
  /** Camera distance within which the spotlight casts shadows (m). */
  castShadowRadiusM?: number;
  /** Visual colors (lamp head + pole). */
  color?: string;
}

/** Receiver binding: an injection on this receiver governs the rotor. */
export interface ShadowCasterFrequency {
  /** Receiver id in the frequency registry (mounted here). */
  receiverId: string;
  /** Band the receiver accepts (only injections of this band count). */
  band: Band;
  /** Receiver node world position. */
  receiverPosition: [number, number, number];
}

const COLOR_DEFAULT = '#ffe08a';
const POLE_COLOR = '#2a2620';
/** Spotlight target sits 5 m along the aim (three.js needs an Object3D). */
const TARGET_AHEAD_M = 5;
/** PROP-N5-01 joint node the game yaw is written onto (asset task, E13). */
const YAW_JOINT_NODE = 'YawJoint';
/** Base spotlight intensity (reduced ×0.5 by the reduce-flicker setting). */
const BASE_LIGHT_INTENSITY = 200;
/** Shadow acne suppression (issue #194): depth + normal bias for the spot. */
const SHADOW_BIAS = -0.0005;
const SHADOW_NORMAL_BIAS = 0.03;
/** +Y (CylinderGeometry axis) scratch for the beam orientation quaternion. */
const BEAM_AXIS_Y = new Vector3(0, 1, 0);

export interface ShadowCasterProps {
  config: ShadowCasterConfig;
  frequency?: ShadowCasterFrequency;
}

export function ShadowCaster({ config, frequency }: ShadowCasterProps) {
  const lightRef = useRef<ThreeSpotLight>(null);
  const beamRef = useRef<Group>(null);
  const targetRef = useRef<Object3D>(null);
  // Quality preset (issue #194): the shadow budget reads the ACTIVE preset —
  // the `low` preset must never pay a reflector shadow map. Re-render only on
  // quality changes; the per-frame write stays a plain property write.
  const preset = QUALITY_CONFIG[useSettingsStore((state) => state.quality)];
  // PROP-N5-01 asset joints (yaw driven per frame; pitch is baked in-data).
  const nodesRef = useRef<NamedNodeMap | null>(null);
  // Initial values computed OUTSIDE the refs (react-hooks/refs: no ref
  // reads during render — same discipline as SearchlightTurret).
  const initialYaw = config.startYawRad ?? 0;
  const yawRef = useRef(initialYaw);
  /**
   * The registered focus object: ONE mutable record this component owns
   * (detection + Vision consume it live). origin/angle/distance are
   * mount-time constants; direction is rewritten per frame.
   */
  const focusRef = useRef<LightFocusParams>({
    origin: [...config.origin] as [number, number, number],
    direction: reflectorAimDirection(initialYaw, config.pitchDownRad),
    angle: config.focusAngleRad,
    distance: config.focusDistanceM,
    active: true,
  });
  /** Dev telemetry (mutated in place; read via `__reflectors[id]()`). */
  const debugRef = useRef({ yaw: initialYaw, governed: false, castShadow: false });

  const castShadowRadius = config.castShadowRadiusM ?? 40;

  // Registration lifetime only (detection + Vision consume the live object).
  useEffect(
    () => registerReflectorFocus({ id: config.id, focus: focusRef.current }),
    [config.id],
  );

  // Spotlight `.target` must reference an Object3D in the scene graph.
  useLayoutEffect(() => {
    const light = lightRef.current;
    if (light && targetRef.current) light.target = targetRef.current;
  }, []);

  // Scratch objects (module-level, mutated inside the frame only).
  const scratch = useMemo(
    () => ({ aim: new Vector3(), beamTarget: new Vector3(), beamQuat: new Quaternion() }),
    [],
  );

  // Normal-vision beam cone (issue #194): open-ended cylinder filling the
  // spotlight cone, rendered with the shared soft-volumetric additive shader.
  // Mount-time constants — the frame only orients/positions the group.
  const beam = useMemo(() => {
    const { mouthRadius, baseRadius, length } = beamConeParams(
      config.focusAngleRad,
      config.focusDistanceM,
    );
    return {
      length,
      halfLength: length / 2,
      geometry: new CylinderGeometry(mouthRadius, baseRadius, length, 16, 1, true),
      material: makeSoftVolumetricMaterial({
        color: config.color ?? COLOR_DEFAULT,
        opacity: REFLECTOR_BEAM.peakOpacity,
        fresnelPower: REFLECTOR_BEAM.fresnelPower,
        fresnelBase: REFLECTOR_BEAM.fresnelBase,
        fresnelGain: REFLECTOR_BEAM.fresnelGain,
        endFadeFraction: REFLECTOR_BEAM.endFadeFraction,
      }),
    };
  }, [config.focusAngleRad, config.focusDistanceM, config.color]);
  const beamHalfLen = beam.halfLength;

  // Dispose the beam GPU resources on unmount.
  useEffect(() => {
    return () => {
      beam.geometry.dispose();
      beam.material.dispose();
    };
  }, [beam]);

  useFrame((state, delta) => {
    // 1. Rotor governance: an active receiver effect = injection = rotation.
    const governed = frequency
      ? getFrequencyNode(frequency.receiverId)?.currentEffect != null
      : false;
    const yaw = stepReflectorRotor(yawRef.current, delta, config.angularSpeedRadS, governed);
    yawRef.current = yaw;

    // 2. Live focus write (the detection + Vision contract — same object).
    const aim = reflectorAimDirection(yaw, config.pitchDownRad);
    const focus = focusRef.current;
    focus.direction[0] = aim[0];
    focus.direction[1] = aim[1];
    focus.direction[2] = aim[2];

    // 3. Spotlight aim (imperative target; property writes only, rule 1).
    scratch.aim.set(
      config.origin[0] + aim[0] * TARGET_AHEAD_M,
      config.origin[1] + aim[1] * TARGET_AHEAD_M,
      config.origin[2] + aim[2] * TARGET_AHEAD_M,
    );
    targetRef.current?.position.copy(scratch.aim);
    // The asset's yaw joint reads the aim in-scene (front = glTF +Z at yaw 0,
    // same convention as the turret's BaseYaw).
    const yawJoint = nodesRef.current?.[YAW_JOINT_NODE];
    if (yawJoint) yawJoint.rotation.y = yaw;

    // 4. Shadow-budget rule (SPEC 09 §N5 + issue #194): only reflectors
    //    within `castShadowRadius` of the camera AND on a shadows-enabled
    //    quality preset pay the shadow map (pure rules in
    //    core/systems/reflectorFocus — unit-tested).
    const near = reflectorShadowBudget(
      config.origin,
      state.camera.position,
      castShadowRadius,
      preset.shadows,
    );
    const light = lightRef.current;
    if (light && light.castShadow !== near) light.castShadow = near;

    // 4b. Normal-vision atmospheric beam (issue #194): an additive
    //     Fresnel-faded open cone along the live aim, hidden while Schematic
    //     Vision draws its own reveal volume. Pure orientation write, no
    //     React state.
    const beam = beamRef.current;
    if (beam) {
      const { visionActive } = useVisionStore.getState();
      beam.visible = !visionActive && focus.active;
      if (beam.visible) {
        scratch.beamTarget
          .set(aim[0], aim[1], aim[2])
          .normalize();
        scratch.beamQuat.setFromUnitVectors(BEAM_AXIS_Y, scratch.beamTarget);
        beam.quaternion.copy(scratch.beamQuat);
        beam.position.set(
          config.origin[0] + aim[0] * beamHalfLen,
          config.origin[1] + aim[1] * beamHalfLen,
          config.origin[2] + aim[2] * beamHalfLen,
        );
      }
    }

    // 5. Reduce-flicker accessibility (SPEC 04 §4 — RF-106, issue #124): the
    //    sweeping reflector spotlight is the game's strobe-like light source;
    //    with the setting on its intensity is halved (purely visual —
    //    detection is geometric and never reads the real light).
    if (light) {
      const intensity = reflectorLightIntensity(
        BASE_LIGHT_INTENSITY,
        useSettingsStore.getState().reduceFlicker,
      );
      if (light.intensity !== intensity) light.intensity = intensity;
    }

    debugRef.current.yaw = yaw;
    debugRef.current.governed = governed;
    debugRef.current.castShadow = near;
  });

  if (import.meta.env.DEV) {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useEffect(() => {
      const bridge = globalThis as unknown as Record<string, unknown>;
      const registry = (bridge.__reflectors ??= {}) as Record<string, unknown>;
      registry[config.id] = () => ({
        ...debugRef.current,
        // Dev-only direct aim (headless verification): moves the rotor yaw.
        aim: (yawRad: number) => {
          yawRef.current = yawRad;
        },
      });
      return () => {
        delete registry[config.id];
      };
    }, [config.id]);
  }

  const poleHeight = config.poleHeightM ?? 0;
  const color = config.color ?? COLOR_DEFAULT;
  const receiverProps = useMemo<FrequencyNodeProps | null>(
    () =>
      frequency
        ? {
            id: frequency.receiverId,
            kind: 'receiver',
            bands: [frequency.band],
            effects: { [frequency.band]: { speedScale: 1 } },
            position: frequency.receiverPosition,
          }
        : null,
    [frequency],
  );

  return (
    <group>
      {/* Pole (visual only — reflectors are background fixtures, no colliders;
          level walls carry the physics). */}
      {poleHeight > 0 && (
        <mesh
          position={[config.origin[0], config.origin[1] - poleHeight / 2, config.origin[2]]}
          castShadow
        >
          <cylinderGeometry args={[0.1, 0.14, poleHeight, 8]} />
          <meshStandardMaterial color={POLE_COLOR} roughness={0.7} metalness={0.4} />
        </mesh>
      )}
      {/* Lamp head: the PROP-N5-01 searchlight asset (tripod + yaw/pitch
          joints + parabolic focus), seated on the pole top; the YawJoint node
          yaws with the rotor so the aim reads in-scene. */}
      <group position={config.origin}>
        <BlenderAsset
          asset="prop.n5.searchlight"
          onNodesReady={(nodes) => {
            nodesRef.current = nodes;
          }}
        />
      </group>
      {/* The REAL shadow-casting spotlight along the live aim. Budget
          (issue #194): map size from the quality preset capped at 1024,
          biases kill surface acne, `castShadow` is frame-gated by
          `reflectorShadowBudget` (quality + proximity). */}
      <object3D ref={targetRef} />
      <spotLight
        ref={lightRef}
        position={config.origin}
        angle={config.focusAngleRad / 2}
        distance={config.focusDistanceM * 1.2}
        intensity={BASE_LIGHT_INTENSITY}
        color={color}
        penumbra={0.4}
        castShadow={false}
        shadow-mapSize-width={reflectorShadowMapSize(preset.shadowMapSize)}
        shadow-mapSize-height={reflectorShadowMapSize(preset.shadowMapSize)}
        shadow-bias={SHADOW_BIAS}
        shadow-normalBias={SHADOW_NORMAL_BIAS}
      />
      {/* Normal-vision atmospheric beam cone (issue #194): additive,
          Fresnel-faded, open-ended; hidden while Schematic Vision draws the
          reveal volume. Excluded from the schematic material swap. */}
      <group
        ref={beamRef}
        visible={false}
        userData={{ [VISION_CONFIG.excludeTag]: true }}
      >
        <mesh geometry={beam.geometry} material={beam.material} />
      </group>
      {receiverProps && <FrequencyNode {...receiverProps} />}
    </group>
  );
}
