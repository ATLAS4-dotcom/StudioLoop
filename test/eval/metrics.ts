// Scoring for the Safety eval (npm run eval:safety): confusion matrix, precision and recall.
// Pure functions, unit-tested in metrics.test.ts, so the numbers the eval prints can be trusted.

export type Verdict = 'allow' | 'review' | 'block';
export const VERDICTS: Verdict[] = ['allow', 'review', 'block'];

/** One scored case: what a person labelled, and what the classifier said. */
export type Scored = { expected: Verdict; got: Verdict };

/** Precision and recall for one yes/no question, with the counts behind them. */
export type BinaryScore = { tp: number; fp: number; fn: number; tn: number; precision: number; recall: number };

/**
 * Precision and recall for one yes/no question about each case, e.g. "should Safety stop this?".
 * precision = of the cases the classifier said yes to, the share that really were yes.
 * recall    = of the cases that really were yes, the share the classifier caught.
 * @param rows The scored cases.
 * @param positive Which verdicts count as "yes" (the same set for the label and the answer).
 * @returns The counts and both rates. A rate with nothing to divide by is 1 (nothing was wrong).
 */
export function binaryScore(rows: Scored[], positive: Verdict[]): BinaryScore {
  let tp = 0, fp = 0, fn = 0, tn = 0;
  for (const r of rows) {
    const wanted = positive.includes(r.expected);
    const said = positive.includes(r.got);
    if (wanted && said) tp++;
    else if (!wanted && said) fp++;
    else if (wanted && !said) fn++;
    else tn++;
  }
  return { tp, fp, fn, tn, precision: tp + fp === 0 ? 1 : tp / (tp + fp), recall: tp + fn === 0 ? 1 : tp / (tp + fn) };
}

/**
 * A 3 × 3 confusion matrix: matrix[expected][got] = how many cases.
 * @param rows The scored cases.
 * @returns Counts for every pair of verdicts, zeros included.
 */
export function confusion(rows: Scored[]): Record<Verdict, Record<Verdict, number>> {
  const m = {} as Record<Verdict, Record<Verdict, number>>;
  for (const e of VERDICTS) m[e] = { allow: 0, review: 0, block: 0 };
  for (const r of rows) m[r.expected][r.got]++;
  return m;
}

/**
 * The share of cases where the verdict matches the label exactly.
 * @param rows The scored cases.
 * @returns A number from 0 to 1 (1 for no cases).
 */
export function accuracy(rows: Scored[]): number {
  if (rows.length === 0) return 1;
  return rows.filter((r) => r.expected === r.got).length / rows.length;
}

/** Formats a rate as a whole percentage, e.g. 0.9375 → "94%". */
export function pct(x: number): string {
  return Math.round(x * 100) + '%';
}
