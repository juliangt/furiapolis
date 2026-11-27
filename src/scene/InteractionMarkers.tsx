import { useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { PerspectiveCamera } from 'three';
import { Matrix4 } from 'three';
import { MARKER_CONFIG } from '@/core/config';
import { getInteractables, interactionRuntime } from '@/core/systems/interaction';
import {
  setInteractionMarkers,
  type InteractionMarkerSnapshot,
} from '@/core/systems/interactionMarkers';
import { playerRuntime } from '@/entities/playerRuntime';
import { clampToEdge, distanceXZM, projectToScreen, selectNearestMarkers } from './interactionMarkerMath';

/**
 * Frame-driven marker projection (issue #91 phase 1, AC1) — the scene
 * counterpart of `ui/InteractionMarkers`, mirroring `InteractionSystem`:
 *
 * Each frame: build the camera view-projection matrix, pick the nearest
 * registered interactables (`selectNearestMarkers` — drops the hovered one,
 * the bottom prompt covers it, and anything beyond the display range), then
 * project each to pixel coordinates with edge clamping for off-screen
 * indicators. Results are written into the module-level runtime
 * (`setInteractionMarkers`); zero React state on this path (AGENTS.md
 * rule 1) — the HUD polls the runtime version at a low rate.
 */
export function InteractionMarkers() {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const viewport = useThree((state) => state.size);
  // Scratch view-projection matrix (three.js interop mutation).
  const viewProjection = useMemo(() => new Matrix4(), []);

  useFrame(() => {
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const vp = viewProjection.elements;
    const width = viewport.width;
    const height = viewport.height;
    const playerX = playerRuntime.position.x;
    const playerZ = playerRuntime.position.z;

    const candidates = getInteractables();
    const nearest = selectNearestMarkers(
      candidates.map((candidate) => ({
        id: candidate.id,
        x: candidate.position[0],
        y: candidate.position[1],
        z: candidate.position[2],
      })),
      playerX,
      playerZ,
      // The hovered interactable is already covered by the bottom prompt.
      interactionRuntime.promptId,
      MARKER_CONFIG.maxDistanceM,
      MARKER_CONFIG.maxMarkers,
    );

    const byId = new Map(candidates.map((candidate) => [candidate.id, candidate]));
    const snapshots: InteractionMarkerSnapshot[] = nearest.map((source) => {
      const candidate = byId.get(source.id);
      const projected = projectToScreen(
        source.x,
        source.y,
        source.z,
        vp,
        width,
        height,
      );
      const clamped = clampToEdge(
        projected.screenX,
        projected.screenY,
        projected.onScreen,
        width,
        height,
        MARKER_CONFIG.edgeMarginPx,
        {
          // Issue #190: keep labels inside the viewport and clear of the
          // top-left HUD strip / bottom slot bar.
          labelWidthPx: MARKER_CONFIG.labelWidthPx,
          topLeftSafeWidthPx: MARKER_CONFIG.topLeftSafeWidthPx,
          topLeftSafeHeightPx: MARKER_CONFIG.topLeftSafeHeightPx,
          bottomSafePx: MARKER_CONFIG.bottomSafePx,
        },
      );
      return {
        id: source.id,
        name: candidate?.name ?? source.id,
        action: candidate?.action ?? '',
        screenX: clamped.screenX,
        screenY: clamped.screenY,
        onScreen: clamped.onScreen,
        rotationDeg: clamped.rotationDeg,
        labelSide: clamped.labelSide,
        distanceM: distanceXZM(source.x, source.z, playerX, playerZ),
      };
    });

    setInteractionMarkers(snapshots);
  });

  return null;
}
