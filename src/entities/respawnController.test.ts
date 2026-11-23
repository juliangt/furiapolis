import { describe, expect, it } from 'vitest';
import { createRespawnMachine, notifyFall, tickRespawn } from './respawnController';

describe('respawn state machine', () => {
  it('starts alive with a zeroed timer', () => {
    const m = createRespawnMachine();
    expect(m).toEqual({ phase: 'alive', timer: 0 });
  });

  it('pins dead immediately on fall', () => {
    const m = createRespawnMachine();
    expect(notifyFall(m)).toBe('pin-dead');
    expect(m.phase).toBe('dead');
    expect(m.timer).toBe(0);
  });

  it('does not teleport before the dead window elapses', () => {
    const m = createRespawnMachine();
    notifyFall(m);
    expect(tickRespawn(m, 0.2, 0.5)).toBeNull();
    expect(tickRespawn(m, 0.2, 0.5)).toBeNull();
    expect(m.phase).toBe('dead');
  });

  it('teleports exactly once when the dead window elapses, then stays alive', () => {
    const m = createRespawnMachine();
    notifyFall(m);
    tickRespawn(m, 0.3, 0.5);
    expect(tickRespawn(m, 0.25, 0.5)).toBe('teleport');
    expect(m.phase).toBe('alive');
    expect(tickRespawn(m, 10, 0.5)).toBeNull();
  });

  it('is idempotent: a second kill volume cannot restart the dead window', () => {
    const m = createRespawnMachine();
    notifyFall(m);
    tickRespawn(m, 0.4, 0.5);
    expect(notifyFall(m)).toBeNull();
    // Timer keeps accumulating → still teleports on the first schedule.
    expect(tickRespawn(m, 0.2, 0.5)).toBe('teleport');
  });

  it('supports back-to-back falls after respawn', () => {
    const m = createRespawnMachine();
    notifyFall(m);
    tickRespawn(m, 0.5, 0.5);
    expect(notifyFall(m)).toBe('pin-dead');
    expect(tickRespawn(m, 0.5, 0.5)).toBe('teleport');
    expect(m.phase).toBe('alive');
  });

  it('never emits teleport while alive regardless of elapsed time', () => {
    const m = createRespawnMachine();
    tickRespawn(m, 60, 0.5);
    expect(m.phase).toBe('alive');
    expect(tickRespawn(m, 60, 0.5)).toBeNull();
  });
});
