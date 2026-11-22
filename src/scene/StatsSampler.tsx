import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useDebugStore } from '@/core/store';

/**
 * Muestreador de estadísticas de runtime (FPS, ms/frame, draw calls).
 * Vive DENTRO del Canvas (necesita useFrame/gl) y escribe en debugStore
 * a ~2 Hz; el panel HTML lee el store — así la UI nunca toca el bucle de
 * render y el store solo cambia cuando el valor cambia.
 */
export function StatsSampler() {
  const reportStats = useDebugStore((state) => state.reportStats);
  const gl = useThree((state) => state.gl);
  const accumulator = useRef({ frames: 0, time: 0, maxDrawCalls: 0 });

  useFrame((_, delta) => {
    const acc = accumulator.current;
    acc.frames += 1;
    acc.time += delta;
    // gl.info.render.calls se reinicia por frame: guardamos el máximo de la ventana.
    acc.maxDrawCalls = Math.max(acc.maxDrawCalls, gl.info.render.calls);
    if (acc.time < 0.5) return;

    reportStats({
      fps: Math.round(acc.frames / acc.time),
      frameMs: Number(((acc.time / acc.frames) * 1000).toFixed(1)),
      drawCalls: acc.maxDrawCalls,
    });
    acc.frames = 0;
    acc.time = 0;
    acc.maxDrawCalls = 0;
  });

  return null;
}
