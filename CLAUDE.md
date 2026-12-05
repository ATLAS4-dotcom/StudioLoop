# StudioLoop: rules for Claude Code

StudioLoop is a campus marketplace for CUNY students: Discover (find), Loopy (deals + AI helper), Studio (your work). Stack: Next.js App Router + TypeScript. Backend (Supabase, Claude API) comes later.

## Source of truth

1. `design/Final-P0.dc.html`: the approved prototype. Every screen, string, class name and behavior comes from here.
2. `design/screens/*.png`: reference screenshots (390 px wide). The port must match them.
3. `design/PORT-SPEC.md`: how the prototype maps to this codebase, and the order of work.

If this file and the prototype disagree, the prototype wins. If something is unclear, ask. Do not guess.

## Current phase: faithful port (frontend only)

The goal is a pixel- and behavior-identical copy of the prototype in React. It is NOT a redesign.

### Never
- Never restyle, rename classes, or "improve" layout, spacing, colors or copy.
- Never add Tailwind, a UI library, an icon library, or any new dependency without asking.
- Never edit `src/app/studioloop.css`. Overrides needed for the app shell go in `src/app/shell.css` only, with a comment saying why.
- Never rewrite text. Copy every string verbatim, including curly quotes (’ “ ”), the middot (·) and the en dash (–).
- Never add features, screens or states that are not in the prototype.
- Never add a backend, API route, auth or environment variables in this phase.
- Never change the state shape without updating PORT-SPEC.md and telling me.

### Always
- Keep the same element structure, `className`s, inline styles (converted to React style objects), `aria-*` attributes and `role`s as the prototype.
- Copy SVG icons exactly into `src/components/icons.tsx`.
- Work in the slice order in PORT-SPEC.md. One slice per session.
- Plan first and wait for my approval before writing code.
- After each slice: run `npm run build` (no type errors), run `npm run dev`, open every screen in the slice at 390 px wide, and compare it with its reference PNG. List any difference you see before saying the slice is done.
- Commit once per slice: `git commit -m "Port slice N: <name>"`.

## Translating the prototype's template

| Prototype | React |
|---|---|
| `<sc-if value="{{ x }}">…</sc-if>` | `{x && (…)}` |
| `<sc-for list="{{ items }}" as="it">…</sc-for>` | `{items.map((it, i) => (… key={i}))}` |
| `{{ x }}` | `{x}` |
| `onClick="{{ fn }}"` / `onChange="{{ fn }}"` | `onClick={fn}` / `onChange={fn}` |
| `class="a b"` | `className="a b"` |
| `style="gap:16px;padding:16px"` | `style={{ gap: 16, padding: 16 }}` (or a string-to-object helper) |
| `disabled="{{ x }}"` | `disabled={x}` |
| `aria-pressed="{{ x }}"` (string "true"/"false") | `aria-pressed={x === 'true'}` |
| `hint-placeholder-*` attributes | ignore them |
| `<textarea value="{{ x }}">` | controlled `<textarea value={x} onChange=…>` |
| `class Component extends DCLogic` | a `useReducer` store + a pure `view(state)` function (see PORT-SPEC.md) |

## Layout shell

The CSS assumes everything sits inside `.phone` inside `.sl.p0`. Render the app as:

```tsx
<div className="sl p0 app-root">
  <div className="phone app-phone">…screens, tab bar, toast, sheets…</div>
</div>
```

`shell.css` makes `.app-phone` fill the viewport: width 100%, max-width 430px, height 100dvh, margin 0 auto, no border, no border radius. Do not render the left demo panel or the phone's black frame.

## Commands
- `npm run dev`: local server at http://localhost:3000
- `npm run build`: must pass before every commit
- Test in Chrome DevTools device mode, iPhone 14 Pro (390 × 844).
