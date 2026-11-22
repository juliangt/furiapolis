import { QUALITY_CONFIG, LIGHTING_CONFIG, WORLD_PALETTE } from '@/core/config';
import { useSettingsStore } from '@/core/store';

/**
 * Iluminación expresionista de alto contraste: clave cálida con sombras,
 * contraluz frío, relleno tenue y acentos ámbar; niebla densa que desvanece
 * la ciudad. Todos los parámetros viven en core/config — tunear allí.
 */
export function EnvironmentRig() {
  const quality = useSettingsStore((state) => state.quality);
  const preset = QUALITY_CONFIG[quality];
  const { key, rim, fill, ambient, hemisphere, accents } = LIGHTING_CONFIG;
  const shadowExtent = key.shadow?.cameraExtent ?? 40;

  return (
    <>
      <color attach="background" args={[WORLD_PALETTE.background]} />
      <fog
        attach="fog"
        args={[WORLD_PALETTE.fog.color, WORLD_PALETTE.fog.near, WORLD_PALETTE.fog.far]}
      />

      <ambientLight color={ambient.color} intensity={ambient.intensity} />
      <hemisphereLight
        color={hemisphere.sky}
        groundColor={hemisphere.ground}
        intensity={hemisphere.intensity}
      />

      {/* Luz clave: única proyectora de sombras (coste controlado por preset). */}
      <directionalLight
        castShadow={preset.shadows}
        position={key.position}
        color={key.color}
        intensity={key.intensity}
        shadow-mapSize-width={preset.shadowMapSize}
        shadow-mapSize-height={preset.shadowMapSize}
        shadow-camera-near={1}
        shadow-camera-far={shadowExtent * 2.5}
        shadow-camera-left={-shadowExtent}
        shadow-camera-right={shadowExtent}
        shadow-camera-top={shadowExtent}
        shadow-camera-bottom={-shadowExtent}
        shadow-bias={key.shadow?.bias ?? -0.0005}
        shadow-normalBias={key.shadow?.normalBias ?? 0.02}
      />

      <directionalLight position={rim.position} color={rim.color} intensity={rim.intensity} />
      <directionalLight position={fill.position} color={fill.color} intensity={fill.intensity} />

      {accents.map((accent, index) => (
        <pointLight
          key={index}
          position={accent.position}
          color={accent.color}
          intensity={accent.intensity}
          distance={accent.distance}
          decay={accent.decay}
        />
      ))}
    </>
  );
}
