import { describe, expect, it } from 'vitest';
import {
  clampToEdge,
  distanceXZM,
  projectToScreen,
  selectNearestMarkers,
} from './interactionMarkerMath';

/** Identity view-projection (camera at origin looking down -Z, no transform). */
const IDENTITY_VP = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** Perspective view-projection for a camera at origin looking down -Z. */
function perspectiveVP(fovYRad: number, aspect: number): number[] {
  const f = 1 / Math.tan(fovYRad / 2);
  const near = 0.1;
  const far = 100;
  // Column-major three.js layout: columns m[0..3], m[4..7], ...
  return [
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) / (near - far), -1,
    0, 0, (2 * far * near) / (near - far), 0,
  ];
}

describe('distanceXZM', () => {
  it('measures on the XZ plane only', () => {
    expect(distanceXZM(0, 0, 3, 4)).toBe(5);
  });
});

describe('projectToScreen', () => {
  it('maps the viewport center point to center pixels', () => {
    // Perspective: NDC (0,0) at world origin on the -Z axis.
    const vp = perspectiveVP(Math.PI / 2, 1);
    const result = projectToScreen(0, 0, -5, vp, 800, 600);
    expect(result.screenX).toBeCloseTo(400, 5);
    expect(result.screenY).toBeCloseTo(300, 5);
    expect(result.onScreen).toBe(true);
  });

  it('keeps Y CSS-style (NDC up maps to smaller pixel y)', () => {
    const vp = perspectiveVP(Math.PI / 2, 1);
    const up = projectToScreen(0, 2, -5, vp, 800, 600);
    const down = projectToScreen(0, -2, -5, vp, 800, 600);
    expect(up.screenY).toBeLessThan(300);
    expect(down.screenY).toBeGreaterThan(300);
    expect(up.onScreen).toBe(true);
  });

  it('flags points outside the viewport as off-screen', () => {
    const vp = perspectiveVP(Math.PI / 2, 1);
    const farRight = projectToScreen(50, 0, -5, vp, 800, 600);
    expect(farRight.screenX).toBeGreaterThan(800);
    expect(farRight.onScreen).toBe(false);
  });

  it('mirrors points behind the camera and marks them off-screen', () => {
    const vp = perspectiveVP(Math.PI / 2, 1);
    const behind = projectToScreen(2, 0, 5, vp, 800, 600);
    expect(behind.onScreen).toBe(false);
    // Mirrored through center: world +X behind the camera must project to
    // the LEFT half of the screen (matching what the player perceives).
    expect(behind.screenX).toBeLessThan(400);
  });

  it('survives a degenerate clip w near zero without NaN', () => {
    const result = projectToScreen(0, 0, 0, IDENTITY_VP, 800, 600);
    expect(Number.isFinite(result.screenX)).toBe(true);
    expect(Number.isFinite(result.screenY)).toBe(true);
  });
});

describe('clampToEdge', () => {
  it('passes on-screen points through with rotation 0', () => {
    const result = clampToEdge(120, 90, true, 800, 600, 48);
    expect(result).toEqual({ screenX: 120, screenY: 90, onScreen: true, rotationDeg: 0, labelSide: 'right' });
  });

  it('clamps an off-screen right point to the right border pointing right', () => {
    const result = clampToEdge(2000, 300, false, 800, 600, 48);
    expect(result.onScreen).toBe(false);
    expect(result.screenX).toBeCloseTo(800 - 48, 5);
    expect(result.screenY).toBeCloseTo(300, 5);
    expect(result.rotationDeg).toBeCloseTo(90, 5);
  });

  it('clamps an above-viewport point to the top border pointing up', () => {
    const result = clampToEdge(400, -500, false, 800, 600, 48);
    expect(result.screenX).toBeCloseTo(400, 5);
    expect(result.screenY).toBeCloseTo(48, 5);
    expect(result.rotationDeg).toBeCloseTo(0, 5);
  });

  it('rotates a diagonal point along its center ray', () => {
    // Same offset on both axes: 45 deg down-right.
    const result = clampToEdge(1400, 1300, false, 800, 600, 48);
    expect(result.rotationDeg).toBeCloseTo(135, 5);
  });
});

describe('clampToEdge label side + safe areas (issue #190)', () => {
  const safe = { labelWidthPx: 150, topLeftSafeWidthPx: 220, topLeftSafeHeightPx: 56, bottomSafePx: 96 };

  it('flips the label to the LEFT for a right-edge clamped marker', () => {
    const result = clampToEdge(2000, 300, false, 800, 600, 48, safe);
    expect(result.labelSide).toBe('left');
  });

  it('flips the label to the LEFT for an on-screen marker whose label would clip the right edge', () => {
    // Diamond at x=700: 700 + 150 > 800 - 48 → label cannot extend rightward.
    const result = clampToEdge(700, 300, true, 800, 600, 48, safe);
    expect(result.onScreen).toBe(true);
    expect(result.labelSide).toBe('left');
  });

  it('keeps the label on the RIGHT when there is room', () => {
    const result = clampToEdge(400, 300, true, 800, 600, 48, safe);
    expect(result.labelSide).toBe('right');
    const edge = clampToEdge(400, -500, false, 800, 600, 48, safe);
    expect(edge.labelSide).toBe('right');
  });

  it('keeps edge-clamped markers above the bottom slot bar', () => {
    // Off-screen below → clamped to bottom border 600-48=552, then lifted
    // above the 96 px slot bar.
    const result = clampToEdge(400, 1200, false, 800, 600, 48, safe);
    expect(result.screenY).toBeCloseTo(600 - 96, 5);
    expect(result.rotationDeg).toBeCloseTo(180, 5);
  });

  it('pushes markers below the top-left HUD strip inside its column', () => {
    // Off-screen above-left: clamps near the top-left corner inside the
    // 220 px strip column → y is pushed to the strip's bottom edge.
    const result = clampToEdge(-400, -800, false, 800, 600, 48, safe);
    expect(result.screenX).toBeLessThan(220);
    expect(result.screenY).toBeCloseTo(56, 5);
  });

  it('defaults to plain border-margin behavior without safe areas', () => {
    // dx=1600, dy=900 → clamps via the X border: (752, 498).
    const result = clampToEdge(2000, 1200, false, 800, 600, 48);
    expect(result.screenX).toBeCloseTo(752, 5);
    expect(result.screenY).toBeCloseTo(498, 5);
    expect(result.labelSide).toBe('right');
  });
});

describe('selectNearestMarkers', () => {
  const sources = [
    { id: 'a', x: 2, y: 0, z: 0 },
    { id: 'b', x: 10, y: 0, z: 0 },
    { id: 'c', x: 5, y: 0, z: 0 },
    { id: 'd', x: 200, y: 0, z: 0 },
  ];

  it('drops the hovered candidate, beyond-range ones, and caps the count', () => {
    const picked = selectNearestMarkers(sources, 0, 0, null, 50, 2);
    expect(picked.map((s) => s.id)).toEqual(['a', 'c']);
  });

  it('hides the currently hovered interactable', () => {
    const picked = selectNearestMarkers(sources, 0, 0, 'a', 50, 4);
    expect(picked.map((s) => s.id)).not.toContain('a');
    expect(picked.map((s) => s.id)).toEqual(['c', 'b']);
  });

  it('returns nothing when everything is out of range', () => {
    expect(selectNearestMarkers(sources, 0, 0, null, 1, 4)).toEqual([]);
  });
});
