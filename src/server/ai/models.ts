import 'server-only';

// Model per AI route (approved plan, decision 3). Exact IDs, no date suffixes.
// Opus 5.5 where quality decides money (the listing draft, Loopy's tool loop); Haiku 5.5 for the
// high-volume Safety classifier, which runs on every listing edit and message.
export const MODELS = {
  draft: 'claude-opus-5-5',
  loopy: 'claude-opus-5-5',
  safety: 'claude-haiku-5-5',
} as const;

// Opus 5.5 always thinks; effort is its only speed control (thinking "disabled" is a 400).
// Haiku 5.5 accepts thinking "disabled" at effort high or below: a label needs no reasoning trace.
export const EFFORT = { draft: 'low', loopy: 'low', safety: 'low' } as const;
