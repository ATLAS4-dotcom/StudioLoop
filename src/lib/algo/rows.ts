// Mapping between database rows and the prototype's Item shape.
// The listing_cards view returns raw fields; formatting (fair range, seller meta line) happens here,
// in one tested place, so rowToItem(seed rows) is exactly ITEMS and the screens cannot drift.

import type { IconKey, Item, Kind } from '../mock';

// One row of the public.listing_cards view (supabase/migrations).
export type ListingCardRow = {
  id: string; kind: Kind; title: string; cat: string; course: string | null;
  price: number; lo: number; hi: number; tile: string; ic: IconKey; tags: string[]; descr: string; suggested_offer: number;
  seller_name: string; seller_ini: string; seller_bg: string; seller_college: string;
  seller_rating: number | string; seller_sold: number; seller_sold_noun: string;
};

export type SellerMeta = { college: string; rating: number; sold: number; noun: string };

/**
 * The fair-range label shown on cards.
 * @returns e.g. "$30–$38", with the prototype's en dash.
 */
export function fairRange(lo: number, hi: number): string {
  return '$' + lo + '–$' + hi;
}

/**
 * The seller line shown on cards, built from separate database columns.
 * @param m College, rating, items sold and the noun for them.
 * @returns e.g. "BMCC · ★ 4.9 · 6 books sold", exactly as the prototype writes it.
 */
export function sellerMeta(m: SellerMeta): string {
  return m.college + ' · ★ ' + Number(m.rating).toFixed(1) + ' · ' + m.sold + ' ' + m.noun + ' sold';
}

/**
 * The inverse of sellerMeta, used to build the seed from mock.ts.
 * @param s A seller line such as "BMCC · ★ 4.9 · 6 books sold".
 * @returns Its parts, or null when the line has another shape.
 */
export function parseSellerMeta(s: string): SellerMeta | null {
  const m = /^(.+) · ★ (\d\.\d) · (\d+) (.+) sold$/.exec(s);
  return m ? { college: m[1], rating: Number(m[2]), sold: Number(m[3]), noun: m[4] } : null;
}

/**
 * The listing_cards row that would represent a mock item. Used to build the seed from mock.ts.
 * @param it A prototype item.
 * @returns The row.
 * @throws When the item cannot be represented exactly, so the seed can never silently drift from ITEMS.
 */
export function itemToCardRow(it: Item): ListingCardRow {
  const m = parseSellerMeta(it.smeta);
  if (!m) throw new Error('Unparseable seller meta for ' + it.id + ': ' + it.smeta);
  if (it.fair !== fairRange(it.lo, it.hi)) throw new Error('Fair range does not match lo/hi for ' + it.id);
  return {
    id: it.id, kind: it.k, title: it.t, cat: it.cat, course: it.course ?? null, price: it.price, lo: it.lo, hi: it.hi, tile: it.tile, ic: it.ic,
    tags: it.tags, descr: it.desc, suggested_offer: it.offer, seller_name: it.seller, seller_ini: it.ini, seller_bg: it.sbg,
    seller_college: m.college, seller_rating: m.rating, seller_sold: m.sold, seller_sold_noun: m.noun,
  };
}

/**
 * A listing_cards row as the prototype's Item, the shape every screen reads.
 * A test checks that the seeded rows map back to ITEMS exactly, which keeps the frozen screens safe.
 * @param r A row from the listing_cards view.
 * @returns The item (no `course` key when the row has none, as in mock.ts).
 */
export function rowToItem(r: ListingCardRow): Item {
  const it: Item = {
    id: r.id, k: r.kind, t: r.title, seller: r.seller_name, ini: r.seller_ini, sbg: r.seller_bg,
    smeta: sellerMeta({ college: r.seller_college, rating: Number(r.seller_rating), sold: r.seller_sold, noun: r.seller_sold_noun }),
    cat: r.cat, price: r.price, fair: fairRange(r.lo, r.hi), lo: r.lo, hi: r.hi, tile: r.tile, ic: r.ic, tags: r.tags, desc: r.descr, offer: r.suggested_offer,
  };
  // ITEMS leaves course out entirely when there is none; keep that shape.
  if (r.course) { it.course = r.course; }
  return it;
}
