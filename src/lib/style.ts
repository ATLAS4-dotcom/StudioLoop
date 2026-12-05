import type { CSSProperties } from 'react';

// Turns a prototype inline-style string ("bottom:auto;top:52px") into a React style object.
// Used only where the prototype builds style strings at runtime (toastPos, photoSlots[].style).
export function css(s: string): CSSProperties {
  const out: Record<string, string> = {};
  s.split(';').forEach((decl) => {
    const i = decl.indexOf(':');
    if (i < 0) return;
    const prop = decl.slice(0, i).trim();
    const value = decl.slice(i + 1).trim();
    if (!prop) return;
    const key = prop.startsWith('--') ? prop : prop.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
    out[key] = value;
  });
  return out as CSSProperties;
}
