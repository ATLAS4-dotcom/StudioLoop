// Tests for the pure Studio helpers: row mapping, deal counts, the rating average and the stats strip.

import { describe, expect, it } from 'vitest';
import { averageRating, dealCounts, doneSales, rowToStudioWork, specialtyText, studioStats } from './studio';

describe('rowToStudioWork', () => {
  it('maps a sold or paused row to the Manage flags, with no invented views or saves', () => {
    const row = { id: 'l1', kind: 'diy' as const, title: 'Beaded bracelet', price: 12, tile: '#F3E2D2', ic: 'gem' as const, status: 'sold' as const, mto: true, in_review: false };
    expect(rowToStudioWork(row, 2)).toStrictEqual({
      id: 'l1', t: 'Beaded bracelet', ic: 'gem', tile: '#F3E2D2', k: 'diy', views: 0, saves: 0, deals: 2, held: false,
      mg: { price: 12, mto: true, paused: false, sold: true },
    });
    expect(rowToStudioWork({ ...row, status: 'paused' }, 0).mg).toMatchObject({ paused: true, sold: false });
    expect(rowToStudioWork({ ...row, in_review: true }, 0).held).toBe(true);
  });
});

describe('dealCounts', () => {
  it('counts deals per listing', () => {
    expect(dealCounts([{ listing_id: 'a' }, { listing_id: 'b' }, { listing_id: 'a' }])).toStrictEqual({ a: 2, b: 1 });
  });
});

describe('averageRating', () => {
  it('is null with no ratings, so a new seller never shows a rating nobody gave', () => {
    expect(averageRating([])).toBeNull();
  });
  it('averages to one decimal like the prototype’s 4.8', () => {
    expect(averageRating([5, 4])).toBe('4.5');
    expect(averageRating([5, 4, 4])).toBe('4.3');
    expect(averageRating([5])).toBe('5.0');
  });
});

describe('studioStats', () => {
  it('a new user: 0 listed, 0 sold, $0 earned', () => {
    expect(studioStats([])).toStrictEqual({ listed: '0', sold: '0', earned: '$0' });
  });
  it('earned is the sum of sold prices; paused still counts as listed', () => {
    const mg = (price: number, sold = false, paused = false) => ({ mg: { price, mto: false, paused, sold } });
    expect(studioStats([mg(25, true), mg(30, true), mg(18), mg(9, false, true)])).toStrictEqual({ listed: '2', sold: '2', earned: '$55' });
  });
  it("counts every finished sale of a handmade piece that stays listed (the maker's case)", () => {
    const hat = { mg: { price: 26, mto: true, paused: false, sold: false }, sales: [{ id: 'd1', price: 26 }, { id: 'd2', price: 24 }] };
    expect(studioStats([hat])).toStrictEqual({ listed: '1', sold: '2', earned: '$50' });
  });
  it('counts a used item that is both marked sold and has a done deal once, at the agreed price', () => {
    const lamp = { mg: { price: 14, mto: false, paused: false, sold: true }, sales: [{ id: 'd1', price: 12 }] };
    expect(studioStats([lamp])).toStrictEqual({ listed: '0', sold: '1', earned: '$12' });
  });
});

describe('doneSales', () => {
  it('keeps only done deals with a price, grouped by listing', () => {
    const rows = [
      { id: 'd1', listing_id: 'l1', stage: 'done', price: 15 },
      { id: 'd2', listing_id: 'l1', stage: 'done', price: 12 },
      { id: 'd3', listing_id: 'l1', stage: 'booked', price: 15 },
      { id: 'd4', listing_id: 'l2', stage: 'sent', price: null },
    ];
    expect(doneSales(rows)).toStrictEqual({ l1: [{ id: 'd1', price: 15 }, { id: 'd2', price: 12 }] });
  });
});

describe('specialtyText', () => {
  it('uses the first two interests from onboarding, or nothing', () => {
    expect(specialtyText(['Crochet', 'Textbooks', 'Tech'])).toBe(' · Crochet & Textbooks');
    expect(specialtyText(['Jewelry'])).toBe(' · Jewelry');
    expect(specialtyText([])).toBe('');
  });
});
