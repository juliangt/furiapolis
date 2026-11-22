import { describe, expect, it, vi } from 'vitest';
import { TypedEventBus } from './event-bus';

interface TestEvents {
  ping: { value: number };
  pong: string;
}

describe('TypedEventBus', () => {
  it('delivers the typed payload to subscribers', () => {
    const bus = new TypedEventBus<TestEvents>();
    const handler = vi.fn();
    bus.on('ping', handler);

    bus.emit('ping', { value: 42 });

    expect(handler).toHaveBeenCalledExactlyOnceWith({ value: 42 });
  });

  it('supports multiple subscribers on the same event', () => {
    const bus = new TypedEventBus<TestEvents>();
    const first = vi.fn();
    const second = vi.fn();
    bus.on('pong', first);
    bus.on('pong', second);

    bus.emit('pong', 'hello');

    expect(first).toHaveBeenCalledWith('hello');
    expect(second).toHaveBeenCalledWith('hello');
  });

  it('stops delivering after unsubscribe', () => {
    const bus = new TypedEventBus<TestEvents>();
    const handler = vi.fn();
    const off = bus.on('ping', handler);

    off();
    bus.emit('ping', { value: 1 });

    expect(handler).not.toHaveBeenCalled();
  });

  it('fires a once handler exactly once', () => {
    const bus = new TypedEventBus<TestEvents>();
    const handler = vi.fn();
    bus.once('ping', handler);

    bus.emit('ping', { value: 1 });
    bus.emit('ping', { value: 2 });

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('isolates handler errors: the rest still run and the emitter is safe', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bus = new TypedEventBus<TestEvents>();
    const failing = vi.fn(() => {
      throw new Error('boom');
    });
    const surviving = vi.fn();
    bus.on('ping', failing);
    bus.on('ping', surviving);

    expect(() => bus.emit('ping', { value: 1 })).not.toThrow();
    expect(surviving).toHaveBeenCalledExactlyOnceWith({ value: 1 });
    expect(consoleError).toHaveBeenCalled();

    consoleError.mockRestore();
  });

  it('reports listener counts and clears everything', () => {
    const bus = new TypedEventBus<TestEvents>();
    const first = vi.fn();
    const second = vi.fn();
    bus.on('ping', first);
    bus.on('ping', second);

    expect(bus.listenerCount('ping')).toBe(2);
    expect(bus.listenerCount('pong')).toBe(0);

    bus.clear();
    expect(bus.listenerCount('ping')).toBe(0);
  });
});
