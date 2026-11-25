/**
 * core/audio — procedural audio module (SPEC 12, v0).
 *
 * Usage: `attachAudio(window)` once at app entry; play declarative tones via
 * the bus hooks (event-driven) or `audioEngine.playTone(spec, bus)`.
 */
export { AudioEngine, audioEngine, type AudioEventTarget } from './engine';
export { HeartbeatScheduler, heartbeatIntensity } from './heartbeat';
export { AmbienceScheduler } from './ambience';
export { MurmurScheduler, hashSeed, murmurPlan, type MurmurChannel, type MurmurPlanInput, type MurmurSyllable } from './murmur';
export * from './tones';
export { attachAudio, type AudioHooksOptions } from './hooks';
export {
  SpatialEmitterMixer,
  distanceGain,
  selectSpatialEmitters,
  stereoPan,
  type SpatialCandidate,
  type SpatialEmitterTarget,
  type SpatialListener,
  type SpatialVoiceEngine,
} from './spatial';
export {
  VoiceBudget,
  VOICE_PRIORITY_RANK,
  type VoicePriority,
} from './voiceBudget';
