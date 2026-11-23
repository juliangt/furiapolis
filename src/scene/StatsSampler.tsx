import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useDebugStore, useVisionStore } from '@/core/store';
import { TimeWindowAverage } from './frameTimeStats';

/**
 * Muestreador de estadísticas de runtime (FPS, ms/frame, draw calls).
 * Vive DENTRO del Canvas (necesita useFrame/gl) y escribe en debugStore
 * a ~2 Hz; el panel HTML lee el store — así la UI nunca toca el bucle de
 * render y el store solo cambia cuando el valor cambia.
 *
 * FASE 6 (issue #5) — presupuesto de visión: además de las stats globales,
 * mantiene dos medias rodantes de ~1 s (una con visión ON y otra OFF) más el
 * último recuento de draw calls por modo, para que el DebugPanel muestre el
 * delta de coste del modo visión frente a su presupuesto de +8 ms @1080p.
 * El helper (`TimeWindowAverage`) es puro y está testeado en
 * `frameTimeStats.test.ts`; aquí solo se alimenta con datos ya medidos.
 */
const VISION_STATS_WINDOW_S = 1;

export function StatsSampler() {
  const reportStats = useDebugStore((state) => state.reportStats);
  const gl = useThree((state) => state.gl);
  const accumulator = useRef({ frames: 0, time: 0, maxDrawCalls: 0, elapsed: 0 });
  const visionOnFrameMs = useRef(new TimeWindowAverage(VISION_STATS_WINDOW_S));
  const visionOffFrameMs = useRef(new TimeWindowAverage(VISION_STATS_WINDOW_S));
  const lastDrawCalls = useRef({ on: 0, off: 0 });

  useFrame((_, delta) => {
    const acc = accumulator.current;
    acc.frames += 1;
    acc.time += delta;
    acc.elapsed += delta;
    // gl.info.render.calls se reinicia por frame: guardamos el máximo de la ventana.
    acc.maxDrawCalls = Math.max(acc.maxDrawCalls, gl.info.render.calls);
    if (acc.time < 0.5) return;

    const frameMs = (acc.time / acc.frames) * 1000;
    const visionActive = useVisionStore.getState().visionActive;
    // Rolling ~1 s average per vision mode: each ~0.5 s sample lands in the
    // bucket of the mode active during that window (time-weighted by design).
    if (visionActive) {
      visionOnFrameMs.current.push(frameMs, acc.elapsed);
      lastDrawCalls.current.on = acc.maxDrawCalls;
    } else {
      visionOffFrameMs.current.push(frameMs, acc.elapsed);
      lastDrawCalls.current.off = acc.maxDrawCalls;
    }

    reportStats({
      fps: Math.round(acc.frames / acc.time),
      frameMs: Number(frameMs.toFixed(1)),
      drawCalls: acc.maxDrawCalls,
      visionActive,
      frameMsVisionOn: Number(visionOnFrameMs.current.average.toFixed(1)),
      frameMsVisionOff: Number(visionOffFrameMs.current.average.toFixed(1)),
      drawCallsVisionOn: lastDrawCalls.current.on,
      drawCallsVisionOff: lastDrawCalls.current.off,
    });
    acc.frames = 0;
    acc.time = 0;
    acc.maxDrawCalls = 0;
  });

  return null;
}
