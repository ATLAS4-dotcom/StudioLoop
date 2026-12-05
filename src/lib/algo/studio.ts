// Your Studio from real data: maps your own listing rows to Studio works and computes the stats strip
// (listed, sold, rating, earned) and the specialty line. Pure, so view.ts and api.ts share it and the
// tests need no database. The prototype's sample works (the crochet hat and tote) are not used here.

import type { IconKey, Kind } from '../mock';
import type { Mg } from '../state';

/** The columns api.ts reads from your own listings (RLS lets you read all of yours, held ones too). */
export type StudioRow = {
  id: string; kind: Kind; title: string; price: number; tile: string; ic: IconKey;
  status: 'live' | 'paused' | 'sold'; mto: boolean; in_review: boolean;
};

/** One of your listings as Studio shows it: the card fields plus the Manage screen's controls. held: Safety holds it for review. */
export type StudioWork = {
  id: string; t: string; ic: IconKey; tile: string; k: Kind; views: number; saves: number; deals: number; held: boolean; mg: Mg;
};

/**
 * Maps one of your listing rows to a Studio work.
 * @param row The listing row.
 * @param deals How many deals buyers have opened on it.
 * @returns The work. Views and saves are 0 because nothing records them yet (shown honestly, not invented).
 */
export function rowToStudioWork(row: StudioRow, deals: number): StudioWork {
  return {
    id: row.id, t: row.title, ic: row.ic, tile: row.tile, k: row.kind, views: 0, saves: 0, deals, held: row.in_review,
    mg: { price: row.price, mto: row.mto, paused: row.status === 'paused', sold: row.status === 'sold' },
  };
}

/**
 * Counts deals per listing.
 * @param rows Deal rows where you are the seller (only listing_id is needed).
 * @returns Deal count by listing id.
 */
export function dealCounts(rows: { listing_id: string }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of rows) counts[row.listing_id] = (counts[row.listing_id] || 0) + 1;
  return counts;
}

/**
 * The average of the stars other people gave you.
 * @param stars Each rating's stars (1–5).
 * @returns One decimal, like the prototype's "4.8", or null when nobody has rated you yet.
 *   Why not profiles.rating: that column defaults to 5.0 for every new profile, which would
 *   show a rating nobody gave.
 */
export function averageRating(stars: number[]): string | null {
  if (stars.length === 0) return null;
  const total = stars.reduce((sum, s) => sum + s, 0);
  return (total / stars.length).toFixed(1);
}

/**
 * The Studio stats strip, from the Manage controls of every work.
 * @param mgs Each work's current price and flags (after any edits this session).
 * @returns Listed (not sold), sold, and earned (the sum of sold prices) as display strings.
 */
export function studioStats(mgs: Mg[]): { listed: string; sold: string; earned: string } {
  const sold = mgs.filter((m) => m.sold);
  const earned = sold.reduce((sum, m) => sum + m.price, 0);
  return { listed: String(mgs.length - sold.length), sold: String(sold.length), earned: '$' + earned };
}

/**
 * The specialty part of Studio's meta line, from the interests chosen in onboarding.
 * @param interests The chosen interests, in the order picked.
 * @returns " · Crochet & Jewelry" (at most two, so the line fits at 390 px), or "" when none were chosen.
 */
export function specialtyText(interests: string[]): string {
  const picked = interests.slice(0, 2);
  return picked.length ? ' · ' + picked.join(' & ') : '';
}
