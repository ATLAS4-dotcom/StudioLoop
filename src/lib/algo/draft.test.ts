// Tests for turning Claude's draft into the review screen's draft: pricing from comparable listings,
// the estimate fallback, the bookstore cap and the fixed "why" templates.

import { describe, expect, it } from 'vitest';
import { courseCode, draftCategory, toDraft, whyLine } from './draft';

const base = { kind: 'diy' as const, title: '  Crochet bucket hat, sage green ', description: 'Hand-crocheted.', tags: ['Crochet'], category: 'Crochet', estimate: { low: 20, high: 30 } };

describe('toDraft', () => {
  it('prices from comparable listings when there are at least 3, never from Claude', () => {
    const r = toDraft(base, [22, 24, 26, 28, 30], undefined);
    expect(r.draft).toMatchObject({ t: 'Crochet bucket hat, sage green', lo: 24, hi: 28, p: 26, cat: 'Crochet', ic: 'hat', tile: '#DCEBD8' });
    expect(r.draft.why).toBe('From 5 similar listings at CUNY.');
    expect(r.basis).toBe('comps');
  });

  it('falls back to Claude’s estimate with fewer comps, and says so', () => {
    const r = toDraft(base, [25], undefined);
    expect(r.draft).toMatchObject({ lo: 20, hi: 30, p: 25 });
    expect(r.draft.why).toBe('No similar CUNY sales yet, so this is Loopy’s estimate from your photos.');
  });

  it('a textbook gets its course code and stays under the bookstore price', () => {
    const r = toDraft({ ...base, kind: 'book', tags: [], category: 'bio-212 lab manual', estimate: { low: 40, high: 90 } }, [], 64);
    expect(r.draft).toMatchObject({ cat: 'BIO 212', lo: 40, hi: 63, ic: 'book', tile: '#D9E4F5' });
    expect(r.draft.why).toBe('Bookstore sells it new for $64. Loopy’s estimate keeps it under that.');
    const c = toDraft({ ...base, kind: 'book', category: 'BIO 212' }, [18, 20, 22, 26], 64);
    expect(c.draft.why).toBe('Bookstore sells it new for $64. Used copies at CUNY go for $20–$23.');
  });

  it('keeps the prototype’s sample look when the tag is unknown', () => {
    expect(toDraft({ ...base, kind: 'used', tags: ['Art'] }, [], undefined).draft).toMatchObject({ ic: 'lamp', tile: '#ECE6DA' });
  });
});

describe('helpers', () => {
  it('normalise course codes', () => {
    expect(courseCode('bio 210')).toBe('BIO 210');
    expect(courseCode('MAT-206 calculus')).toBe('MAT 206');
    expect(courseCode('Biology')).toBeNull();
    expect(draftCategory('book', 'Biology')).toBe('Biology');
    expect(draftCategory('diy', '  ')).toBe('Crochet');
  });
  it('why lines are fixed templates', () => {
    expect(whyLine({ lo: 1, hi: 2, p: 1, basis: 'comps', n: 3 }, 'book')).toBe('From 3 similar copies at CUNY.');
  });
});
