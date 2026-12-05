// Unit tests for the seller's price (T3): validation, typing, the stepper past the fair range, and
// the note under the price.

import { describe, expect, it } from 'vitest';
import { parsePrice, PRICE_MAX, PRICE_MIN, PRICE_RULE, priceNote, stepPrice, validPrice } from './price';

describe('validPrice', () => {
  it('accepts whole dollars from $1 to $500 only', () => {
    expect([PRICE_MIN, PRICE_MAX]).toStrictEqual([1, 500]);
    expect([1, 24, 500].map(validPrice)).toStrictEqual([true, true, true]);
    expect([0, -3, 501, 12.5, NaN, Infinity].map(validPrice)).toStrictEqual([false, false, false, false, false, false]);
  });
});

describe('parsePrice (the typed price)', () => {
  it('reads whole dollars, with or without a $', () => {
    expect(parsePrice('24')).toBe(24);
    expect(parsePrice('$30')).toBe(30);
    expect(parsePrice(' 7 ')).toBe(7);
  });

  it('an empty field is 0 (not a valid price); anything else is refused so the field keeps its value', () => {
    expect(parsePrice('')).toBe(0);
    expect(parsePrice('12.5')).toBeNull();
    expect(parsePrice('abc')).toBeNull();
    expect(parsePrice('-4')).toBeNull();
    expect(parsePrice('12345')).toBeNull();
  });
});

describe('stepPrice (−/+)', () => {
  it('moves past both ends of Loopy’s fair range', () => {
    // Fair range $12–$25: the stepper is not held to it.
    expect(stepPrice(25, +1)).toBe(26);
    expect(stepPrice(12, -1)).toBe(11);
  });

  it('stops at $1 and $500', () => {
    expect(stepPrice(1, -1)).toBe(1);
    expect(stepPrice(500, +1)).toBe(500);
  });

  it('steps back into the allowed range from an invalid typed value', () => {
    expect(stepPrice(0, +1)).toBe(1);
    expect(stepPrice(0, -1)).toBe(1);
    expect(stepPrice(900, -1)).toBe(500);
  });
});

describe('priceNote', () => {
  it('is empty inside the fair range, a soft note outside it, never an error', () => {
    expect(priceNote(19, 12, 25)).toStrictEqual({ text: '', error: false });
    expect(priceNote(12, 12, 25)).toStrictEqual({ text: '', error: false });
    expect(priceNote(30, 12, 25)).toStrictEqual({ text: 'Above Loopy’s fair range ($12–$25)', error: false });
    expect(priceNote(5, 12, 25)).toStrictEqual({ text: 'Below Loopy’s fair range ($12–$25)', error: false });
  });

  it('gives the rule, as an error, for a price the server would refuse', () => {
    expect(priceNote(0, 12, 25)).toStrictEqual({ text: PRICE_RULE, error: true });
    expect(priceNote(501, 12, 25)).toStrictEqual({ text: 'Enter a whole-dollar price from $1 to $500.', error: true });
  });
});
