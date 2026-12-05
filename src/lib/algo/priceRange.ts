// Fair price range for a new listing. Comparable sales decide when there are enough of them;
// Claude's estimate is only the fallback. The model never sets the range on its own.
// Rules: whole dollars, $1–$500, lo ≤ p ≤ hi, and a used textbook stays under the bookstore's new price.

export type PriceEstimate = { low: number; high: number };
export type PriceRange = { lo: number; hi: number; p: number; basis: 'comps' | 'estimate'; n: number };

export const MIN_COMPS = 3;
export const PRICE_FLOOR = 1;
export const PRICE_CEIL = 500;

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

// Linear-interpolated quantile of a sorted list (the common "type 7" definition).
export function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q, i = Math.floor(pos), f = pos - i;
  return i + 1 < sorted.length ? sorted[i] + f * (sorted[i + 1] - sorted[i]) : sorted[i];
}

// comps: prices of comparable listings and sales. storePrice: the bookstore's new price, for textbooks.
export function priceRange(comps: number[], estimate: PriceEstimate, storePrice?: number): PriceRange {
  const clean = comps.filter((c) => Number.isFinite(c) && c > 0).sort((a, b) => a - b);
  let lo: number, hi: number, p: number, basis: PriceRange['basis'];
  if (clean.length >= MIN_COMPS) {
    lo = Math.round(quantile(clean, 0.25)); hi = Math.round(quantile(clean, 0.75)); p = Math.round(quantile(clean, 0.5)); basis = 'comps';
  } else {
    const a = Number.isFinite(estimate.low) ? estimate.low : PRICE_FLOOR, b = Number.isFinite(estimate.high) ? estimate.high : a;
    lo = Math.round(Math.min(a, b)); hi = Math.round(Math.max(a, b)); p = Math.round((lo + hi) / 2); basis = 'estimate';
  }
  let cap = PRICE_CEIL;
  if (storePrice !== undefined && Number.isFinite(storePrice) && storePrice > PRICE_FLOOR) { cap = Math.min(cap, Math.round(storePrice) - 1); }
  hi = clamp(hi, PRICE_FLOOR, cap);
  lo = clamp(lo, PRICE_FLOOR, hi);
  p = clamp(p, lo, hi);
  return { lo, hi, p, basis, n: clean.length };
}
