import { CAMERA_CONFIG, FREQUENCY_CONFIG, QUALITY_CONFIG, renderBudgetForLevel } from '@/core/config';
import { gameEvents } from '@/core/events';
import type { StoryBeat } from '@/core/systems/story';
import {
  selectEntityCount,
  useCampaignStore,
  useDebugStore,
  useGameStore,
  useHarmonyStore,
  useSettingsStore,
  useStoryStore,
  useToolStore,
} from '@/core/store';
import { assetCache } from '@/assets-pipeline/loaders/AssetCache';
import { Fragment, useEffect, useState } from 'react';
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
 * Dev-only story fixture (issue #41 part 3 verification): two beats with
 * fake zone triggers, fired from the buttons below. They exercise timing
 * (RF-093), skip (interact) and FIFO queueing (the second button fires
 * while the first is still playing). Lines are catalog keys (RF-109) —
 * dev-only entries in the dictionary, same convention as `balance.demo.*`.
 */
const DEV_STORY_BEATS: StoryBeat[] = [
  {
    id: 'dev.beat.clara',
    levelId: 'level-01',
    channel: 'clara-tube',
    trigger: { kind: 'zone', volumeId: 'dev.zone.clara' },
    lines: ['story.dev.clara.1', 'story.dev.clara.2'],
    unique: false,
  },
  {
    id: 'dev.beat.vance',
    levelId: 'level-01',
    channel: 'vance-screen',
    trigger: { kind: 'zone', volumeId: 'dev.zone.vance' },
    lines: ['story.dev.vance.1'],
    unique: false,
  },
];

/** Loaded-once flag: re-calling setStoryLevel mid-beat would drop the queue. */
let devStoryLoaded = false;

/**
 * Fires one dev fixture beat through the real bus path (storyStore). When
 * the N1 level composition has registered the REAL beats (E09b part 6), the
 * buttons trigger those instead of overwriting the registry: Clara through
 * her zone volume and Vance through the `puzzle:solved` bus event (the same
 * signal `saveStore.markPuzzleSolved` emits — bus-only, no save write).
 */
function fireDevStoryBeat(who: 'clara' | 'vance'): void {
  if (useStoryStore.getState().levelId === 'level-01') {
    if (who === 'clara') gameEvents.emit('trigger:entered', { id: 'zone.n1.anden' });
    else gameEvents.emit('puzzle:solved', { puzzleId: 'PUZ-01-C' });
    return;
  }
  if (!devStoryLoaded) {
    useStoryStore.getState().setStoryLevel('level-01', DEV_STORY_BEATS);
    devStoryLoaded = true;
  }
  gameEvents.emit('trigger:entered', { id: who === 'clara' ? 'dev.zone.clara' : 'dev.zone.vance' });
}

/**
 * Dev-only interlude trigger (issue #41 part 5 verification): emits the
 * decision event the real valve flow produces — WITHOUT recording a
 * balance decision — so the Confitería interlude runs end to end (slot
 * grant, scripted camera, Clara line, persistence) without playing N2
 * (index 2 = the Válvula #2 decision, the registry's only entry).
 */
function fireDevInterlude(): void {
  // The registry matches on the COMPOSED level id; the N2 entry is the only
  // one, so aim the conductor at level-02 for this synchronous emit (dev-only
  // bridge — the real flow runs inside level-02's composition) and restore
  // immediately after.
  const previous = useCampaignStore.getState().levelId;
  useCampaignStore.setState({ levelId: 'level-02' });
  gameEvents.emit('balance:decision-confirmed', {
    index: 2,
    side: 'cristal',
    cristal: 1,
    hierro: 0,
  });
  useCampaignStore.setState({ levelId: previous });
}

/**
 * Dev-only pulse trigger (issue #121 verification): emits a REAL
 * `pulse:released` at the first registered calibration station (or the
 * world origin as fallback), so the pulse effects (reveal outline E-④,
 * fog, watcher stun) can be inspected without the 0.6 s hold. Same
 * `window.__scene` dev bridge as `countDecorationDraws`.
 */
function fireDevPulseReveal(): void {
  const scene = (window as unknown as Record<string, unknown>).__scene as
    | { traverse?: (cb: (obj: unknown) => void) => void }
    | undefined;
  let origin = { x: 0, y: 0, z: 0 };
  if (scene?.traverse) {
    scene.traverse((obj) => {
      if (origin.x !== 0 || origin.y !== 0 || origin.z !== 0) return;
      const named = obj as { name?: string; matrixWorld?: { elements?: number[] } };
      const elements = named.matrixWorld?.elements;
      if (named.name?.startsWith('calibration-station-') && elements) {
        // Column-major matrixWorld: translation lives in elements 12/13/14.
        origin = { x: elements[12], y: elements[13], z: elements[14] };
      }
    });
  }
  gameEvents.emit('pulse:released', { origin, radius: FREQUENCY_CONFIG.pulse.radius });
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
  // Draw-call budget (issue #47 phase 3): per-level ceiling from perf config.
  const drawBudget = renderBudgetForLevel(useCampaignStore.getState().levelId);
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
  // RNF-012 extended sections (issue #20 part 6): Diapasón state, Estabilidad
  // and the enemy FSM mirror — all read-only store reads.
  const tool = useToolStore((state) => state);
  const stability = useHarmonyStore((state) => state.stability);
  const feedbackTier = useHarmonyStore((state) => state.feedback);
  const desynced = useHarmonyStore((state) => state.desynced);
  const enemyFsmStates = useDebugStore((state) => state.enemyFsmStates);
  const enemyFsmIds = Object.keys(enemyFsmStates).sort();

  // Dev-only tool (issue #119, SPEC 11 §2): never rendered in the
  // production build, regardless of the debugStore panel flag.
  if (!visible || !import.meta.env.DEV) return null;

  return (
    <aside className="debug-panel">
      <h2 className="debug-panel__title">Diagnóstico</h2>
      <dl className="debug-panel__grid">
        <dt>FPS</dt>
        <dd>{stats.fps}</dd>
        <dt>Frame</dt>
        <dd>{stats.frameMs} ms</dd>
        <dt>Draw calls</dt>
        <dd>
          {stats.drawCalls}
          <small
            className="debug-panel__detail"
            style={{ color: stats.drawCalls > drawBudget ? '#ff7b6b' : undefined }}
          >
            {' '}
            (budget ≤ {drawBudget}
            {stats.drawCalls > drawBudget ? ' — OVER' : ''})
          </small>
        </dd>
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

      {/* RNF-012 (issue #20 part 6): the three live sections the extended
          panel adds — Diapasón state, Estabilidad and enemy FSM phases.
          All read-only store mirrors; no ui → entities imports (the FSM map
          is fed by the `enemy:fsm-changed` bus edge via debugStore). */}
      <h3 className="debug-panel__section">Diapasón</h3>
      <dl className="debug-panel__grid">
        <dt>Modo</dt>
        <dd>{tool.mode}</dd>
        <dt>Ranura activa</dt>
        <dd>{tool.activeSlotIndex + 1} / {tool.slots.length}</dd>
        <dt>Ranuras liberadas</dt>
        <dd>{tool.slots.filter((slot) => slot.kind !== 'locked').length} / {tool.slots.length}</dd>
        <dt>Captura</dt>
        <dd>
          {tool.capture.active
            ? `${Math.round(tool.capture.progress * 100)}% · ${tool.capture.sourceId ?? '—'}`
            : '—'}
        </dd>
        <dt>Bloqueo (Vigía)</dt>
        <dd>{tool.lock.locked ? 'ACTIVO' : 'off'}</dd>
      </dl>

      <h3 className="debug-panel__section">Estabilidad</h3>
      <dl className="debug-panel__grid">
        <dt>Valor</dt>
        <dd>{stability} / 100</dd>
        <dt>Nivel de feedback</dt>
        <dd>{feedbackTier.tier}</dd>
        <dt>Desincronizado</dt>
        <dd>{desynced ? 'SÍ' : 'no'}</dd>
      </dl>

      <h3 className="debug-panel__section">Enemigos (FSM)</h3>
      {enemyFsmIds.length === 0 ? (
        <p className="debug-panel__detail">sin enemigos registrados</p>
      ) : (
        <dl className="debug-panel__grid">
          {enemyFsmIds.map((id) => (
            <Fragment key={id}>
              <dt>
                {enemyFsmStates[id].kind} · {id}
              </dt>
              <dd>{enemyFsmStates[id].state}</dd>
            </Fragment>
          ))}
        </dl>
      )}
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
      {import.meta.env.DEV && (
        <div className="debug-panel__toggles">
          <button type="button" onClick={() => fireDevStoryBeat('clara')}>
            Narrativa: beat de Clara (N1)
          </button>
          <button type="button" onClick={() => fireDevStoryBeat('vance')}>
            Narrativa: beat de Vance (encola)
          </button>
          <button type="button" onClick={fireDevInterlude}>
            Narrativa: interludio Confitería
          </button>
          <button type="button" onClick={fireDevPulseReveal}>
            Pulso: revelar mecanismos (dev)
          </button>
        </div>
      )}
    </aside>
  );
}
