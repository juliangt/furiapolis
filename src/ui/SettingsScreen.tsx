import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { t, type TranslationKey } from '@/core/i18n';
import { FREQUENCY_BANDS } from '@/core/config/frequency.config';
import {
  REVEAL_LAYER_SETTING_IDS,
  type RevealLayerSettingId,
} from '@/core/config/vision.config';
import { QUALITY_CONFIG, type QualityLevel } from '@/core/config/quality.config';
import { PLAYER_CAMERA_CONFIG } from '@/core/config/player.config';
import { AUDIO_CONFIG, type AudioBusId } from '@/core/config/audio.config';
import {
  SUBTITLE_SIZES,
  useSettingsStore,
  type SubtitleSize,
} from '@/core/store';
import {
  adjustScalarValue,
  adjacentOption,
  formatUiTokens,
  moveVerticalFocus,
  type UiIntent,
} from './focus/uiFocus';
import { useUiGamepadIntents } from './focus/useUiGamepadIntents';
import { useLastInputDevice } from './useLastInputDevice';
import { DecoFrame } from './DecoFrame';
import { SunburstDivider } from './SunburstDivider';
import './ui.css';

/**
 * Settings screen (RF-106, SPEC 11 §3, issue #20 parts 4+7). Phase-agnostic:
 * mounted as an overlay by the main menu today and by the pause flow later;
 * it never touches `gameStore` or `scene/` (dependency invariant) — it only
 * reads/writes `settingsStore`, whose changes the save system persists
 * instantly (SPEC 05 §3 settings portion, no apply-on-exit).
 *
 * Controls are native inputs styled with the Déco tokens; color-relevant
 * settings (colorblind mode) show a double-channel preview (color swatch +
 * text label, SPEC 04 §6). All strings live in the i18n catalog
 * (`settings.*`, RF-109).
 *
 * Full focus navigation (issue #20 part 7): the screen keeps a roving row
 * index over every control. ↑↓ / D-pad vertical moves the focus, ←→ /
 * D-pad horizontal ADJUSTS the focused control (slider step, segment
 * cycle, toggle flip), A / Enter activates, B / Esc closes. Mouse hover
 * and native clicks keep working — focus follows hover.
 */

/** Audio buses shown as sliders, in display order. */
const VOLUME_BUSES: Array<{ id: AudioBusId | 'master'; labelKey: TranslationKey }> = [
  { id: 'master', labelKey: 'settings.audio.master' },
  { id: 'ambient', labelKey: 'settings.audio.ambient' },
  { id: 'mechanics', labelKey: 'settings.audio.mechanic' },
  { id: 'ui', labelKey: 'settings.audio.ui' },
];

const SUBTITLE_SIZE_LABEL_KEYS: Record<SubtitleSize, TranslationKey> = {
  small: 'settings.subtitleSize.small',
  normal: 'settings.subtitleSize.normal',
  large: 'settings.subtitleSize.large',
};

const QUALITY_LEVELS = Object.keys(QUALITY_CONFIG) as QualityLevel[];

/** Reveal-layer toggle rows (RF-022) with their i18n label keys. */
const REVEAL_LAYER_ROWS: Array<{ id: RevealLayerSettingId; labelKey: TranslationKey }> =
  REVEAL_LAYER_SETTING_IDS.map((id) => ({
    id,
    labelKey: `settings.vision.layer.${id}` as TranslationKey,
  }));

/** Stable focus order of every focusable control on the screen. */
const ROW_IDS = [
  'quality',
  'sensitivity',
  'mouse',
  'vol-master',
  'vol-ambient',
  'vol-music',
  'vol-mechanics',
  'vol-ui',
  'subtitles',
  'subtitleSize',
  'colorblind',
  'reduceAberration',
  'reveal-cables',
  'reveal-pipes',
  'reveal-vision-cone',
  'reveal-light-volume',
  'reduceFlicker',
  'back',
] as const;

type RowId = (typeof ROW_IDS)[number];

export interface SettingsScreenProps {
  /** Close the overlay (menu returns to its option list). */
  onClose: () => void;
}

