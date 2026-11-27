import { useEffect, useRef, useState } from 'react';
import { FREQUENCY_CONFIG, SLOT_CONFIG, TOOL_HUD_LABELS, sampleBandColor, sampleBandPattern } from '@/core/config';
import { gameEvents } from '@/core/events';
import { slotGlyphs, toolActionGlyph } from '@/core/input';
import { useHarmonyStore, useSettingsStore, useToolStore } from '@/core/store';
import { resolveActionLegend, type LegendActionId } from '@/core/systems/actionLegend';
import type { SlotState } from '@/core/systems/frequency';
import {
  getTargetingSnapshot,
  subscribeTargeting,
  type TargetingSnapshot,
} from '@/core/systems/targeting';
import { useLastInputDevice } from './useLastInputDevice';
import './ui.css';

/**
 * Throttle for channel-progress DOM writes, in ms (~10 Hz). The store is
 * written per frame (data-only); this HUD reads it on a rAF loop at this
 * cadence and mutates the bar width DIRECTLY on the DOM node — zero React
 * re-renders from progress (AGENTS.md rule 1 / SPEC 11 §2).
 */
const PROGRESS_WRITE_INTERVAL_MS = 100;

/**
 * Legend order (SPEC 03 §3) — the four Diapasón operations bound directly
 * to their inputs (LMB/RMB/Q/R), no mode toggling (issue #185).
 */
const LEGEND_ORDER: readonly LegendActionId[] = ['absorb', 'inject', 'invert', 'pulse'];

/** Legend id → semantic `InputAction` for glyph resolution. */
const LEGEND_INPUT_ACTION: Record<LegendActionId, Parameters<typeof toolActionGlyph>[0]> = {
  absorb: 'absorb',
  inject: 'inject',
  invert: 'invertPhase',
  pulse: 'pulse',
};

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
  const classes = ['freq-slots__cell'];
  if (active) classes.push('freq-slots__cell--active');
  if (slot.kind === 'locked') classes.push('freq-slots__cell--locked');
  if (slot.kind === 'empty') classes.push('freq-slots__cell--empty');
  if (flash) classes.push('freq-slots__cell--flash');
  const inverted = slot.kind === 'filled' && slot.sample.phase === -1;
  if (inverted) classes.push('freq-slots__cell--inverted');

  const milestone = SLOT_CONFIG.unlockAtNode[index];

  return (
    <div className={classes.join(' ')} data-slot={index}>
      <div className="freq-slots__medal">
        {/* Issue #70: slot glyph mirrors the active binding (keyboard letter
            or gamepad button), device-aware per SPEC 11 §4. */}
        <span className="freq-slots__key">{keyGlyph}</span>
        {slot.kind === 'filled' && (
          <span
            className="freq-slots__band"
            data-pattern={colorblind ? (sampleBandPattern(slot.sample.band) ?? undefined) : undefined}
            style={{ background: sampleBandColor(slot.sample.band) }}
            aria-hidden
          />
        )}
        {slot.kind === 'filled' && (
          <span
            className="freq-slots__phase-glyph"
            title={inverted ? TOOL_HUD_LABELS.phaseInverted : TOOL_HUD_LABELS.phaseNormal}
          />
        )}
      </div>
      <span className="freq-slots__caption">
        {slot.kind === 'filled' ? (
          <>
            <span className="freq-slots__hz">
              {slot.sample.hz} {TOOL_HUD_LABELS.hzUnit}
            </span>
            <span className={inverted ? 'freq-slots__phase freq-slots__phase--inverted' : 'freq-slots__phase'}>
              {inverted ? TOOL_HUD_LABELS.phaseInverted : TOOL_HUD_LABELS.phaseNormal}
            </span>
          </>
        ) : (
          <span className="freq-slots__status">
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
 * Diapasón frequency slots — RF-011 / RF-018 / RF-019 (SPEC 11 §2/§3).
 * Definitive component, replacing the E08 intermediate `SlotHUD` (issue #20
 * part 2): three Art Déco medallions top right, brass frame on the active
 * slot, colorblind band pattern, phase icon, channel progress bar.
 *
 * Subscription discipline (AGENTS.md rule 1): every reactive value is an
 * atomic selector (slots / activeSlotIndex / lock / colorblind), so
 * React re-renders only on real state changes. Channel progress is NOT React
 * state — a rAF loop throttled to ~10 Hz writes the bar width directly on the
 * DOM node. The contextual action legend (issue #185) subscribes to the
 * targeting snapshot CHANGES only (event rate, never frame rate).
 *
 * While the Diapasón is locked by the Vigía screech (SPEC 03 §5 "Bloqueo"),
 * the HUD grays out and shows the `RUIDO` caption.
 */
export function FrequencySlots() {
  // Atomic selectors — each triggers a re-render only when its slice changes.
  const slots = useToolStore((state) => state.slots);
  const activeSlotIndex = useToolStore((state) => state.activeSlotIndex);
  const locked = useToolStore((state) => state.lock.locked);
  const capturing = useToolStore((state) => state.capture.active);
  const injecting = useToolStore((state) => state.injectCast.active);
  const pulseCharging = useToolStore((state) => state.pulseCharge.active);
  const stability = useHarmonyStore((state) => state.stability);
  const colorblind = useSettingsStore((state) => state.colorblindMode);
  const device = useLastInputDevice();
  const glyphs = slotGlyphs(device);

  // Contextual action legend (issue #185): updated only on targeting
  // snapshot CHANGE (change-only subscription; seeded lazily like Reticle).
  const [targeting, setTargeting] = useState<TargetingSnapshot>(getTargetingSnapshot);
  useEffect(() => subscribeTargeting(setTargeting), []);

  // Pulse availability: stability above the pulse cost. The internal
  // cooldown lives in the scene frame (`PulseSystem`) and is intentionally
  // NOT mirrored here — the cost gate is the player-facing "can I pulse"
  // condition.
  const pulseReady = stability >= FREQUENCY_CONFIG.pulse.cost;
  const legend = resolveActionLegend({
    targetingState: targeting.state,
    targetKind: targeting.targetKind,
    toolLocked: locked,
    capturing,
    injecting,
    pulseCharging,
    activeSlotFilled: slots[activeSlotIndex]?.kind === 'filled',
    pulseReady,
  });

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

  const classes = ['freq-slots'];
  if (locked) classes.push('freq-slots--locked');

  return (
    <div className={classes.join(' ')} aria-hidden>
      <div className="freq-slots__slots">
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
      <div className="freq-slots__mode">
        {LEGEND_ORDER.map((id) => {
          const entry = legend.find((item) => item.id === id)!;
          return (
            <span
              key={id}
              data-action={id}
              data-state={entry.state}
              className={`freq-slots__mode-chip freq-slots__mode-chip--${entry.state}`}
            >
              <span className="freq-slots__mode-glyph">
                {toolActionGlyph(LEGEND_INPUT_ACTION[id], device)}
              </span>
              {TOOL_HUD_LABELS.modes[id]}
            </span>
          );
        })}
        {locked && <span className="freq-slots__lock">{TOOL_HUD_LABELS.lockLabel}</span>}
      </div>
      {channeling && (
        <div className="freq-slots__channel">
          <span className="freq-slots__channel-label">{TOOL_HUD_LABELS.channeling}</span>
          <div className="freq-slots__channel-track">
            <div ref={fillRef} className="freq-slots__channel-fill" style={{ width: '0%' }} />
          </div>
        </div>
      )}
    </div>
  );
}
