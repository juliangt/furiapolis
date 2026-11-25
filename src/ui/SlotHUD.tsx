import { useEffect, useRef, useState } from 'react';
import { SLOT_CONFIG, TOOL_HUD_LABELS, sampleBandColor, sampleBandPattern } from '@/core/config';
import { gameEvents } from '@/core/events';
import { slotGlyphs } from '@/core/input';
import { useSettingsStore, useToolStore, type ToolMode } from '@/core/store';
import type { SlotState } from '@/core/systems/frequency';
import { useLastInputDevice } from './useLastInputDevice';
import './ui.css';

/**
 * Throttle for channel-progress DOM writes, in ms (~10 Hz). The store is
 * written per frame (data-only); this HUD reads it on a rAF loop at this
 * cadence and mutates the bar width DIRECTLY on the DOM node — zero React
 * re-renders from progress (AGENTS.md rule 1).
 */
const PROGRESS_WRITE_INTERVAL_MS = 100;

/** Modes shown left-to-right in the mode strip (SPEC 03 §3). */
const MODE_ORDER: readonly ToolMode[] = ['absorb', 'inject', 'invert', 'pulse'];

interface SlotViewProps {
  slot: SlotState;
  index: number;
  active: boolean;
  colorblind: boolean;
}

/**
 * One slot medallion (SPEC 11 §2: filled = band color; empty = outline;
 * locked = dash pattern + reason; active = brass frame; inverted phase =
 * rotated icon). The colorblind mode swaps the ring border style for the
 * band's distinguishing pattern (SPEC 11 §4 / SPEC 04 §6).
 */
function SlotCell({
  slot,
  index,
  active,
  colorblind,
  flash,
  keyGlyph,
}: SlotViewProps & { flash: boolean; keyGlyph: string }) {
  const classes = ['slot-hud__cell'];
  if (active) classes.push('slot-hud__cell--active');
  if (slot.kind === 'locked') classes.push('slot-hud__cell--locked');
  if (slot.kind === 'empty') classes.push('slot-hud__cell--empty');
  if (flash) classes.push('slot-hud__cell--flash');
  const inverted = slot.kind === 'filled' && slot.sample.phase === -1;
  if (inverted) classes.push('slot-hud__cell--inverted');

  const milestone = SLOT_CONFIG.unlockAtNode[index];

  return (
    <div className={classes.join(' ')} data-slot={index}>
      <div className="slot-hud__medal">
        {/* Issue #70: slot glyph mirrors the active binding (keyboard letter
            or gamepad button), device-aware per SPEC 11 §4. */}
        <span className="slot-hud__key">{keyGlyph}</span>
        {slot.kind === 'filled' && (
          <span
            className="slot-hud__band"
            data-pattern={colorblind ? (sampleBandPattern(slot.sample.band) ?? undefined) : undefined}
            style={{ background: sampleBandColor(slot.sample.band) }}
            aria-hidden
          />
        )}
        {slot.kind === 'filled' && (
          <span
            className="slot-hud__phase-glyph"
            title={inverted ? TOOL_HUD_LABELS.phaseInverted : TOOL_HUD_LABELS.phaseNormal}
          />
        )}
      </div>
      <span className="slot-hud__caption">
        {slot.kind === 'filled' ? (
          <>
            <span className="slot-hud__hz">
              {slot.sample.hz} {TOOL_HUD_LABELS.hzUnit}
            </span>
            <span className={inverted ? 'slot-hud__phase slot-hud__phase--inverted' : 'slot-hud__phase'}>
              {inverted ? TOOL_HUD_LABELS.phaseInverted : TOOL_HUD_LABELS.phaseNormal}
            </span>
          </>
        ) : (
          <span className="slot-hud__status">
            {slot.kind === 'locked'
              ? `${TOOL_HUD_LABELS.slotLocked} · ${TOOL_HUD_LABELS.slotLockedReason(milestone)}`
              : TOOL_HUD_LABELS.slotEmpty}
          </span>
        )}
      </span>
    </div>
  );
}

