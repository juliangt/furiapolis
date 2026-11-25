import { Resonator } from '@/entities';
import { ResonanceChainConductor } from '@/scene/ResonanceChainConductor';
import { ResonanceConduits } from '@/scene/ResonanceConduits';
import { LEVEL_06_CHAIN } from './level-06.data';

/**
 * PUZ-06-A — the resonance chain in the auditorium (E14 parts 1–4 promoted
 * into the level module; the `?scene=teatro` sandbox keeps its own fixture).
 * Three Resonators on the north arc (baja → media → alta), the chain
 * conductor (pure logic in `core/systems/resonanceChain`, Balanza-scaled
 * 20 s window via `levelIndex: 6`) and the conduits between them — the
 * order hint that lights segment by segment in Vision (and by ear,
 * RF-110). Success latches `PUZ-06-A` (RF-087) and spins the stage up
 * (`Stage06`).
 */
export function ChainPuzzle06() {
  return (
    <>
      {LEVEL_06_CHAIN.points.map((point, index) => (
        <Resonator
          key={LEVEL_06_CHAIN.order[index]}
          id={LEVEL_06_CHAIN.order[index]!}
          bands={[(['baja', 'media', 'alta'] as const)[index]!]}
          position={point}
          housingRotationY={0}
        />
      ))}
      <ResonanceChainConductor chainId={LEVEL_06_CHAIN.puzzleId} order={LEVEL_06_CHAIN.order} levelIndex={6} />
      <ResonanceConduits chainId={LEVEL_06_CHAIN.puzzleId} points={LEVEL_06_CHAIN.points} />
    </>
  );
}
