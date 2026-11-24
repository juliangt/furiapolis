// ---------------------------------------------------------------------------
// Indicator rotation rules for the Diapasón (CHR-02 prompt, E07d part 2).
//
// Pure math, split out of `DiapasonTool.tsx` so it is unit-testable without
// pulling in three.js / R3F. The window of the ACTIVE slot stays flush with
// the body (rotation 0); inactive ones yaw away like shutters (60 deg).
// ---------------------------------------------------------------------------

/** Yaw (rad) of an active slot window: flush with the body. */
export const INDICATOR_ACTIVE_ROTATION_Z = 0;
/** Yaw (rad) of an inactive slot window: shuttered 60 deg to the side. */
export const INDICATOR_REST_ROTATION_Z = Math.PI / 3;
/** Yaw (rad) of the `ActiveSlotFlag` pointer (prompt: "rota 45°"). */
export const ACTIVE_FLAG_ROTATION_Z = Math.PI / 4;
/** Per-frame damping factor for the rotation transitions (1/s). */
export const INDICATOR_DAMP_LAMBDA = 12;

/** Per-indicator target yaw, in slot order (pure; unit-tested). */
export function indicatorTargetRotations(activeSlotIndex: number): [number, number, number] {
  return [0, 1, 2].map((i) =>
    i === activeSlotIndex ? INDICATOR_ACTIVE_ROTATION_Z : INDICATOR_REST_ROTATION_Z,
  ) as [number, number, number];
}
