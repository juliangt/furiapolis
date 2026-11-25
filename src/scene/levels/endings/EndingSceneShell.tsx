import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color } from 'three';
import type {
  Color as ColorType,
  FogExp2,
  HemisphereLight,
  PointLight,
  DirectionalLight,
  AmbientLight,
} from 'three';
import {
  ENDING_SCENES_CONFIG,
  ENDING_SEQUENCE_CONFIG,
  type EndingSceneConfig,
  type EndingRig,
} from '@/core/config';
import { useEndingStore, useFadeStore, useSettingsStore } from '@/core/store';

/**
 * ENDING SCENE SHELL (E17 part 4, issue #18 / SPEC 10 §4) — the shared
 * conductor + palette rig every ending scene composes:
 *
 *   mount  → cut to black, camera handed to the scene's dolly mode
 *            (`CAMERA_CONFIG.modes[config.cameraModeId]`), fade in.
 *   ramp   → background/fog/lighting/accents LERP `rigFrom → rigTo` over
 *            `rampS` (dawn warming up / utopia brightening / blackout).
 *            Frame discipline: three.js objects mutated via refs, zero
 *            per-frame React state (AGENTS rule 1).
 *   title  → title-card window via `endingStore.setTitleVisible` (the DOM
 *            card lives in `ui/EndingTitleCard.tsx`; scene ↔ ui never
 *            import each other).
 *   end    → fade to black, `endingStore.markSceneFinished()` (the Part-5
 *            seam: `ending:scene-finished {sceneId}`), fade back in holding
 *            the tableau until the Part-5 flow takes over.
 *
 * Unmount safety: timers cleared; if the scene's camera mode is still
 * active the rig restores the gameplay camera.
 */

// ---------------------------------------------------------------------------
// Palette/light rig — from → to ramp via refs
// ---------------------------------------------------------------------------

/** Parsed (color objects) snapshot of one rig for the frame-time lerp. */
interface ParsedRig {
  background: ColorType;
  fogColor: Color;
  fogDensity: number;
  ambientColor: Color;
  ambientIntensity: number;
  hemiSky: Color;
  hemiGround: Color;
  hemiIntensity: number;
  keyColor: Color;
  keyIntensity: number;
  rimColor: Color;
  rimIntensity: number;
  fillColor: Color;
  fillIntensity: number;
  accents: Array<{ color: ColorType; intensity: number }>;
}

function parseRig(rig: EndingRig): ParsedRig {
  return {
    background: new Color(rig.background),
    fogColor: new Color(rig.fog.color),
    fogDensity: rig.fog.density,
    ambientColor: new Color(rig.lighting.ambient.color),
    ambientIntensity: rig.lighting.ambient.intensity,
    hemiSky: new Color(rig.lighting.hemisphere.sky),
    hemiGround: new Color(rig.lighting.hemisphere.ground),
    hemiIntensity: rig.lighting.hemisphere.intensity,
    keyColor: new Color(rig.lighting.key.color),
    keyIntensity: rig.lighting.key.intensity,
    rimColor: new Color(rig.lighting.rim.color),
    rimIntensity: rig.lighting.rim.intensity,
    fillColor: new Color(rig.lighting.fill.color),
    fillIntensity: rig.lighting.fill.intensity,
    accents: rig.accents.map((accent) => ({
      color: new Color(accent.color),
      intensity: accent.intensity,
    })),
  };
}

