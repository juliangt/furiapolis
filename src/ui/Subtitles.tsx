import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GAMEPAD_BUTTON_MAP,
  GAMEPAD_TRIGGER_THRESHOLD,
  KEYBOARD_MAP,
  subtitleLineDurationMs,
} from '@/core/config';
import { t, type TranslationKey } from '@/core/i18n';
import { gameEvents } from '@/core/events';
import { actionGlyph } from '@/core/input';
import { useSettingsStore, useStoryStore } from '@/core/store';
import type { StoryChannel } from '@/core/systems/story';
import { useLastInputDevice } from './useLastInputDevice';
import './ui.css';

/**
 * Subtitle layer (RF-093, SPEC 10 §6, issue #41 part 3): bottom box with
 * the channel name ("TUBO ACÚSTICO — CLARA") and the beat's lines shown
 * one at a time.
 *
 * Bus ONLY (SPEC 10 §6): the component listens to `story:beat-started` /
 * `story:beat-completed` and never reads the story engine. Line keys are
 * resolved via `t()` at display time; timing follows the RF-093 rule
 * (`subtitleLineDurationMs`, min 2 s + 1 s per 15 characters). The
 * interact action skips the current line — or finishes the beat when the
 * last line is showing (completed OR skipped release the queue the same
 * way, SPEC 10 §1.1) — by calling `storyStore.advanceStoryBeat()`, which
 * reports back on the bus.
 *
 * Render is gated by the accessibility `subtitles` setting (on by
 * default), but timing/skip KEEP running while hidden so beats still
 * complete and never stall the narrative queue.
 */

/** Display state: the beat's lines plus the index currently on screen. */
interface SubtitleDisplay {
  beatId: string;
  channel: StoryChannel;
  lines: string[];
  lineIndex: number;
}

/** Catalog key of each channel's label (SPEC 10 §6 wording). */
const CHANNEL_LABEL_KEYS: Record<StoryChannel, TranslationKey> = {
  'clara-tube': 'story.channel.claraTube',
  'vance-screen': 'story.channel.vanceScreen',
  'varga-speaker': 'story.channel.vargaSpeaker',
};

export function Subtitles() {
  const [display, setDisplay] = useState<SubtitleDisplay | null>(null);
  // Mirror of `display` for the skip/timer callbacks (avoids stale closures
  // without putting side effects inside setState updaters).
  const displayRef = useRef<SubtitleDisplay | null>(null);
  const subtitlesEnabled = useSettingsStore((state) => state.subtitles);
  const subtitleSize = useSettingsStore((state) => state.subtitleSize);
  const lastDevice = useLastInputDevice();

  const setBoth = useCallback((next: SubtitleDisplay | null) => {
    displayRef.current = next;
    setDisplay(next);
  }, []);

  // Bus subscription: the ONLY input into the subtitle layer (SPEC 10 §6).
  useEffect(() => {
    const offStarted = gameEvents.on('story:beat-started', ({ beatId, channel, lines }) => {
      setBoth({ beatId, channel, lines, lineIndex: 0 });
    });
    const offCompleted = gameEvents.on('story:beat-completed', () => setBoth(null));
    return () => {
      offStarted();
      offCompleted();
    };
  }, [setBoth]);

  /** Advances one line; on the last line it finishes the beat via the store. */
  const advance = useCallback(() => {
    const current = displayRef.current;
    if (current === null) return;
    if (current.lineIndex < current.lines.length - 1) {
      setBoth({ ...current, lineIndex: current.lineIndex + 1 });
    } else {
      // Last line: report finished (completed or skipped — same queue
      // release); `story:beat-completed` clears the display via the bus.
      useStoryStore.getState().advanceStoryBeat();
    }
  }, [setBoth]);

  // Voice murmur hook (SPEC 10 §1.1, issue #41 part 4): announce each
  // displayed line on the bus so `core/audio` runs the channel's synthetic
  // signature under it (resolved text, so the prosody meters the words, not
  // the key). Runs even with subtitles hidden — the murmur is audio, not UI.
  useEffect(() => {
    if (display === null) return;
    gameEvents.emit('story:line-started', {
      beatId: display.beatId,
      channel: display.channel,
      line: t(display.lines[display.lineIndex]),
    });
  }, [display]);

  // RF-093 auto-advance: rescheduled per line (duration from the RESOLVED
  // text, never the key).
  useEffect(() => {
    if (display === null) return;
    const line = display.lines[display.lineIndex];
    const timer = window.setTimeout(advance, subtitleLineDurationMs(t(line)));
    return () => window.clearTimeout(timer);
  }, [display, advance]);

  // Skip: interact action (keyboard edge via DOM; gamepad edge via a
  // lightweight rAF poll that only runs while a line is on screen).
  useEffect(() => {
    if (display === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (KEYBOARD_MAP.interact.includes(event.code)) {
        event.preventDefault();
        advance();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    let raf = 0;
    let prevHeld = false;
    const button = GAMEPAD_BUTTON_MAP.interact?.[0];
    const pollGamepad = () => {
      raf = window.requestAnimationFrame(pollGamepad);
      if (button === undefined) return;
      const held = window.navigator
        .getGamepads()
        .some((pad) => (pad?.buttons[button]?.value ?? 0) > GAMEPAD_TRIGGER_THRESHOLD);
      if (held && !prevHeld) advance();
      prevHeld = held;
    };
    if (button !== undefined) raf = window.requestAnimationFrame(pollGamepad);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.cancelAnimationFrame(raf);
    };
  }, [display, advance]);

  // Subtitles disabled (settings.subs, SPEC 02 §4): keep the beat flowing,
  // show nothing (RF-093: on by default; the toggle lands in E19).
  if (!subtitlesEnabled || display === null) return null;

  const glyph = actionGlyph('interact', lastDevice) ?? (lastDevice === 'gamepad' ? 'X' : 'E');

  return (
    <div
      className={`subtitles subtitles--size-${subtitleSize} subtitles--${display.channel}`}
      role="status"
    >
      <div className="subtitles__box">
        <span className="subtitles__channel">{t(CHANNEL_LABEL_KEYS[display.channel])}</span>
        <p className="subtitles__line">{t(display.lines[display.lineIndex])}</p>
        <span className="subtitles__hint">
          <span className="subtitles__hint-glyph">{glyph}</span>
          {t('story.subtitles.skipHint')}
        </span>
      </div>
    </div>
  );
}
