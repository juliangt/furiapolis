import { CAMERA_CONFIG, QUALITY_CONFIG } from '@/core/config';
import { selectEntityCount, useDebugStore, useGameStore, useSettingsStore } from '@/core/store';
import { assetCache } from '@/assets-pipeline/loaders/AssetCache';
import { useEffect, useState } from 'react';
import './ui.css';

/**
 * RF-123 counter (E08): decoration draw calls — one InstancedMesh per
 * decoration preset mounted by `LevelDecoration` (tagged `decoInstance` in
 * userData), counted via the dev scene bridge. Budget: < 50 per level.
 */
function countDecorationDraws(): number {
  const scene = (window as unknown as Record<string, unknown>).__scene as
    | { traverse?: (cb: (obj: unknown) => void) => void }
    | undefined;
  if (!scene?.traverse) return 0;
  let count = 0;
  scene.traverse((obj) => {
    const mesh = obj as { isInstancedMesh?: boolean; userData?: Record<string, unknown> };
    if (mesh.isInstancedMesh && mesh.userData?.decoInstance) count += 1;
  });
  return count;
}

/**
 * Panel de diagnóstico (HTML, fuera del Canvas). Lee stats muestreadas por
 * scene/StatsSampler y expone toggles que solo escriben en debugStore —
 * la escena reacciona solos a esos flags (física wireframe, grid).
 */
export function DebugPanel() {
  const visible = useDebugStore((state) => state.panelVisible);
  const stats = useDebugStore((state) => state.stats);
  const physicsStats = useDebugStore((state) => state.physicsStats);
  const physicsDebugVisible = useDebugStore((state) => state.physicsDebugVisible);
  const setPhysicsDebugVisible = useDebugStore((state) => state.setPhysicsDebugVisible);
  const gridVisible = useDebugStore((state) => state.gridVisible);
  const toggleGrid = useDebugStore((state) => state.toggleGrid);
  const entityCount = useGameStore(selectEntityCount);
  const cameraModeId = useSettingsStore((state) => state.cameraModeId);
  const quality = useSettingsStore((state) => state.quality);
  const colorblindMode = useSettingsStore((state) => state.colorblindMode);
  const toggleColorblindMode = useSettingsStore((state) => state.toggleColorblindMode);
  // Dev-only RF-123 counter (see helper): polled at 2 Hz via the stats tick.
  const [decoDraws, setDecoDraws] = useState(0);
  const panelVisible = visible;
  useEffect(() => {
    if (!panelVisible || !import.meta.env.DEV) return;
    const timer = window.setInterval(() => setDecoDraws(countDecorationDraws()), 500);
    return () => window.clearInterval(timer);
  }, [panelVisible]);

  if (!visible) return null;

  return (
    <aside className="debug-panel">
      <h2 className="debug-panel__title">Diagnóstico</h2>
      <dl className="debug-panel__grid">
        <dt>FPS</dt>
        <dd>{stats.fps}</dd>
        <dt>Frame</dt>
        <dd>{stats.frameMs} ms</dd>
        <dt>Draw calls</dt>
        <dd>{stats.drawCalls}</dd>
        {import.meta.env.DEV && (
          <>
            <dt>Deco draws (RF-123)</dt>
            <dd>
              {decoDraws} <small className="debug-panel__detail">(budget &lt; 50)</small>
            </dd>
          </>
        )}
        <dt>Visión</dt>
        <dd>{stats.visionActive ? 'ACTIVA' : 'off'}</dd>
        <dt>Frame (visión ON)</dt>
        <dd>
          {stats.frameMsVisionOn > 0 ? `${stats.frameMsVisionOn} ms` : '—'} ·{' '}
          {stats.drawCallsVisionOn > 0 ? `${stats.drawCallsVisionOn} draws` : '—'}
        </dd>
        <dt>Frame (visión OFF)</dt>
        <dd>
          {stats.frameMsVisionOff > 0 ? `${stats.frameMsVisionOff} ms` : '—'} ·{' '}
          {stats.drawCallsVisionOff > 0 ? `${stats.drawCallsVisionOff} draws` : '—'}
        </dd>
        <dt>Δ coste visión</dt>
        <dd>
          {stats.frameMsVisionOn > 0 && stats.frameMsVisionOff > 0
            ? `${Number((stats.frameMsVisionOn - stats.frameMsVisionOff).toFixed(1))} ms (máx +8)`
            : '—'}
        </dd>
        <dt>Entidades</dt>
        <dd>{entityCount}</dd>
        <dt>Assets en caché</dt>
        <dd>{assetCache.size}</dd>
        <dt>Cámara</dt>
        <dd>{CAMERA_CONFIG.modes[cameraModeId].label}</dd>
        <dt>Calidad</dt>
        <dd>{QUALITY_CONFIG[quality].label}</dd>
        <dt>Colliders</dt>
        <dd>
          {physicsStats.colliders}{' '}
          <small className="debug-panel__detail">
            (fijos {physicsStats.collidersFixed} · cin. {physicsStats.collidersKinematic} · din.{' '}
            {physicsStats.collidersDynamic})
          </small>
        </dd>
        <dt>Cuerpos cinemáticos</dt>
        <dd>
          {physicsStats.kinematicBodies}{' '}
          <small className="debug-panel__detail">(objetivo ≤ 40)</small>
        </dd>
        <dt>Raycasts / frame</dt>
        <dd>
          {physicsStats.raycastsPerFrame}{' '}
          <small className="debug-panel__detail">(objetivo ≤ 40)</small>
        </dd>
        <dt>Física</dt>
        <dd>
          {physicsStats.physicsMs > 0 ? `${physicsStats.physicsMs} ms` : '—'}{' '}
          <small className="debug-panel__detail">(objetivo ≤ 2 ms)</small>
        </dd>
      </dl>
      <div className="debug-panel__toggles">
        <label>
          <input
            type="checkbox"
            checked={physicsDebugVisible}
            onChange={(event) => setPhysicsDebugVisible(event.target.checked)}
          />
          Físicas (wireframe)
        </label>
        <label>
          <input type="checkbox" checked={gridVisible} onChange={toggleGrid} />
          Grid del suelo
        </label>
        <label>
          <input type="checkbox" checked={colorblindMode} onChange={toggleColorblindMode} />
          Modo daltónico
        </label>
      </div>
    </aside>
  );
}
