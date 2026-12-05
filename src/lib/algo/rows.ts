// Mapping between database rows and the prototype's shapes (Item, Deal, the Manage screen's Mg).
// The listing_cards view returns raw fields; formatting (fair range, seller meta line) happens here,
// in one tested place, so rowToItem(seed rows) is exactly ITEMS and the screens cannot drift.

import type { IconKey, Item, Kind } from '../mock';
import type { Deal, DealStage, Mg, Slot } from '../state';

// One row of the public.listing_cards view (supabase/migrations).
export type ListingCardRow = {
  id: string; kind: Kind; title: string; cat: string; course: string | null;
  price: number; lo: number; hi: number; tile: string; ic: IconKey; tags: string[]; descr: string; suggested_offer: number;
  seller_name: string; seller_ini: string; seller_bg: string; seller_college: string;
  seller_rating: number | string | null; seller_sold: number; seller_sold_noun: string;
};

// rating null: nobody has rated this seller yet.
export type SellerMeta = { college: string; rating: number | null; sold: number; noun: string };

/** A real (not demo) seller's reputation from the ratings table: average stars (null: none yet) and rated sales. */
export type Reputation = { rating: string | null; sold: number };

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
 * @returns e.g. "BMCC · ★ 4.9 · 6 books sold", exactly as the prototype writes it, or "BMCC · New seller"
 *   when nobody has rated the seller yet.
 */
export function sellerMeta(m: SellerMeta): string {
  if (m.rating === null) return m.college + ' · New seller';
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
    smeta: sellerMeta({ college: r.seller_college, rating: r.seller_rating === null ? null : Number(r.seller_rating), sold: r.seller_sold, noun: r.seller_sold_noun }),
    cat: r.cat, price: r.price, fair: fairRange(r.lo, r.hi), lo: r.lo, hi: r.hi, tile: r.tile, ic: r.ic, tags: r.tags, desc: r.descr, offer: r.suggested_offer,
  };
  // ITEMS leaves course out entirely when there is none; keep that shape.
  if (r.course) { it.course = r.course; }
  return it;
}

/**
 * Puts a real seller's reputation on their card row in place of the stored profile values.
 * Why: profiles.rating and sold_count start at 5.0 and 0 for every new profile and are only seeded for
 * the demo sellers, so showing them for a real student would claim a rating nobody gave.
 * @param row A listing_cards row.
 * @param rep The seller's reputation, or undefined for a demo seller (who keeps the seeded values).
 * @returns The row to pass to rowToItem().
 */
export function withReputation(row: ListingCardRow, rep: Reputation | undefined): ListingCardRow {
  if (!rep) return row;
  return { ...row, seller_rating: rep.rating, seller_sold: rep.sold };
}

// One row of public.deals as the browser reads it (the buyer's own deals).
export type DealRow = {
  listing_id: string; stage: DealStage; offer: number; counter: number | null; price: number | null; msg: string | null;
  slots: Slot[] | null; slot: number; counter_seen: boolean; rating: number | null;
};

/**
 * A deals row as the prototype's Deal, the shape st.deals holds.
 * @param r A row from public.deals.
 * @returns The deal, leaving out the optional fields that are null in the row (as the prototype leaves them unset).
 */
export function rowToDeal(r: DealRow): Deal {
  const d: Deal = { stage: r.stage, offer: r.offer, slots: r.slots ?? [], slot: r.slot, counterSeen: r.counter_seen };
  if (r.msg !== null) d.msg = r.msg;
  if (r.counter !== null) d.counter = r.counter;
  if (r.price !== null) d.price = r.price;
  if (r.rating !== null) d.rating = r.rating;
  return d;
}

/** The deals columns the browser may update (RLS migration: stage, counter, price, counter_seen, slot, rating). */
export type DealPatchRow = Partial<{ stage: DealStage; counter: number; price: number; counter_seen: boolean; slot: number; rating: number }>;

/**
 * The columns to update for a change to a deal in state (actions.setDeal).
 * @param patch The fields that changed.
 * @returns Only the columns the browser is allowed to write; the offer, message and meetup slots are
 *   set by /api/deals after Safety and are never sent from here.
 */
export function dealPatchToRow(patch: Partial<Deal>): DealPatchRow {
  const row: DealPatchRow = {};
  if (patch.stage !== undefined) row.stage = patch.stage;
  if (patch.counter !== undefined) row.counter = patch.counter;
  if (patch.price !== undefined) row.price = patch.price;
  if (patch.counterSeen !== undefined) row.counter_seen = patch.counterSeen;
  if (patch.slot !== undefined) row.slot = patch.slot;
  if (patch.rating !== undefined) row.rating = patch.rating;
  return row;
}

/**
 * The listings columns for the Manage screen's state of one of your listings.
 * @param m Price, made-to-order, paused and sold, as the Manage screen keeps them.
 * @returns price, mto and status, the only listing columns the browser may update. Sold wins over paused.
 */
export function mgToListingRow(m: Mg): { price: number; mto: boolean; status: 'live' | 'paused' | 'sold' } {
  return { price: m.price, mto: m.mto, status: m.sold ? 'sold' : m.paused ? 'paused' : 'live' };
}
