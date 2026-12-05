// Tests for the fair price range: comps vs. estimate, outliers, the bookstore cap, and the
// whole-dollar and lo ≤ p ≤ hi rules over random inputs.

import { describe, expect, it } from 'vitest';
import { PRICE_CEIL, PRICE_FLOOR, priceRange, quantile } from './priceRange';

describe('quantile', () => {
  it('interpolates linearly', () => {
    expect(quantile([10, 20, 30, 40], 0.5)).toBe(25);
    expect(quantile([10, 20, 30, 40], 0.25)).toBe(17.5);
    expect(quantile([7], 0.75)).toBe(7);
  });
});

describe('priceRange', () => {
  it('uses comps (P25–P75, median) when there are at least 3', () => {
    expect(priceRange([10, 12, 14, 16, 18], { low: 1, high: 99 })).toStrictEqual({ lo: 12, hi: 16, p: 14, basis: 'comps', n: 5 });
  });

  it('falls back to the estimate with fewer than 3 comps', () => {
    expect(priceRange([], { low: 22, high: 30 })).toStrictEqual({ lo: 22, hi: 30, p: 26, basis: 'estimate', n: 0 });
    expect(priceRange([20, 25], { low: 22, high: 30 }).basis).toBe('estimate');
  });

  it('accepts a reversed estimate and rounds to whole dollars', () => {
    expect(priceRange([], { low: 30.4, high: 21.6 })).toStrictEqual({ lo: 22, hi: 30, p: 26, basis: 'estimate', n: 0 });
  });

  it('resists one outlier', () => {
    const r = priceRange([10, 11, 12, 13, 400], { low: 1, high: 2 });
    expect(r.hi).toBeLessThanOrEqual(13);
  });

  it('ignores junk comps', () => {
    expect(priceRange([NaN, -5, 0, Infinity, 10, 12, 14], { low: 1, high: 2 })).toMatchObject({ basis: 'comps', n: 3, lo: 11, hi: 13, p: 12 });
  });

  it('clamps to $1–$500', () => {
    expect(priceRange([], { low: -20, high: 0 })).toMatchObject({ lo: 1, hi: 1, p: 1 });
    expect(priceRange([], { low: 900, high: 2000 })).toMatchObject({ lo: 500, hi: 500, p: 500 });
    expect(priceRange([], { low: NaN, high: NaN })).toMatchObject({ lo: 1, hi: 1, p: 1 });
  });

  it('keeps a used textbook under the bookstore price', () => {
    expect(priceRange([], { low: 120, high: 160 }, 142)).toMatchObject({ lo: 120, hi: 141, p: 140 });
    expect(priceRange([150, 160, 170], { low: 1, high: 2 }, 142)).toMatchObject({ lo: 141, hi: 141, p: 141 });
  });

  it('always returns whole dollars with lo ≤ p ≤ hi inside the bounds', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let n = 0; n < 1000; n++) {
      const comps = Array.from({ length: Math.floor(rnd() * 8) }, () => rnd() * 700 - 50);
      const est = { low: rnd() * 800 - 100, high: rnd() * 800 - 100 };
      const store = rnd() < 0.3 ? rnd() * 300 : undefined;
      const r = priceRange(comps, est, store);
      for (const v of [r.lo, r.hi, r.p]) { expect(Number.isInteger(v)).toBe(true); expect(v).toBeGreaterThanOrEqual(PRICE_FLOOR); expect(v).toBeLessThanOrEqual(PRICE_CEIL); }
      expect(r.lo).toBeLessThanOrEqual(r.p);
      expect(r.p).toBeLessThanOrEqual(r.hi);
      if (store !== undefined && store > 1) expect(r.hi).toBeLessThanOrEqual(Math.max(PRICE_FLOOR, Math.round(store) - 1));
    }
  });
});
