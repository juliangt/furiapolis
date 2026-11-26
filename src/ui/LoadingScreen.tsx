import { useCallback, useEffect, useState } from 'react';
import { useProgress } from '@react-three/drei';
import { GAME_CONFIG } from '@/core/config';
import { t } from '@/core/i18n';
import { useCampaignStore } from '@/core/store';
import { useGameStore } from '@/core/store';
import { formatUiTokens } from './focus/uiFocus';
import { useUiGamepadIntents } from './focus/useUiGamepadIntents';
import { useLastInputDevice } from './useLastInputDevice';
import { loadingLevelPlate } from './loadingLevelPlate';
import './ui.css';

const FADE_MS = 700;

/**
 * Pantalla de carga Art Déco. Progreso vía useProgress (refleja las
 * descargas del manifiesto de assets); al completar, habilita la entrada.
 * El fade-out retira el overlay sin desmontar el canvas de golpe.
 */
export function LoadingScreen() {
  const { active, progress, total } = useProgress();
  const enterGame = useGameStore((state) => state.enterGame);
  // RF-085 (issue #122): diegetic level plate — name + cota of the level
  // being mounted. Null for an unknown id (defensive: no plate, no crash).
  const levelId = useCampaignStore((state) => state.levelId);
  const plate = loadingLevelPlate(levelId);
  const [fading, setFading] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  // Sin assets en el manifiesto (total === 0), el progreso nunca llega a 100:
  // tratamos esa situación como "listo" para no bloquear la entrada.
  const ready = !active && (progress >= 100 || total === 0);
  const device = useLastInputDevice();

  const enter = useCallback(() => {
    if (fading) return;
    setFading(true);
    enterGame();
    window.setTimeout(() => setDismissed(true), FADE_MS);
  }, [enterGame, fading]);

  // Gamepad entry (issue #20 part 7): A / Start enter once loading is done.
  useUiGamepadIntents(
    {
      onIntent: (intent) => {
        if (!ready) return;
        if (intent === 'activate' || intent === 'start') enter();
      },
    },
    ready,
  );

  useEffect(() => {
    if (!ready) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Enter') enter();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enter, ready]);

  if (dismissed) return null;

  const percent = Math.round(progress);

  return (
    <div className={fading ? 'loading-screen loading-screen--hidden' : 'loading-screen'}>
      <div className="loading-screen__burst" aria-hidden="true" />
      <div className="loading-screen__frame">
        <p className="loading-screen__kicker">{t('loading.kicker')}</p>
        <h1 className="loading-screen__title">{GAME_CONFIG.title}</h1>
        <p className="loading-screen__tagline">{GAME_CONFIG.tagline}</p>
        {plate && (
          <div className="loading-screen__level">
            <p className="loading-screen__level-kicker">{plate.kicker}</p>
            <p className="loading-screen__level-name">{plate.name}</p>
            <p className="loading-screen__level-cota">{plate.cota}</p>
          </div>
        )}
        <div
          className="loading-screen__bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <div className="loading-screen__bar-fill" style={{ width: `${percent}%` }} />
        </div>
        <p className="loading-screen__status">
          {ready ? t('loading.ready') : t('loading.progress', { percent })}
        </p>
        {ready && (
          <>
            <button type="button" className="loading-screen__enter" onClick={enter}>
              {t('loading.enter')}
            </button>
            <p className="loading-screen__hint">
              {formatUiTokens(t('loading.hint.enter'), device)}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