/**
 * Diapasón slot HUD — RF-011 / RF-018 / RF-019 (E03; first art pass E08
 * part 6, issue #9 — SPEC 11 §2/§3: three Art Déco medallions, top right;
 * active slot wears the brass frame; definitive art stays in E19).
 *
 * Subscription discipline (AGENTS.md rule 1): every reactive value is an
 * atomic selector (slots / activeSlotIndex / mode / lock / colorblind), so
 * React re-renders only on real state changes. Channel progress is NOT React
 * state — a rAF loop throttled to ~10 Hz writes the bar width directly on the
 * DOM node.
 *
 * While the Diapasón is locked by the Vigía screech (SPEC 03 §5 "Bloqueo"),
 * the HUD grays out and shows the `RUIDO` caption.
 */
export function SlotHUD() {
  // Atomic selectors — each triggers a re-render only when its slice changes.
  const slots = useToolStore((state) => state.slots);
  const activeSlotIndex = useToolStore((state) => state.activeSlotIndex);
  const mode = useToolStore((state) => state.mode);
  const locked = useToolStore((state) => state.lock.locked);
  const colorblind = useSettingsStore((state) => state.colorblindMode);
  const device = useLastInputDevice();
  const glyphs = slotGlyphs(device);

  // Channeling visibility: React state flips only on the active→idle edges
  // of the capture / pulse-charge sessions, never per frame.
  const [channeling, setChanneling] = useState(false);
  // RF-058: brief flash on the slot that was just discarded (event rate).
  const [flashSlot, setFlashSlot] = useState<number | null>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return gameEvents.on('tool:sample-discarded', ({ slotIndex }) => {
      if (flashTimer.current !== null) clearTimeout(flashTimer.current);
      setFlashSlot(slotIndex);
      flashTimer.current = setTimeout(() => setFlashSlot(null), 250);
    });
  }, []);
  useEffect(
    () => () => {
      if (flashTimer.current !== null) clearTimeout(flashTimer.current);
    },
    [],
  );

  useEffect(() => {
    let previous = false;
    return useToolStore.subscribe((state) => {
      const active = state.capture.active || state.pulseCharge.active;
      if (active !== previous) {
        previous = active;
        setChanneling(active);
      }
    });
  }, []);

  useEffect(() => {
    let raf = 0;
    let lastWrite = 0;
    const loop = (time: number) => {
      raf = requestAnimationFrame(loop);
      if (time - lastWrite < PROGRESS_WRITE_INTERVAL_MS) return;
      lastWrite = time;
      const { capture, pulseCharge } = useToolStore.getState();
      const progress = capture.active
        ? capture.progress
        : pulseCharge.active
          ? pulseCharge.progress
          : 0;
      const fill = fillRef.current;
      if (fill) fill.style.width = `${(progress * 100).toFixed(1)}%`;
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const classes = ['slot-hud'];
  if (locked) classes.push('slot-hud--locked');

  return (
    <div className={classes.join(' ')} aria-hidden>
      <div className="slot-hud__slots">
        {slots.map((slot, index) => (
          <SlotCell
            key={index}
            slot={slot}
            index={index}
            active={index === activeSlotIndex}
            colorblind={colorblind}
            flash={flashSlot === index}
            keyGlyph={glyphs[index] ?? `${index + 1}`}
          />
        ))}
      </div>
      <div className="slot-hud__mode">
        {MODE_ORDER.map((entry) => (
          <span
            key={entry}
            className={entry === mode ? 'slot-hud__mode-chip slot-hud__mode-chip--active' : 'slot-hud__mode-chip'}
          >
            {TOOL_HUD_LABELS.modes[entry]}
          </span>
        ))}
        {locked && <span className="slot-hud__lock">{TOOL_HUD_LABELS.lockLabel}</span>}
      </div>
      {channeling && (
        <div className="slot-hud__channel">
          <span className="slot-hud__channel-label">{TOOL_HUD_LABELS.channeling}</span>
          <div className="slot-hud__channel-track">
            <div ref={fillRef} className="slot-hud__channel-fill" style={{ width: '0%' }} />
          </div>
        </div>
      )}
    </div>
  );
}