export function SettingsScreen({ onClose }: SettingsScreenProps) {
  const quality = useSettingsStore((state) => state.quality);
  const setQuality = useSettingsStore((state) => state.setQuality);
  const cameraSensitivity = useSettingsStore((state) => state.cameraSensitivity);
  const setCameraSensitivity = useSettingsStore((state) => state.setCameraSensitivity);
  const audioVolumes = useSettingsStore((state) => state.audioVolumes);
  const setAudioVolume = useSettingsStore((state) => state.setAudioVolume);
  // Music layer volume (issue #181): dedicated to the tango layer, default 0.
  const musicVolume = useSettingsStore((state) => state.musicVolume);
  const setMusicVolume = useSettingsStore((state) => state.setMusicVolume);
  const subtitles = useSettingsStore((state) => state.subtitles);
  const setSubtitles = useSettingsStore((state) => state.setSubtitles);
  const subtitleSize = useSettingsStore((state) => state.subtitleSize);
  const setSubtitleSize = useSettingsStore((state) => state.setSubtitleSize);
  const colorblindMode = useSettingsStore((state) => state.colorblindMode);
  const setColorblindMode = useSettingsStore((state) => state.setColorblindMode);
  const reduceAberration = useSettingsStore((state) => state.reduceAberration);
  const setReduceAberration = useSettingsStore((state) => state.setReduceAberration);
  const revealLayers = useSettingsStore((state) => state.revealLayers);
  const toggleRevealLayer = useSettingsStore((state) => state.toggleRevealLayer);
  const reduceFlicker = useSettingsStore((state) => state.reduceFlicker);
  const toggleReduceFlicker = useSettingsStore((state) => state.toggleReduceFlicker);
  // Gameplay mouse input (issue #163): off by default, opt-in here.
  const mouseEnabled = useSettingsStore((state) => state.mouseEnabled);
  const toggleMouseEnabled = useSettingsStore((state) => state.toggleMouseEnabled);

  const device = useLastInputDevice();

  const { min: sensitivityMin, max: sensitivityMax } = PLAYER_CAMERA_CONFIG.sensitivityRange;

  // --- Focus navigation (issue #20 part 7) --------------------------------
  const [row, setRow] = useState<RowId>('quality');

  /** One focusable control: what ←→ does and what A/Enter does. */
  const rowHandlers = useMemo(
    () =>
      new Map<RowId, { adjust: (delta: 1 | -1) => void; activate: () => void }>([
        [
          'quality',
          {
            adjust: (delta) => setQuality(adjacentOption(QUALITY_LEVELS, quality, delta)),
            activate: () => setQuality(adjacentOption(QUALITY_LEVELS, quality, 1)),
          },
        ],
        [
          'sensitivity',
          {
            adjust: (delta) =>
              setCameraSensitivity(
                adjustScalarValue(cameraSensitivity, delta, sensitivityMin, sensitivityMax, 0.01),
              ),
            activate: () => {},
          },
        ],
        // Gameplay mouse toggle (issue #163): ←→ and A/Enter flip it; the
        // input gate polls the store, so the change applies immediately.
        [
          'mouse',
          {
            adjust: () => toggleMouseEnabled(),
            activate: () => toggleMouseEnabled(),
          },
        ],
        ...VOLUME_BUSES.map(
          (bus): [RowId, { adjust: (delta: 1 | -1) => void; activate: () => void }] => {
            const id: RowId = `vol-${bus.id}`;
            return [
              id,
              {
                adjust: (delta) =>
                  setAudioVolume(
                    bus.id as AudioBusId,
                    adjustScalarValue(
                      audioVolumes[bus.id as AudioBusId],
                      delta,
                      AUDIO_CONFIG.volumeClamp.min,
                      AUDIO_CONFIG.volumeClamp.max,
                      0.05,
                    ),
                  ),
                activate: () => {},
              },
            ];
          },
        ),
        // Music layer volume (issue #181): separate from the ambient bus —
        // 0 means the tango layer is OFF; raising it enables it live.
        [
          'vol-music',
          {
            adjust: (delta) =>
              setMusicVolume(
                adjustScalarValue(
                  musicVolume,
                  delta,
                  AUDIO_CONFIG.volumeClamp.min,
                  AUDIO_CONFIG.volumeClamp.max,
                  0.05,
                ),
              ),
            activate: () => {},
          },
        ],
        [
          'subtitles',
          {
            adjust: () => setSubtitles(!subtitles),
            activate: () => setSubtitles(!subtitles),
          },
        ],
        [
          'subtitleSize',
          {
            adjust: (delta) => setSubtitleSize(adjacentOption(SUBTITLE_SIZES, subtitleSize, delta)),
            activate: () => setSubtitleSize(adjacentOption(SUBTITLE_SIZES, subtitleSize, 1)),
          },
        ],
        [
          'colorblind',
          {
            adjust: () => setColorblindMode(!colorblindMode),
            activate: () => setColorblindMode(!colorblindMode),
          },
        ],
        [
          'reduceAberration',
          {
            adjust: () => setReduceAberration(!reduceAberration),
            activate: () => setReduceAberration(!reduceAberration),
          },
        ],
        // Reveal-layer toggles (RF-022, issue #124): ←→ and A/Enter flip the
        // focused layer; applied live by the scene vision layers.
        ...REVEAL_LAYER_ROWS.map(
          ({ id }): [RowId, { adjust: (delta: 1 | -1) => void; activate: () => void }] => [
            `reveal-${id}` as RowId,
            {
              adjust: () => toggleRevealLayer(id),
              activate: () => toggleRevealLayer(id),
            },
          ],
        ),
        [
          'reduceFlicker',
          {
            adjust: () => toggleReduceFlicker(),
            activate: () => toggleReduceFlicker(),
          },
        ],
        ['back', { adjust: () => {}, activate: onClose }],
      ]),
    [
      quality, setQuality,
      cameraSensitivity, setCameraSensitivity, sensitivityMin, sensitivityMax,
      mouseEnabled, toggleMouseEnabled,
      audioVolumes, setAudioVolume,
      musicVolume, setMusicVolume,
      subtitles, setSubtitles,
      subtitleSize, setSubtitleSize,
      colorblindMode, setColorblindMode,
      reduceAberration, setReduceAberration,
      toggleRevealLayer,
      toggleReduceFlicker,
      onClose,
    ],
  );

  const handleIntent = (intent: UiIntent) => {
    switch (intent) {
      case 'up':
      case 'down': {
        const next = moveVerticalFocus(ROW_IDS.indexOf(row), ROW_IDS.length, intent);
        setRow(ROW_IDS[next]);
        break;
      }
      case 'left':
        rowHandlers.get(row)?.adjust(-1);
        break;
      case 'right':
        rowHandlers.get(row)?.adjust(1);
        break;
      case 'activate':
        rowHandlers.get(row)?.activate();
        break;
      case 'back':
        onClose();
        break;
      default:
        break;
    }
  };

  useUiGamepadIntents({ onIntent: handleIntent }, true);

  // Keyboard parity with the gamepad intents (arrows adjust/move, Enter
  // activates, Esc closes). Native Tab/click navigation keeps working.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      // Never hijack free typing (text inputs); range sliders are fair game.
      const typing =
        (target instanceof HTMLInputElement && target.type !== 'range') ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable;
      if (typing) return;
      switch (event.code) {
        case 'ArrowUp':
          event.preventDefault();
          handleIntent('up');
          break;
        case 'ArrowDown':
          event.preventDefault();
          handleIntent('down');
          break;
        case 'ArrowLeft':
          event.preventDefault();
          handleIntent('left');
          break;
        case 'ArrowRight':
          event.preventDefault();
          handleIntent('right');
          break;
        case 'Enter':
        case 'NumpadEnter':
        case 'Space':
          event.preventDefault();
          handleIntent('activate');
          break;
        case 'Escape':
          event.preventDefault();
          handleIntent('back');
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handlers are stable per render
  }, [rowHandlers, row]);

  /** Shared props for a focusable row element. */
  const focusProps = (id: RowId) => ({
    'data-ui-focus': row === id,
    onMouseEnter: () => setRow(id),
  });

  return (
    <div className="settings-screen" role="dialog" aria-modal="true" aria-label={t('settings.title')}>
      <div className="settings-screen__panel">
        <DecoFrame variant="gold">
          <div className="settings-screen__inner">
            <h2 className="settings-screen__title">{t('settings.title')}</h2>
            <SunburstDivider />

            {/* Quality preset: swaps through quality.config via the store. */}
            <fieldset className="settings-screen__section">
              <legend className="settings-screen__legend">{t('settings.section.quality')}</legend>
              <div className="settings-screen__segment" role="group" {...focusProps('quality')}>
                {QUALITY_LEVELS.map((level) => (
                  <button
                    key={level}
                    type="button"
                    className={`settings-screen__segment-option${quality === level ? ' settings-screen__segment-option--active' : ''}`}
                    aria-pressed={quality === level}
                    onClick={() => setQuality(level)}
                  >
                    {t(`quality.label.${level}`)}
                  </button>
                ))}
              </div>
            </fieldset>

            {/* Camera sensitivity: rad/px, SPEC 06 §2 range. */}
            <fieldset className="settings-screen__section">
              <legend className="settings-screen__legend">{t('settings.section.camera')}</legend>
              <label className="settings-screen__row" {...focusProps('sensitivity')}>
                <span className="settings-screen__label">{t('settings.camera.sensitivity')}</span>
                <input
                  type="range"
                  className="settings-screen__range"
                  min={sensitivityMin}
                  max={sensitivityMax}
                  step={0.01}
                  value={cameraSensitivity}
                  onChange={(event) => setCameraSensitivity(Number(event.target.value))}
                />
                <span className="settings-screen__value">{cameraSensitivity.toFixed(2)}</span>
              </label>
              {/* Gameplay mouse input (issue #163): OFF by default — camera
                  orbit, absorb/inject clicks, wheel cycling and pointer lock
                  only work when enabled. UI menus stay mouse-operable. */}
              <div className="settings-screen__row" {...focusProps('mouse')}>
                <span className="settings-screen__label">{t('settings.mouse.toggle')}</span>
                <button
                  type="button"
                  className="settings-screen__toggle"
                  aria-pressed={mouseEnabled}
                  onClick={() => toggleMouseEnabled()}
                >
                  <span className="settings-screen__toggle-glyph" aria-hidden="true">
                    {mouseEnabled ? '◉' : '○'}
                  </span>
                  {mouseEnabled ? t('settings.toggle.on') : t('settings.toggle.off')}
                </button>
              </div>
            </fieldset>

            {/* Audio buses (RF-113). */}
            <fieldset className="settings-screen__section">
              <legend className="settings-screen__legend">{t('settings.section.audio')}</legend>
              {VOLUME_BUSES.map(({ id, labelKey }) => (
                <label key={id} className="settings-screen__row" {...focusProps(`vol-${id}` as RowId)}>
                  <span className="settings-screen__label">{t(labelKey)}</span>
                  <input
                    type="range"
                    className="settings-screen__range"
                    min={AUDIO_CONFIG.volumeClamp.min}
                    max={AUDIO_CONFIG.volumeClamp.max}
                    step={0.05}
                    value={audioVolumes[id]}
                    onChange={(event) => setAudioVolume(id, Number(event.target.value))}
                  />
                  <span className="settings-screen__value">
                    {t('settings.value.percent', { value: String(Math.round(audioVolumes[id] * 100)) })}
                  </span>
                </label>
              ))}
              {/* Music layer (issue #181): not a bus — its own settings row
                  so muting music never silences diegetic ambience. */}
              <label className="settings-screen__row" {...focusProps('vol-music')}>
                <span className="settings-screen__label">{t('settings.audio.music')}</span>
                <input
                  type="range"
                  className="settings-screen__range"
                  min={AUDIO_CONFIG.volumeClamp.min}
                  max={AUDIO_CONFIG.volumeClamp.max}
                  step={0.05}
                  value={musicVolume}
                  onChange={(event) => setMusicVolume(Number(event.target.value))}
                />
                <span className="settings-screen__value">
                  {t('settings.value.percent', { value: String(Math.round(musicVolume * 100)) })}
                </span>
              </label>
            </fieldset>

            {/* Subtitles: on/off + text size (RF-093). */}
            <fieldset className="settings-screen__section">
              <legend className="settings-screen__legend">{t('settings.section.subtitles')}</legend>
              <div className="settings-screen__row" {...focusProps('subtitles')}>
                <span className="settings-screen__label">{t('settings.subtitles.toggle')}</span>
                <button
                  type="button"
                  className="settings-screen__toggle"
                  aria-pressed={subtitles}
                  onClick={() => setSubtitles(!subtitles)}
                >
                  {subtitles ? t('settings.toggle.on') : t('settings.toggle.off')}
                </button>
              </div>
              <div className="settings-screen__row" {...focusProps('subtitleSize')}>
                <span className="settings-screen__label">{t('settings.subtitleSize')}</span>
                <div className="settings-screen__segment" role="group">
                  {SUBTITLE_SIZES.map((size) => (
                    <button
                      key={size}
                      type="button"
                      className={`settings-screen__segment-option${subtitleSize === size ? ' settings-screen__segment-option--active' : ''}`}
                      aria-pressed={subtitleSize === size}
                      onClick={() => setSubtitleSize(size)}
                    >
                      {t(SUBTITLE_SIZE_LABEL_KEYS[size])}
                    </button>
                  ))}
                </div>
              </div>
            </fieldset>

            {/* Accessibility: colorblind bands (double-channel preview) and
                reduced chromatic aberration — both already feed E04/E05. */}
            <fieldset className="settings-screen__section">
              <legend className="settings-screen__legend">{t('settings.section.accessibility')}</legend>
              <div className="settings-screen__row" {...focusProps('colorblind')}>
                <span className="settings-screen__label">{t('settings.accessibility.colorblind')}</span>
                <button
                  type="button"
                  className="settings-screen__toggle"
                  aria-pressed={colorblindMode}
                  onClick={() => setColorblindMode(!colorblindMode)}
                >
                  {colorblindMode ? t('settings.toggle.on') : t('settings.toggle.off')}
                </button>
              </div>
              <div className="settings-screen__color-preview" aria-label={t('settings.colorblind.preview')}>
                {/* Triple channel per band (SPEC 11 §4, issue #20 part 5):
                    name + color + the band's distinguishing pattern (shown
                    always, so the preview teaches the colorblind shapes too). */}
                {FREQUENCY_BANDS.map((band) => (
                  <span key={band.id} className="settings-screen__swatch">
                    <span
                      className={`settings-screen__swatch-chip settings-screen__swatch-chip--pattern-${band.pattern}`}
                      data-pattern={colorblindMode ? band.pattern : undefined}
                      style={{ '--band-color': band.color } as CSSProperties}
                      aria-hidden="true"
                    />
                    {t(`settings.colorblind.band.${band.id}`)}
                  </span>
                ))}
              </div>
              <div className="settings-screen__row" {...focusProps('reduceAberration')}>
                <span className="settings-screen__label">{t('settings.accessibility.reduceAberration')}</span>
                <button
                  type="button"
                  className="settings-screen__toggle"
                  aria-pressed={reduceAberration}
                  onClick={() => setReduceAberration(!reduceAberration)}
                >
                  {reduceAberration ? t('settings.toggle.on') : t('settings.toggle.off')}
                </button>
              </div>
            </fieldset>

            {/* Schematic Vision (SPEC 04 §4 / RF-022 · RF-106, issue #124):
                one toggle per reveal layer + "reduce flicker" — all applied
                live by the scene vision layers and persisted instantly. */}
            <fieldset className="settings-screen__section">
              <legend className="settings-screen__legend">{t('settings.section.vision')}</legend>
              <p className="settings-screen__label">{t('settings.vision.revealLayers')}</p>
              {REVEAL_LAYER_ROWS.map(({ id, labelKey }) => (
                <div key={id} className="settings-screen__row" {...focusProps(`reveal-${id}` as RowId)}>
                  <span className="settings-screen__label">{t(labelKey)}</span>
                  <button
                    type="button"
                    className="settings-screen__toggle"
                    aria-pressed={revealLayers[id]}
                    onClick={() => toggleRevealLayer(id)}
                  >
                    <span className="settings-screen__toggle-glyph" aria-hidden="true">
                      {revealLayers[id] ? '◉' : '○'}
                    </span>
                    {revealLayers[id] ? t('settings.toggle.on') : t('settings.toggle.off')}
                  </button>
                </div>
              ))}
              <div className="settings-screen__row" {...focusProps('reduceFlicker')}>
                <span className="settings-screen__label">{t('settings.accessibility.reduceFlicker')}</span>
                <button
                  type="button"
                  className="settings-screen__toggle"
                  aria-pressed={reduceFlicker}
                  onClick={() => toggleReduceFlicker()}
                >
                  <span className="settings-screen__toggle-glyph" aria-hidden="true">
                    {reduceFlicker ? '◉' : '○'}
                  </span>
                  {reduceFlicker ? t('settings.toggle.on') : t('settings.toggle.off')}
                </button>
              </div>
            </fieldset>

            <button
              type="button"
              className="settings-screen__back"
              data-ui-focus={row === 'back'}
              onMouseEnter={() => setRow('back')}
              onClick={onClose}
            >
              {t('settings.back')}
            </button>
            <p className="settings-screen__hint">{formatUiTokens(t('settings.hint.nav'), device)}</p>
            <p className="settings-screen__hint">{formatUiTokens(t('settings.hint.back'), device)}</p>
          </div>
        </DecoFrame>
      </div>
    </div>
  );
}
