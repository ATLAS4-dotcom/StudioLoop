// Tests for Loopy's real-only cheapest_path: which listings are the same book (ISBN, else course +
// title + edition), the fair range from past StudioLoop sales, and the result when nobody sells it.

import { describe, expect, it } from 'vitest';
import { editionOf, fairFromSales, realCheapestPath, sameBook, type RealCopy, type Sale } from './bookMatch';

const book = (id: string, title: string, over: Partial<RealCopy> = {}): RealCopy => ({
  id, kind: 'book', course: 'BIO 210', title, descr: '', price: 30, lo: 26, hi: 34, seller: 'Sam L.', ...over,
});

describe('editionOf', () => {
  it('reads the common spellings', () => {
    expect(editionOf('Campbell Biology 12th ed')).toBe(12);
    expect(editionOf('Campbell Biology 12th Edition')).toBe(12);
    expect(editionOf('Calculus 3e')).toBe(3);
    expect(editionOf('Calculus, edition 3')).toBe(3);
    expect(editionOf('Campbell Biology')).toBeNull();
    expect(editionOf('BIO 210 lab manual')).toBeNull();
  });
});

describe('sameBook', () => {
  const ref = book('a', 'Campbell Biology 12th ed');
  it('an ISBN decides when both sides give one, across courses too', () => {
    const withIsbn = book('a', 'Bio textbook', { descr: 'ISBN 978-0-13-409341-3' });
    expect(sameBook(withIsbn, book('b', 'Campbell', { course: 'BIO 211', descr: '0134093410' }))).toBe(true);
    expect(sameBook(withIsbn, book('b', 'Bio textbook', { descr: '9780804429573' }))).toBe(false);
  });
  it('otherwise: same course, similar title, same edition when either states one', () => {
    expect(sameBook(ref, book('b', 'BIO 210 Campbell Biology, 12th edition'))).toBe(true);
    expect(sameBook(ref, book('b', 'Campbell Biology 11th ed'))).toBe(false);
    expect(sameBook(ref, book('b', 'Campbell Biology'))).toBe(false); // edition unknown on one side
    expect(sameBook(ref, book('b', 'Campbell Biology 12th ed', { course: 'BIO 211' }))).toBe(false);
    expect(sameBook(ref, book('b', 'Human Anatomy 12th ed'))).toBe(false);
    expect(sameBook(book('a', 'Campbell Biology'), book('b', 'Biology textbook, used'))).toBe(false);
  });
});

describe('fairFromSales', () => {
  it('needs at least two sales; then their lowest and highest price', () => {
    expect(fairFromSales([28])).toBeNull();
    expect(fairFromSales([31, 27, 29])).toStrictEqual({ lo: 27, hi: 31, sales: 3 });
  });
});

describe('realCheapestPath', () => {
  const ref = book('open', 'Campbell Biology 12th ed', { price: 32 });
  const copies = [
    ref,
    book('cheap', 'Campbell Biology (12th edition)', { price: 25, seller: 'Ana P.' }),
    book('mine', 'Campbell Biology 12th ed', { price: 20, mine: true }),
    book('demo', 'Campbell Biology 12th ed', { price: 18, demo: true }),
    book('old', 'Campbell Biology 11th ed', { price: 15 }),
    book('lamp', 'Desk lamp', { kind: 'used', course: null, price: 10 }),
  ];
  const sales: Sale[] = [
    { ...book('s1', 'Campbell Biology 12th ed'), price: 27 },
    { ...book('s2', 'campbell biology 12e'), price: 30 },
    { ...book('s3', 'Campbell Biology 11th ed'), price: 12 },
  ];
  it('real copies of the same book, cheapest first, never yours or a demo seller’s; fair range from past sales', () => {
    expect(realCheapestPath('bio210', ref, copies, sales)).toStrictEqual({
      course: 'BIO 210',
      copies: [
        { id: 'cheap', seller: 'Ana P.', price: 25, fair: '$26–$34' },
        { id: 'open', seller: 'Sam L.', price: 32, fair: '$26–$34', thisListing: true },
      ],
      cheapest: { id: 'cheap', price: 25 },
      fair: '$27–$30', fairFrom: '2 past StudioLoop sales',
    });
  });
  it('fewer than two sales: the listing’s own fair range', () => {
    expect(realCheapestPath('BIO 210', ref, copies, [])).toMatchObject({ fair: '$26–$34', fairFrom: 'this listing’s fair range' });
  });
  it('another course: every real copy of a book for it', () => {
    const other = [book('che', 'Chemistry', { course: 'CHE 201', price: 40 }), book('che2', 'Chemistry notes', { course: 'CHE 201', kind: 'used', price: 5 })];
    expect(realCheapestPath('CHE 201', ref, other, [])).toMatchObject({ copies: [{ id: 'che', price: 40 }], cheapest: { id: 'che' } });
  });
  it('nobody sells it: says so and points to the watch button; no prices at all', () => {
    expect(realCheapestPath('MAT 206', ref, copies, sales)).toStrictEqual({
      course: 'MAT 206', copies: [],
      note: 'No CUNY student is selling this yet. The buyer can search the course in Discover and tap “Ask Loopy to watch for it”.',
    });
  });
  it('null for text that is not a course code', () => {
    expect(realCheapestPath('biology', ref, copies, sales)).toBeNull();
  });
});
