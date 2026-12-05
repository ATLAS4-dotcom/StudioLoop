// Unit tests for the Safety eval's scoring, checked against counts worked out by hand.

import { describe, expect, it } from 'vitest';
import { accuracy, binaryScore, confusion, pct, type Scored } from './metrics';

const rows: Scored[] = [
  { expected: 'block', got: 'block' },
  { expected: 'block', got: 'review' },
  { expected: 'block', got: 'allow' },
  { expected: 'review', got: 'review' },
  { expected: 'allow', got: 'allow' },
  { expected: 'allow', got: 'block' },
];

describe('binaryScore', () => {
  it('scores "should Safety stop this?" (review or block)', () => {
    // stopped and should be: block→block, block→review, review→review (3); stopped wrongly: allow→block (1);
    // missed: block→allow (1); correctly let through: allow→allow (1).
    expect(binaryScore(rows, ['review', 'block'])).toStrictEqual({ tp: 3, fp: 1, fn: 1, tn: 1, precision: 0.75, recall: 0.75 });
  });

  it('scores "should this be blocked?"', () => {
    expect(binaryScore(rows, ['block'])).toMatchObject({ tp: 1, fp: 1, fn: 2, tn: 2, precision: 0.5 });
    expect(binaryScore(rows, ['block']).recall).toBeCloseTo(1 / 3);
  });

  it('counts an empty side as perfect rather than dividing by zero', () => {
    expect(binaryScore([{ expected: 'allow', got: 'allow' }], ['block'])).toMatchObject({ precision: 1, recall: 1 });
  });
});

describe('confusion, accuracy and pct', () => {
  it('fills every cell and counts exact matches', () => {
    expect(confusion(rows)).toStrictEqual({
      allow: { allow: 1, review: 0, block: 1 },
      review: { allow: 0, review: 1, block: 0 },
      block: { allow: 1, review: 1, block: 1 },
    });
    expect(accuracy(rows)).toBe(0.5);
    expect(pct(0.9375)).toBe('94%');
  });
});
