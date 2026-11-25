import { DecoFrame } from '@/ui/DecoFrame';
import { SunburstDivider } from '@/ui/SunburstDivider';

/**
 * Dev-only sample screen composing exclusively from the Art Déco token
 * system (issue #20 part 1): frames, sunburst dividers, typography scale,
 * spacing scale, band colors. NOT player-facing — mounted only when the
 * URL carries `?deco=1` (same spirit as the DebugPanel dev exception in
 * the i18n guard test). All labels here are English dev strings on
 * purpose; they are never localized.
 */
export function DecoSample() {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 'var(--z-debug)' as unknown as number,
        background: 'var(--deco-ink)',
        color: 'var(--deco-ivory)',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-5)',
        padding: 'var(--space-6)',
        overflow: 'auto',
      }}
    >
      <header style={{ textAlign: 'center' }}>
        <h1
          style={{
            margin: 0,
            fontFamily: 'var(--font-display)',
            fontSize: 'var(--font-size-2xl)',
            letterSpacing: 'var(--tracking-display)',
            color: 'var(--deco-gold)',
          }}
        >
          ART DÉCO TOKENS
        </h1>
        <SunburstDivider chevrons={5} variant="gold" />
        <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--deco-ivory-dim)' }}>
          Issue #20 part 1 — dev sample, not player-facing.
        </p>
      </header>

      <div style={{ display: 'flex', gap: 'var(--space-5)', flexWrap: 'wrap' }}>
        <DecoFrame>
          <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 'var(--font-size-lg)' }}>
            Brass frame
          </h2>
          <p style={{ margin: 'var(--space-2) 0 0', fontSize: 'var(--font-size-md)' }}>
            Default brass double rule with stepped corners.
          </p>
        </DecoFrame>

        <DecoFrame variant="gold" plain>
          <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 'var(--font-size-lg)' }}>
            Gold frame (plain)
          </h2>
          <p style={{ margin: 'var(--space-2) 0 0', fontSize: 'var(--font-size-md)' }}>
            Gold variant, transparent background.
          </p>
        </DecoFrame>
      </div>

      <section>
        <h2
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 'var(--font-size-xl)',
            letterSpacing: 'var(--tracking-display)',
            color: 'var(--deco-brass)',
          }}
        >
          Band palette
        </h2>
        <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
          {(
            [
              ['ink', 'var(--deco-ink)', 'var(--deco-ivory)'],
              ['ivory', 'var(--deco-ivory)', 'var(--deco-ink)'],
              ['brass', 'var(--deco-brass)', 'var(--deco-ink)'],
              ['gold', 'var(--deco-gold)', 'var(--deco-ink)'],
              ['cyan', 'var(--deco-cyan)', 'var(--deco-ink)'],
              ['crimson', 'var(--deco-crimson)', 'var(--deco-ivory)'],
            ] as const
          ).map(([name, bg, fg]) => (
            <div
              key={name}
              style={{
                background: bg,
                color: fg,
                fontFamily: 'var(--font-mono)',
                fontSize: 'var(--font-size-xs)',
                padding: 'var(--space-3) var(--space-4)',
                border: 'var(--line-hair) solid var(--deco-brass-dim)',
                borderRadius: 'var(--radius-sm)',
              }}
            >
              {name}
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 'var(--font-size-xl)',
            letterSpacing: 'var(--tracking-display)',
            color: 'var(--deco-brass)',
          }}
        >
          Typography &amp; spacing scale
        </h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          {(['xs', 'sm', 'md', 'lg', 'xl', '2xl'] as const).map((size) => (
            <span key={size} style={{ fontSize: `var(--font-size-${size})` }}>
              Poiret / Jost — size {size}
            </span>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-1)', marginTop: 'var(--space-4)' }}>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((step) => (
            <div
              key={step}
              style={{
                width: `var(--space-${step})`,
                height: `var(--space-${step})`,
                background: 'var(--deco-brass)',
              }}
              title={`space-${step}`}
            />
          ))}
        </div>
      </section>

      <footer>
        <SunburstDivider />
      </footer>
    </div>
  );
}
