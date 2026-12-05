import type { CSSProperties, ReactNode } from 'react';

// The prototype's stepper: <div class="stepper"><button aria-label="Lower …">−</button><output …>…</output><button aria-label="Raise …">+</button></div>
// Used by the buy sheet (offer), custom order sheet (budget), post review (price) and manage listing (price).
// The custom order sheet's copy has its own grid columns, an output font size and no aria-live, so those are props.
export function Stepper({ lower, raise, onLower, onRaise, children, style, outputStyle, live = true }: {
  lower: string; raise: string; onLower: () => void; onRaise: () => void; children: ReactNode;
  style?: CSSProperties; outputStyle?: CSSProperties; live?: boolean;
}) {
  return (
    <div className="stepper" style={style}><button type="button" aria-label={lower} onClick={onLower}>−</button><output aria-live={live ? 'polite' : undefined} style={outputStyle}>{children}</output><button type="button" aria-label={raise} onClick={onRaise}>+</button></div>
  );
}
