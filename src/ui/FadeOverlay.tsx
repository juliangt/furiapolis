import { useFadeStore } from '@/core/store';

/**
 * Full-screen fade overlay (E17 part 1, issue #18): the presentation side of
 * `core/store/fadeStore`. Reactive select — re-renders only on a fade
 * request; the opacity itself animates via the CSS transition (duration from
 * the store). Pointer-events stay off: the fade never blocks input.
 */
export function FadeOverlay() {
  const active = useFadeStore((s) => s.active);
  const durationMs = useFadeStore((s) => s.durationMs);

  return (
    <div
      className="fade-overlay"
      style={{
        opacity: active ? 1 : 0,
        transition: durationMs > 0 ? `opacity ${durationMs}ms linear` : undefined,
      }}
      aria-hidden="true"
    />
  );
}
