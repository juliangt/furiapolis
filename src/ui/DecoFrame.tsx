import type { CSSProperties, ReactNode } from 'react';
import './deco.css';

/**
 * Art Déco stepped frame (SPEC 11 §1, issue #20 part 1). Presentational
 * only: brass double rule with stepped corner accents. Pure CSS classes
 * fed by `tokens.css` — no store or scene dependencies.
 */
export interface DecoFrameProps {
  /** Frame content. */
  children?: ReactNode;
  /** Gold accent variant (active/highlight states). Default brass. */
  variant?: 'brass' | 'gold';
  /** Transparent background variant (frame over existing panels). */
  plain?: boolean;
  className?: string;
  style?: CSSProperties;
}

export function DecoFrame({
  children,
  variant = 'brass',
  plain = false,
  className,
  style,
}: DecoFrameProps) {
  const classes = ['deco-frame'];
  if (variant === 'gold') classes.push('deco-frame--gold');
  if (plain) classes.push('deco-frame--plain');
  if (className) classes.push(className);
  return (
    <div className={classes.join(' ')} style={style}>
      {children}
    </div>
  );
}
