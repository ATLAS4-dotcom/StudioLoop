import type { CSSProperties } from 'react';

// Turns a prototype inline-style string ("bottom:auto;top:52px") into a React style object.
// Used only where the prototype builds style strings at runtime (toastPos, photoSlots[].style).
// Semicolons inside parentheses (url(data:image/svg+xml;charset=utf-8,…)) do not end a declaration.
export function css(s: string): CSSProperties {
  const out: Record<string, string> = {};
  const decls: string[] = [];
  let depth = 0, start = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charAt(i);
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === ';' && depth === 0) { decls.push(s.slice(start, i)); start = i + 1; }
  }
  decls.push(s.slice(start));
  decls.forEach((decl) => {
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
