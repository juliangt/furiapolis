import { useEffect, useMemo } from 'react';
import { CanvasTexture } from 'three';
import {
  clockPlateText,
  clockPointerAngle,
  clockTickAngles,
} from '@/core/systems/tenHourClock';

/**
 * CLOCK SIGN — diegetic Ten-Hour Clock face (GDD §1/§3/§6, issue #134
 * decision A). Same graybox plate family as `LevelSign`, but the canvas
 * texture carries the clock: the face label (catalog-resolved) plus a dial
 * with ten ticks and a pointer at the cycle hour.
 *
 * Mounts:
 *  - one plate beside each level's spawn cota sign (the campaign reads one
 *    full cycle of the Reloj de Diez Horas as it ascends, #134 A);
 *  - the Obelisco Cronométrico base face (access plaza, level-08);
 *  - the Mediador ending's recalibrated face (hora 0, "ciclo nuevo").
 *
 * Dial geometry (tick/pointer angles) is pure math in
 * `core/systems/tenHourClock.ts` — this file is only canvas + composition.
 */

const PLATE_RADIUS = 62; // dial radius in canvas px

/** Draw the clock plate: label line on top, dial centered below-left. */
function createClockTexture(label: string, pointerAngle: number, ticks: number[]): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#181410';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#e8a94f';
    ctx.lineWidth = 12;
    ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);

    // Dial (right side): ten ticks + pointer, brass on dark.
    const cx = canvas.width - 150;
    const cy = canvas.height / 2;
    ctx.lineWidth = 6;
    for (const angle of ticks) {
      const inner = PLATE_RADIUS - 16;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * PLATE_RADIUS, cy + Math.sin(angle) * PLATE_RADIUS);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#e8a94f';
    ctx.fill();
    // Pointer: bold line from the hub out to the tick ring.
    ctx.strokeStyle = '#ffd98f';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(pointerAngle) * (PLATE_RADIUS - 22), cy + Math.sin(pointerAngle) * (PLATE_RADIUS - 22));
    ctx.stroke();

    // Label (left side), shrink-to-fit like the cota plates.
    const maxWidth = canvas.width - 400;
    let fontPx = 72;
    ctx.fillStyle = '#e8a94f';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    do {
      ctx.font = `bold ${fontPx}px monospace`;
      fontPx -= 4;
    } while (fontPx > 20 && ctx.measureText(label).width > maxWidth);
    ctx.fillText(label, 320, canvas.height / 2 + 8);
  }
  return canvas;
}

export interface ClockSignProps {
  /** Face value (0..9) — validated by the pure module's tests. */
  hour: number;
  /** Mediador ending variant: recalibrated face (hora 0, ciclo nuevo). */
  recalibrated?: boolean;
  position: [number, number, number];
  rotationY?: number;
}

export function ClockSign({ hour, recalibrated = false, position, rotationY = 0 }: ClockSignProps) {
  const label = clockPlateText(hour, recalibrated);
  // Canvas is DOM-bound: node-render tests (no `document`) get the geometry
  // only — the texture simply stays null there (same contract as the kit
  // loaders' headless path).
  const texture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    return new CanvasTexture(createClockTexture(label, clockPointerAngle(recalibrated ? 0 : hour), clockTickAngles()));
  }, [label, hour, recalibrated]);
  // The canvas texture is owned by this sign instance (NOT the shared GLTF
  // cache): dispose on unmount or every level switch leaks one texture.
  useEffect(() => () => texture?.dispose(), [texture]);
  return (
    <group position={position} rotation-y={rotationY}>
      {/* Plate frame (graybox — same family as LevelSign). */}
      <mesh castShadow>
        <boxGeometry args={[2.4, 0.7, 0.12]} />
        <meshStandardMaterial color="#2a2620" roughness={0.7} metalness={0.3} />
      </mesh>
      {/* Clock face texture. */}
      <mesh position={[0, 0, 0.07]}>
        <planeGeometry args={[2.2, 0.55]} />
        <meshStandardMaterial map={texture ?? undefined} />
      </mesh>
    </group>
  );
}
