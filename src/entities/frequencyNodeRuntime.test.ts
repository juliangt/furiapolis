import { beforeEach, describe, expect, it } from 'vitest';
import type { ReceptorEffect } from '@/core/systems/frequency';
import {
  frequencyNodeRegistry,
  getFrequencyNode,
  getFrequencyNodes,
  setEmitterActive,
  setReceiverBusy,
  setReceiverCurrentEffect,
  toFrequencyNodeDef,
  type FrequencyNodeRuntime,
} from './frequencyNodeRuntime';

function register(overrides: Partial<FrequencyNodeRuntime> & Pick<FrequencyNodeRuntime, 'id' | 'kind'>) {
  const runtime: FrequencyNodeRuntime = {
    bands: ['baja'],
    acceptsZeroHz: false,
    hz: 0,
    effects: {},
    range: undefined,
    position: [0, 1, 0],
    active: overrides.kind === 'emitter',
    busy: false,
    currentEffect: null,
    ...overrides,
  };
  frequencyNodeRegistry.set(runtime.id, runtime);
  return runtime;
}

describe('frequencyNodeRuntime', () => {
  beforeEach(() => {
    frequencyNodeRegistry.clear();
  });

  it('registers and looks up nodes by id', () => {
    register({ id: 'em.1', kind: 'emitter' });
    expect(getFrequencyNode('em.1')?.kind).toBe('emitter');
    expect(getFrequencyNode('missing')).toBeUndefined();
    expect(getFrequencyNodes()).toHaveLength(1);
  });

  it('setEmitterActive toggles only live emitters', () => {
    register({ id: 'em.1', kind: 'emitter' });
    register({ id: 'rx.1', kind: 'receiver' });
    expect(setEmitterActive('em.1', false)).toBe(true);
    expect(getFrequencyNode('em.1')?.active).toBe(false);
    expect(setEmitterActive('rx.1', false)).toBe(false);
    expect(setEmitterActive('missing', false)).toBe(false);
  });

  it('setReceiverBusy rejects emitters', () => {
    register({ id: 'rx.1', kind: 'receiver' });
    register({ id: 'em.1', kind: 'emitter' });
    expect(setReceiverBusy('rx.1', true)).toBe(true);
    expect(setReceiverBusy('em.1', true)).toBe(false);
  });

  it('setReceiverCurrentEffect sets and clears the effect on receivers only', () => {
    const effect: ReceptorEffect = { targetState: 'open', onInjected: 'floodgate.open' };
    register({ id: 'rx.1', kind: 'receiver' });
    register({ id: 'em.1', kind: 'emitter' });
    expect(setReceiverCurrentEffect('rx.1', effect)).toBe(true);
    expect(getFrequencyNode('rx.1')?.currentEffect).toBe(effect);
    // Clearing with null restores the idle state.
    expect(setReceiverCurrentEffect('rx.1', null)).toBe(true);
    expect(getFrequencyNode('rx.1')?.currentEffect).toBeNull();
    // Emitters and unknown ids are rejected.
    expect(setReceiverCurrentEffect('em.1', effect)).toBe(false);
    expect(setReceiverCurrentEffect('missing', effect)).toBe(false);
    expect(getFrequencyNode('em.1')?.currentEffect).toBeNull();
  });

  it('toFrequencyNodeDef maps runtime to the pure system def shape', () => {
    register({ id: 'em.1', kind: 'emitter', hz: 18.5 });
    register({ id: 'rx.1', kind: 'receiver', bands: ['media', 'alta'], range: 9 });
    const emitterDef = toFrequencyNodeDef(getFrequencyNode('em.1')!);
    expect(emitterDef).toEqual({
      id: 'em.1',
      role: 'emisor',
      bandsAccepted: undefined,
      baseHz: 18.5,
      effectByBand: {},
      range: undefined,
    });
    const receiverDef = toFrequencyNodeDef(getFrequencyNode('rx.1')!);
    expect(receiverDef.role).toBe('receptor');
    expect(receiverDef.bandsAccepted).toEqual(['media', 'alta']);
    expect(receiverDef.baseHz).toBeUndefined();
    expect(receiverDef.range).toBe(9);
  });
});
