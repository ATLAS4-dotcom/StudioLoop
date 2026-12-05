// Tests for the cheapest way to get a course's book (library → classmate → bookstore).

import { describe, expect, it } from 'vitest';
import { ITEMS, LADDER } from '../mock';
import { cheapestPath, normCourse, type PathListing } from './cheapestPath';

const listings: PathListing[] = ITEMS;

describe('normCourse', () => {
  it('normalises course codes the way Discover search does', () => {
    expect(normCourse('bio 210')).toBe('BIO 210');
    expect(normCourse(' BIO210 ')).toBe('BIO 210');
    expect(normCourse('Eng-101')).toBe('ENG 101');
    expect(normCourse('biology')).toBe('');
    expect(normCourse('BIO 2100')).toBe('');
  });
});

describe('cheapestPath', () => {
  it('BIO 210: library first, then Andre’s $35 copy, then the $142 bookstore copy', () => {
    expect(cheapestPath('BIO 210', listings, LADDER)).toStrictEqual({
      course: 'BIO 210', library: { onReserve: true, price: 0 },
      classmate: { id: 'bio', seller: 'Andre K.', price: 35, fair: '$30–$38' },
      store: { price: 142 }, best: 'library', savingsVsStore: 142,
    });
  });

  it('MAT 206: no reserve and no used book (the calculator is not a book), so the bookstore', () => {
    expect(cheapestPath('mat206', listings, LADDER)).toMatchObject({ classmate: null, best: 'store', savingsVsStore: 0 });
  });

  it('picks the lowest-priced copy and skips your own listings', () => {
    const extra: PathListing[] = [
      { id: 'z', k: 'book', course: 'MAT 206', price: 60, seller: 'Zoe', fair: '$50–$70' },
      { id: 'y', k: 'book', course: 'MAT 206', price: 55, seller: 'Yan', fair: '$50–$70' },
      { id: 'me', k: 'book', course: 'MAT 206', price: 5, seller: 'You', fair: '', mine: true },
    ];
    const r = cheapestPath('MAT 206', listings.concat(extra), LADDER);
    expect(r?.classmate?.id).toBe('y');
    expect(r?.best).toBe('classmate');
    expect(r?.savingsVsStore).toBe(129 - 55);
  });

  it('returns null for an unknown or malformed course', () => {
    expect(cheapestPath('CHE 201', listings, LADDER)).toBeNull();
    expect(cheapestPath('crochet', listings, LADDER)).toBeNull();
  });
});
