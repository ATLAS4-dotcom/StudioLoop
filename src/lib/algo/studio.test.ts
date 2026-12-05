// Tests for the pure Studio helpers: row mapping, deal counts, the rating average and the stats strip.

import { describe, expect, it } from 'vitest';
import { averageRating, dealCounts, rowToStudioWork, specialtyText, studioStats } from './studio';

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
    const mg = (price: number, sold = false, paused = false) => ({ price, mto: false, paused, sold });
    expect(studioStats([mg(25, true), mg(30, true), mg(18), mg(9, false, true)])).toStrictEqual({ listed: '2', sold: '2', earned: '$55' });
  });
});

describe('specialtyText', () => {
  it('uses the first two interests from onboarding, or nothing', () => {
    expect(specialtyText(['Crochet', 'Textbooks', 'Tech'])).toBe(' · Crochet & Textbooks');
    expect(specialtyText(['Jewelry'])).toBe(' · Jewelry');
    expect(specialtyText([])).toBe('');
  });
});