function EndingAmbience({ config }: { config: EndingSceneConfig }) {
  const from = useMemo(() => parseRig(config.rigFrom), [config]);
  const to = useMemo(() => parseRig(config.rigTo), [config]);

  const backgroundRef = useRef<ColorType>(null);
  const fogRef = useRef<FogExp2>(null);
  const ambientRef = useRef<AmbientLight>(null);
  const hemiRef = useRef<HemisphereLight>(null);
  const keyRef = useRef<DirectionalLight>(null);
  const rimRef = useRef<DirectionalLight>(null);
  const fillRef = useRef<DirectionalLight>(null);
  const accentRefs = useRef<Array<PointLight | null>>([]);
  const progress = useRef(0);

  useFrame((_, delta) => {
    if (progress.current >= 1) return;
    progress.current = Math.min(progress.current + delta / config.rampS, 1);
    const t = progress.current;
    const e = t * t * (3 - 2 * t); // smoothstep

    backgroundRef.current?.copy(from.background).lerp(to.background, e);
    const fog = fogRef.current;
    if (fog) {
      fog.color.copy(from.fogColor).lerp(to.fogColor, e);
      fog.density = from.fogDensity + (to.fogDensity - from.fogDensity) * e;
    }
    const lerpLight = (
      light: DirectionalLight | AmbientLight | HemisphereLight | null,
      colorFrom: Color,
      colorTo: Color,
      iFrom: number,
      iTo: number,
    ) => {
      if (!light) return;
      light.color.copy(colorFrom).lerp(colorTo, e);
      light.intensity = iFrom + (iTo - iFrom) * e;
    };
    lerpLight(ambientRef.current, from.ambientColor, to.ambientColor, from.ambientIntensity, to.ambientIntensity);
    const hemi = hemiRef.current;
    if (hemi) {
      hemi.color.copy(from.hemiSky).lerp(to.hemiSky, e);
      hemi.groundColor.copy(from.hemiGround).lerp(to.hemiGround, e);
      hemi.intensity = from.hemiIntensity + (to.hemiIntensity - from.hemiIntensity) * e;
    }
    lerpLight(keyRef.current, from.keyColor, to.keyColor, from.keyIntensity, to.keyIntensity);
    lerpLight(rimRef.current, from.rimColor, to.rimColor, from.rimIntensity, to.rimIntensity);
    lerpLight(fillRef.current, from.fillColor, to.fillColor, from.fillIntensity, to.fillIntensity);
    config.rigFrom.accents.forEach((_, i) => {
      const light = accentRefs.current[i];
      if (!light) return;
      light.color.copy(from.accents[i].color).lerp(to.accents[i].color, e);
      light.intensity =
        from.accents[i].intensity + (to.accents[i].intensity - from.accents[i].intensity) * e;
    });
  });

  return (
    <>
      {/* Overrides the level ambience's background/fog while mounted; R3F
          restores the previous attach on unmount. */}
      <color ref={backgroundRef} attach="background" args={[config.rigFrom.background]} />
      <fogExp2 ref={fogRef} attach="fog" args={[config.rigFrom.fog.color, config.rigFrom.fog.density]} />

      <ambientLight
        ref={ambientRef}
        color={config.rigFrom.lighting.ambient.color}
        intensity={config.rigFrom.lighting.ambient.intensity}
      />
      <hemisphereLight
        ref={hemiRef}
        color={config.rigFrom.lighting.hemisphere.sky}
        groundColor={config.rigFrom.lighting.hemisphere.ground}
        intensity={config.rigFrom.lighting.hemisphere.intensity}
      />
      {/* The ramp's single shadow-casting key (budget rule — same as the
          level ambience rig). */}
      <directionalLight
        ref={keyRef}
        castShadow
        position={config.rigTo.lighting.key.position}
        color={config.rigFrom.lighting.key.color}
        intensity={config.rigFrom.lighting.key.intensity}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={1}
        shadow-camera-far={150}
        shadow-camera-left={-60}
        shadow-camera-right={60}
        shadow-camera-top={60}
        shadow-camera-bottom={-60}
        shadow-bias={config.rigFrom.lighting.key.shadow?.bias ?? -0.0004}
        shadow-normalBias={config.rigFrom.lighting.key.shadow?.normalBias ?? 0.02}
      />
      <directionalLight
        ref={rimRef}
        position={config.rigFrom.lighting.rim.position}
        color={config.rigFrom.lighting.rim.color}
        intensity={config.rigFrom.lighting.rim.intensity}
      />
      <directionalLight
        ref={fillRef}
        position={config.rigFrom.lighting.fill.position}
        color={config.rigFrom.lighting.fill.color}
        intensity={config.rigFrom.lighting.fill.intensity}
      />
      {config.rigFrom.accents.map((accent, index) => (
        <pointLight
          key={index}
          ref={(light) => {
            accentRefs.current[index] = light;
          }}
          color={accent.color}
          intensity={accent.intensity}
          position={accent.position}
          distance={accent.distance}
          decay={accent.decay}
        />
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Conductor shell
// ---------------------------------------------------------------------------

export function EndingSceneShell({
  sceneId,
  children,
}: {
  sceneId: keyof typeof ENDING_SCENES_CONFIG;
  children: ReactNode;
}) {
  const config = ENDING_SCENES_CONFIG[sceneId];

  // Camera hand-over: layout effect + one tick re-assert. Level08's mount
  // passive effects (AccessSpawnBaseline / ride conductor) also write the
  // camera mode — layout effects run before them, but passive parents still
  // win on the initial pass, so the assignment is repeated after tick 0
  // (timer order: parent passive effects → macrotask).
  useLayoutEffect(() => {
    const apply = () => {
      useFadeStore.getState().cut(true);
      useSettingsStore.getState().setCameraModeId(config.cameraModeId);
    };
    apply();
    const tick = setTimeout(apply, 0);
    return () => clearTimeout(tick);
  }, [config]);

  useEffect(() => {
    const seq = ENDING_SEQUENCE_CONFIG;

    const [showAtS, hideAtS] = config.titleWindowS;
    const timers = [
      setTimeout(() => useFadeStore.getState().fadeIn(seq.fadeInMs), seq.fadeInDelayMs),
      setTimeout(() => useEndingStore.getState().setTitleVisible(true), showAtS * 1000),
      setTimeout(() => useEndingStore.getState().setTitleVisible(false), hideAtS * 1000),
      // Finish: fade to black → fire the Part-5 seam → reveal the held
      // tableau (Part 5 takes over from the store flag / bus event).
      setTimeout(() => useFadeStore.getState().fadeOut(seq.finishFadeMs), config.durationS * 1000),
      setTimeout(
        () => useEndingStore.getState().markSceneFinished(),
        config.durationS * 1000 + seq.finishSeamDelayMs,
      ),
      setTimeout(
        () => useFadeStore.getState().fadeIn(seq.finishFadeMs),
        config.durationS * 1000 + seq.finishRevealDelayMs,
      ),
    ];

    return () => {
      timers.forEach(clearTimeout);
      if (useSettingsStore.getState().cameraModeId === config.cameraModeId) {
        useSettingsStore.getState().setCameraModeId('orbit-player');
      }
      useEndingStore.getState().setTitleVisible(false);
    };
  }, [config]);

  return (
    <>
      <EndingAmbience config={config} />
      {children}
    </>
  );
}
