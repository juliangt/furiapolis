/**
 * core/audio — procedural audio module (SPEC 12, v0).
 *
 * Usage: `attachAudio(window)` once at app entry; play declarative tones via
 * the bus hooks (event-driven) or `audioEngine.playTone(spec, bus)`.
 */
export { AudioEngine, audioEngine, type AudioEventTarget } from './engine';
export { HeartbeatScheduler, heartbeatIntensity } from './heartbeat';
export * from './tones';
export { attachAudio, type AudioHooksOptions } from './hooks';
