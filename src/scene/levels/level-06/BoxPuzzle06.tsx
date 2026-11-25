import { useEffect, useRef } from 'react';
import { BlenderAsset } from '@/assets-pipeline';
import { gameEvents } from '@/core/events';
import { useSaveStore } from '@/core/store';
import { FrequencyNode, TriggerVolume } from '@/entities';
import { MovingPlatform } from '@/scene/MovingPlatform';
import { LEVEL_06_BOXES, LEVEL_06_NODES, LEVEL_06_STAGE_TRIGGER } from './level-06.data';

/**
 * PUZ-06-B — the mobile boxes up to the rotating stage (E14 part 3
 * promoted, SPEC 09 §N6 "operar 3 palcos móviles"). Three desynced vertical
 * carriers (`MovingPlatform` linear-y variants) with the `prop.n6.box-seat`
 * palco riding inside (RF-131: the deck is the only collision); each is
 * frequency-governed by its own media receiver (RF-016, PUZ-05-C
 * convention: an injected effect at slowSpeedScale 0 PARKS the box for
 * boarding at either extreme).
 *
 * LATCH: standing on the spinning stage surface (`tv.n6.escenario` trigger)
 * marks `PUZ-06-B` solved — the ride itself is honored (PUZ-03-C
 * convention). RF-087: the latch persists; the boxes' cycles are
 * environment state and do not persist.
 *
 * Zero React state (rule 1). Dev bridge (DEV only): `__puz06b()` → latched.
 */
export function BoxPuzzle06() {
  const debugRef = useRef({ latched: false });

  useEffect(() => {
    return gameEvents.on('trigger:entered', ({ id }) => {
      if (id !== LEVEL_06_STAGE_TRIGGER.id) return;
      debugRef.current.latched = true;
      useSaveStore.getState().markPuzzleSolved(LEVEL_06_STAGE_TRIGGER.puzzleId);
    });
  }, []);

  if (import.meta.env.DEV) {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useEffect(() => {
      const bridge = globalThis as unknown as Record<string, unknown>;
      bridge.__puz06b = () => ({
        ...debugRef.current,
        latched: useSaveStore.getState().puzzlesSolved.includes(LEVEL_06_STAGE_TRIGGER.puzzleId),
      });
      return () => {
        delete bridge.__puz06b;
      };
    }, []);
  }

  return (
    <>
      {LEVEL_06_BOXES.map((box) => (
        <MovingPlatform
          key={box.id}
          config={{
            id: box.id,
            mode: 'linear',
            axis: 'y',
            origin: [...box.origin] as [number, number, number],
            target: [...box.target] as [number, number, number],
            size: [4, 0.3, 1.6],
            cruiseSpeed: box.cruiseSpeed,
            accel: 1.5,
            dwellS: box.dwellS,
            initialDirection: box.initialDirection,
          }}
          frequency={{ receiverId: box.governance, slowSpeedScale: 0 }}
        >
          {/* Deck top = origin + 0.15 = palco base (RF-131, funicular
              convention: the prop rides INSIDE the carrier). */}
          <group position={[0, 0.15, 0]}>
            {/* Static merge (issue #67): the palco is fully rigid relative to
                its clone root (it rides the carrier as one unit), so its ~15
                sub-meshes collapse into one draw per material — halves the
                cost in the main pass AND the vision NormalPass. */}
            <BlenderAsset asset="prop.n6.box-seat" mergeStaticExcept={[]} />
          </group>
        </MovingPlatform>
      ))}
      {/* Governance receivers (park a box while its effect is in effect) —
          mounted HERE; LEVEL_06_NODES mirrors them for the validator only. */}
      {LEVEL_06_NODES.filter((node) => LEVEL_06_BOXES.some((box) => box.governance === node.id)).map(
        (props) => (
          <FrequencyNode key={props.id} {...props} />
        ),
      )}

      {/* Stage-top latch (PUZ-06-B). */}
      <TriggerVolume {...LEVEL_06_STAGE_TRIGGER} />
    </>
  );
}
