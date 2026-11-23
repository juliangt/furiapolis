import { useEffect, useState } from 'react';
import { LEVEL_COMPLETE_CONFIG } from '@/core/config';
import { gameEvents } from '@/core/events';

/**
 * Overlay PLACEHOLDER de fin de nivel (E07 part 6). Escucha `level:completed`
 * en el bus (la escena nunca importa UI) y muestra el panel una vez por
 * partida; NO reaparece al recargar un nivel ya completado (one-shot por
 * sesión — comportamiento placeholder documentado; E08/E19 entregan la
 * pantalla real de válvula/balance). Texto desde `LEVEL_COMPLETE_CONFIG`
 * (core/config — regla interim i18n).
 */
export function LevelCompletedOverlay() {
  const [levelId, setLevelId] = useState<string | null>(null);

  useEffect(() => {
    return gameEvents.on('level:completed', ({ levelId: id }) => {
      setLevelId(id);
    });
  }, []);

  if (!levelId) return null;

  return (
    <div className="level-complete" role="status">
      <div className="level-complete__panel">
        <h2 className="level-complete__title">{LEVEL_COMPLETE_CONFIG.title}</h2>
        <p className="level-complete__detail">{LEVEL_COMPLETE_CONFIG.detail}</p>
        <p className="level-complete__level">{levelId}</p>
      </div>
    </div>
  );
}
