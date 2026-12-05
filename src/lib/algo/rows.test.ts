// Tests for mapping between the prototype's shapes and database rows. The Item round trip must be
// exact, because the frozen screens read Items; deal and listing writes may only touch allowed columns.

import { describe, expect, it } from 'vitest';
import { ITEMS } from '../mock';
import { dealPatchToRow, fairRange, itemToCardRow, mgToListingRow, parseSellerMeta, rowToDeal, rowToItem, sellerMeta, withReputation, type ListingCardRow } from './rows';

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

describe('deal and listing rows', () => {
  const row = { listing_id: 'bio', stage: 'accepted' as const, offer: 33, counter: 34, price: 34, msg: null, slots: null, slot: 1, counter_seen: true, rating: null };

  it('turns a deals row into a Deal, leaving null fields unset', () => {
    expect(rowToDeal(row)).toStrictEqual({ stage: 'accepted', offer: 33, counter: 34, price: 34, slots: [], slot: 1, counterSeen: true });
  });

  it('sends only the columns the browser may update', () => {
    expect(dealPatchToRow({ stage: 'booked', counterSeen: true, rating: 5, slot: 0, offer: 1, msg: 'x', slots: [] })).toStrictEqual({ stage: 'booked', counter_seen: true, rating: 5, slot: 0 });
    expect(dealPatchToRow({ msg: 'x' })).toStrictEqual({});
  });

  it('maps the Manage screen to price, mto and status (sold wins over paused)', () => {
    expect(mgToListingRow({ price: 18, mto: true, paused: false, sold: false })).toStrictEqual({ price: 18, mto: true, status: 'live' });
    expect(mgToListingRow({ price: 18, mto: false, paused: true, sold: false }).status).toBe('paused');
    expect(mgToListingRow({ price: 18, mto: false, paused: true, sold: true }).status).toBe('sold');
  });
});

describe('seller reputation', () => {
  it('a seller nobody has rated yet is a “New seller”, never ★ 5.0', () => {
    expect(sellerMeta({ college: 'BMCC', rating: null, sold: 0, noun: 'items' })).toBe('BMCC · New seller');
  });
  it('withReputation replaces the stored values for a real seller and leaves a demo seller alone', () => {
    const row = itemToCardRow(ITEMS[0]);
    expect(withReputation(row, undefined)).toBe(row);
    expect(rowToItem(withReputation(row, { rating: null, sold: 0 })).smeta).toBe('BMCC · New seller');
    expect(rowToItem(withReputation(row, { rating: '4.5', sold: 2 })).smeta).toBe('BMCC · ★ 4.5 · 2 books sold');
  });
});
