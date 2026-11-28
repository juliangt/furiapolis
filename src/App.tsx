import { Suspense, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { CAMERA_CONFIG, QUALITY_CONFIG } from '@/core/config';
import { useCampaignStore, useGameStore, usePhotoModeStore, useSettingsStore } from '@/core/store';
import { Experience } from '@/scene/Experience';
import { StatsSampler } from '@/scene/StatsSampler';
import { DebugPanel } from '@/ui/DebugPanel';
import { DecoSample } from '@/ui/DecoSample';
import { DesyncScreen } from '@/ui/DesyncScreen';
import { FadeOverlay } from '@/ui/FadeOverlay';
import { EndingTitleCard } from '@/ui/EndingTitleCard';
import { EndingFlowOverlay } from '@/ui/EndingFlowOverlay';
import { HUD } from '@/ui/HUD';
import { SceneErrorBoundary } from '@/ui/LevelErrorScreen';
import { LoadingScreen } from '@/ui/LoadingScreen';
import { MainMenu } from '@/ui/MainMenu';
import { PauseMenu } from '@/ui/PauseMenu';

/**
 * Punto de entrada: une el lienzo 3D (Canvas + Suspense) con la capa UI
 * superpuesta. La configuración del canvas se deriva del preset de calidad
 * activo; la cámara inicial sale de CAMERA_CONFIG y CameraRig toma el control
 * en cuanto monta.
 */
export default function App() {
  const quality = useSettingsStore((state) => state.quality);
  const campaignLevelId = useCampaignStore((state) => state.levelId);
  // E19 part 3 (issue #20): the app boots at the main menu; HUD and loading
  // screen join only once the menu hands over (Continue / New game).
  const phase = useGameStore((state) => state.phase);
  const menuActive = phase === 'menu';
  // Dev-only photo mode (issue #222): UI-free captures for cover-art picks —
  // every gameplay overlay is hidden while the free camera frames the level.
  const photoMode = usePhotoModeStore((state) => state.enabled);
  const preset = QUALITY_CONFIG[quality];
  const initialMode = CAMERA_CONFIG.modes[CAMERA_CONFIG.defaultModeId];
  // RNF-008 (issue #20 part 6): scene remount epoch. Bumping it remounts the
  // error boundary + Canvas subtree (a clean boundary replaces the errored
  // one). Retry and back-to-menu both remount so the menu never sits over a
  // dead canvas.
  const [sceneEpoch, setSceneEpoch] = useState(0);
  const retryLevel = () => {
    setSceneEpoch((epoch) => epoch + 1);
    // Back through the loading phase: the standard LoadingScreen flow re-runs.
    useGameStore.getState().setPhase('loading');
  };
  const backToMenu = () => {
    setSceneEpoch((epoch) => epoch + 1);
    useGameStore.getState().setPhase('menu');
  };

  return (
    <main className="app-root">
      <SceneErrorBoundary epoch={sceneEpoch} onRetry={retryLevel} onBackToMenu={backToMenu}>
        <Canvas
          shadows={preset.shadows ? 'soft' : false}
          dpr={preset.dpr}
          gl={{
            // Issue #196: the default backbuffer MSAA is WASTED bandwidth
            // when the EffectComposer owns rendering (medium/high): it draws
            // to its own offscreen FBO. Keep hardware AA only on `low`,
            // where post-processing is disabled entirely.
            antialias: !preset.postProcessing.enabled,
            alpha: false,
            powerPreference: 'high-performance',
          }}
          camera={{
            fov: initialMode.fov,
            near: CAMERA_CONFIG.near,
            far: CAMERA_CONFIG.far,
            position: initialMode.position,
          }}
        >
          <Suspense fallback={null}>
            <Experience />
          </Suspense>
          <StatsSampler />
        </Canvas>
      </SceneErrorBoundary>

      {/* Main menu (E19 part 3): boot phase. Sits over the composed level
          and the scripted `menu` camera (CameraRig owns the mode swap). */}
      {menuActive && <MainMenu />}
      {/* Keyed per campaign level (E07e part 3): `advanceTo` rewinds the
          phase to `loading` and the levelId change remounts the screen, so
          the existing loading flow also covers level transitions. The menu
          phase hides both — the boot save/preload already ran in main.tsx. */}
      {!menuActive && <LoadingScreen key={campaignLevelId} />}
      {!menuActive && !photoMode && <HUD />}
      {/* Pause menu (RF-105, issue #20 part 8): derives visibility from the
          `paused` phase; the simulation freeze stays scene-side (RF-137). */}
      {!menuActive && !photoMode && <PauseMenu />}
      {/* Screen fade (E17 part 1): scripted-camera hand-overs (N8 access
          elevator ride). Presentation-only, pointer-events off. */}
      <FadeOverlay />
      {/* Desynchronization screen (RF-108, issue #20 part 5): presentation
          only — reads the harmonyStore desync latch; the death/respawn flow
          is untouched. */}
      <DesyncScreen />
      {/* Ending title card (E17 part 4): catalog text over the ending-scene
          camera, driven by the ending store's title window. */}
      <EndingTitleCard />
      {/* Post-ending flow (E17 part 5): summary of the 8 decisions → credits
          → "Nueva partida / Continuar". Driven by endingFlowStore.stage. */}
      <EndingFlowOverlay />
      <DebugPanel />
      {/* Dev-only Art Déco token sample (issue #20 part 1): mounted only
          with `?deco=1`, never part of the player flow. */}
      {new URLSearchParams(window.location.search).has('deco') && <DecoSample />}
    </main>
  );
}
