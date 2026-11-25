import type { CSSProperties } from 'react';
import './deco.css';

/**
 * Sunburst / chevron divider (SPEC 11 §1, issue #20 part 1). Presentational
 * only: flanking hair rules with a row of Déco chevrons centered between
 * them. Pure CSS classes fed by `tokens.css`.
 */
export interface SunburstDividerProps {
  /** Number of chevrons in the burst. Default 3. */
  chevrons?: number;
  /** Gold accent variant. Default brass. */
  variant?: 'brass' | 'gold';
  className?: string;
  style?: CSSProperties;
}

export function SunburstDivider({
  chevrons = 3,
  variant = 'brass',
  className,
  style,
}: SunburstDividerProps) {
  const classes = ['sunburst-divider'];
  if (variant === 'gold') classes.push('sunburst-divider--gold');
  if (className) classes.push(className);
  return (
    <div
      className={classes.join(' ')}
      style={style}
      role="presentation"
      aria-hidden="true"
    >
      <span className="sunburst-divider__rule" />
      <span className="sunburst-divider__burst">
        {Array.from({ length: chevrons }, (_, i) => (
          <span key={i} className="sunburst-divider__chevron" />
        ))}
      </span>
      <span className="sunburst-divider__rule" />
    </div>
  );
}
