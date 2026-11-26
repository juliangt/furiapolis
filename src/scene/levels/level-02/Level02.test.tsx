import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The composition unit under test is the DATA WIRING: Level02 maps the
// level-02.data arrays onto the shared levelFramework pieces. All heavy
// three.js/R3F children are mocked at the module boundary; the level data
// modules stay REAL so the assertions check actual manifest content.
const { calls, recorded } = vi.hoisted(() => {
  const calls: Record<string, unknown[][]> = {};
  const recorded =
    (name: string) =>
    (...args: unknown[]): null => {
      (calls[name] ??= []).push(args);
      return null;
    };
  return { calls, recorded };
}) as {
  calls: Record<string, unknown[][]>;
  recorded: (name: string) => (...args: unknown[]) => null;
};

vi.mock('@/entities', () => ({
  BalanceValve: recorded('BalanceValve'),
  CalibrationStation: recorded('CalibrationStation'),
  DamageVolume: recorded('DamageVolume'),
  DamageVolumeCoordinator: recorded('DamageVolumeCoordinator'),
  FrequencyNode: recorded('FrequencyNode'),
  KillVolume: recorded('KillVolume'),
  Player: recorded('Player'),
  TriggerVolume: recorded('TriggerVolume'),
}));

vi.mock('../levelFramework', () => ({
  LevelAmbience: recorded('LevelAmbience'),
  LevelDecoration: recorded('LevelDecoration'),
  LevelDevBridge: recorded('LevelDevBridge'),
  LevelFloors: recorded('LevelFloors'),
  LevelFrequencySystems: recorded('LevelFrequencySystems'),
  LevelKit: recorded('LevelKit'),
  LevelSign: recorded('LevelSign'),
  LevelSpawn: recorded('LevelSpawn'),
  LevelToolBridge: recorded('LevelToolBridge'),
}));

vi.mock('../balanceParams', () => ({
  useBalanceScaledParams: (levelIndex: number) => {
    (calls.balanceParams ??= []).push([levelIndex]);
    return { steamDensity: 1, lampEmissive: 1 };
  },
}));

vi.mock('./PistonClimb', () => ({ PistonClimb: recorded('PistonClimb') }));
vi.mock('./BoilerPressure', () => ({ BoilerPressure: recorded('BoilerPressure') }));
vi.mock('./MasterValve', () => ({ MasterValve: recorded('MasterValve') }));

import {
  LEVEL_02,
  LEVEL_02_BALANCE_VALVE,
  LEVEL_02_DAMAGE_VOLUMES,
  LEVEL_02_DECORATION,
  LEVEL_02_FLOORS,
  LEVEL_02_KILL_VOLUMES,
  LEVEL_02_KIT,
  LEVEL_02_LANDMARKS,
  LEVEL_02_NODES,
  LEVEL_02_SIGNS,
  LEVEL_02_STATIONS,
  LEVEL_02_TRIGGER_VOLUMES,
  LEVEL_02_VALVE_TRIGGER,
  SPAWN,
} from './level-02.data';
import { Level02 } from './Level02';

beforeEach(() => {
  for (const key of Object.keys(calls)) delete calls[key];
});

describe('Level02 composition (data wiring, E10)', () => {
  it('renders all shared pieces from the real level-02 data arrays', () => {
    renderToStaticMarkup(createElement(Level02));

    // Spawn + ambience get the level definition and the spawn point.
    expect(calls.LevelSpawn?.[0]?.[0]).toEqual({ level: LEVEL_02, position: SPAWN });
    expect(calls.LevelAmbience).toHaveLength(1);

    // Layout pieces map the full arrays (no dropped entries).
    const firstProps = (name: string) => calls[name]?.[0]?.[0] as Record<string, unknown>;
    expect(firstProps('LevelFloors').slabs).toBe(LEVEL_02_FLOORS);
    expect(firstProps('LevelKit').pieces).toBe(LEVEL_02_KIT);
    expect(firstProps('LevelDecoration').runs).toBe(LEVEL_02_DECORATION);
    expect(firstProps('LevelDevBridge').landmarks).toBe(LEVEL_02_LANDMARKS);

    // Systems + puzzles mounted exactly once each.
    expect(calls.LevelFrequencySystems).toHaveLength(1);
    expect(calls.PistonClimb).toHaveLength(1);
    expect(calls.BoilerPressure).toHaveLength(1);
    expect(calls.MasterValve).toHaveLength(1);
    expect(calls.DamageVolumeCoordinator).toHaveLength(1);
    expect(calls.LevelToolBridge).toHaveLength(1);
  });

  it('scales ambience fog with the La Balanza steam-leak decision (SPEC 05 §4.2)', () => {
    renderToStaticMarkup(createElement(Level02));
    expect(calls.balanceParams).toEqual([[2]]);
    const ambience = (
      calls.LevelAmbience?.[0]?.[0] as { ambience: typeof LEVEL_02.ambience }
    ).ambience;
    expect(ambience.fog.density).toBe(LEVEL_02.ambience.fog.density);
    expect(ambience).not.toBe(LEVEL_02.ambience); // new object: no store mutation
  });

  it('maps every frequency node, hazard, station and trigger volume by id', () => {
    renderToStaticMarkup(createElement(Level02));
    const byName = (name: string) => (calls[name] ?? []).map((args) => args[0]);

    expect(byName('FrequencyNode').map((p) => (p as { id: string }).id)).toEqual(
      LEVEL_02_NODES.map((n) => n.id),
    );
    expect(byName('DamageVolume').map((p) => (p as { id: string }).id)).toEqual(
      LEVEL_02_DAMAGE_VOLUMES.map((v) => v.id),
    );
    expect(byName('CalibrationStation').map((p) => (p as { id: string }).id)).toEqual(
      LEVEL_02_STATIONS.map((s) => s.id),
    );
    expect(byName('KillVolume').map((p) => (p as { id: string }).id)).toEqual(
      LEVEL_02_KILL_VOLUMES.map((v) => v.id),
    );
    expect(byName('TriggerVolume').map((p) => (p as { id: string }).id)).toEqual(
      [LEVEL_02_VALVE_TRIGGER, ...LEVEL_02_TRIGGER_VOLUMES].map((v) => v.id),
    );
    expect(byName('LevelSign')).toHaveLength(LEVEL_02_SIGNS.length);
    expect(byName('Player')).toHaveLength(1);
  });

  it('mounts the BalanceValve console with the data payload', () => {
    renderToStaticMarkup(createElement(Level02));
    expect(calls.BalanceValve?.[0]?.[0]).toEqual(LEVEL_02_BALANCE_VALVE);
  });
});
