/**
 * Calibration Station runtime registry (issue #6 part 4) — frame-mutable,
 * read-only for consumers, written by the `CalibrationStation` entities.
 * Mirrors the `damageVolumeRuntime` pattern: the scene/dev bridges read it
 * for observability without React renders. Never put this in a store.
 */

/** Per-frame observable state of one station. */
export interface CalibrationStationRuntime {
  id: string;
  /** Level the station belongs to (checkpoint payload `levelId`). */
  levelId: string;
  /** True while the 2 s calibration channel is in flight. */
  channeling: boolean;
  /** Progress 0..1 of the in-flight channel (0 when idle). */
  progress: number;
  /** Times the station completed a calibration this session. */
  completionCount: number;
}

const registry = new Map<string, CalibrationStationRuntime>();

export function registerCalibrationStation(runtime: CalibrationStationRuntime): void {
  registry.set(runtime.id, runtime);
}

export function unregisterCalibrationStation(id: string): void {
  registry.delete(id);
}

export function getCalibrationStation(id: string): CalibrationStationRuntime | undefined {
  return registry.get(id);
}

export function getCalibrationStations(): CalibrationStationRuntime[] {
  return [...registry.values()];
}
