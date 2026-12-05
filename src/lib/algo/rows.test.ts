// Tests for mapping between the prototype's Item and listing_cards rows. The round trip must be
// exact, because the frozen screens read Items.

import { describe, expect, it } from 'vitest';
import { ITEMS } from '../mock';
import { fairRange, itemToCardRow, parseSellerMeta, rowToItem, sellerMeta, type ListingCardRow } from './rows';

describe('row mapping', () => {
  it('round-trips every mock item exactly (seed rows → screens)', () => {
    for (const it of ITEMS) expect(rowToItem(itemToCardRow(it))).toStrictEqual(it);
  });

  it('leaves course out when the row has none', () => {
    const tote = rowToItem(itemToCardRow(ITEMS.filter((x) => x.id === 'tote')[0]));
    expect('course' in tote).toBe(false);
  });

  it('accepts a rating that Postgres numeric returns as a string or a whole number', () => {
    const r: ListingCardRow = { ...itemToCardRow(ITEMS[5]), seller_rating: '5.0' };
    expect(rowToItem(r).smeta).toBe('BMCC · ★ 5.0 · 2 items sold');
    expect(rowToItem({ ...r, seller_rating: 5 }).smeta).toBe('BMCC · ★ 5.0 · 2 items sold');
  });

  it('formats the fair range with an en dash', () => {
    expect(fairRange(30, 38)).toBe('$30–$38');
  });

  it('parses and re-formats every seller meta line', () => {
    for (const it of ITEMS) {
      const m = parseSellerMeta(it.smeta);
      expect(m).not.toBeNull();
      expect(sellerMeta(m!)).toBe(it.smeta);
    }
    expect(parseSellerMeta('BMCC, 4.9 stars')).toBeNull();
  });

  it('refuses an item whose fair range disagrees with lo/hi', () => {
    expect(() => itemToCardRow({ ...ITEMS[0], fair: '$1–$2' })).toThrow(/Fair range/);
  });
});
