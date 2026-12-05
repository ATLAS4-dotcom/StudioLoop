import 'server-only';

// The four tools Loopy (the buy-sheet agent) may call, as plain deterministic handlers over data the
// route loaded once from Supabase. Claude chooses which to call and writes the message; these
// functions decide every fact (prices, meetup times, places) and validate the final draft, so a wrong
// or injected model choice can only produce a rejected draft, never a wrong price or an off-campus spot.

import * as z from 'zod';
import { BANNED } from '@/lib/mock';
import { cheapestPath, type BookInfo, type PathListing } from '@/lib/algo/cheapestPath';
import type { Slot } from '@/lib/state';

/** One Discover card as the tools see it (from the listing_cards view, read with the buyer's own RLS). */
export type CatalogRow = {
  id: string; kind: string; title: string; cat: string; course: string | null; price: number; lo: number; hi: number;
  seller_name: string; seller_id: string;
};

/** Everything the tools may use. Loaded by the route before the loop starts; the tools never query. */
export type LoopyContext = {
  listing: CatalogRow & { descr: string };
  offer: number;
  buyerId: string;
  slots: Slot[];
  catalog: CatalogRow[];
  books: Record<string, BookInfo>;
};

/** The message draft Loopy hands back, after draft_message accepted it. */
export type LoopyDraft = { text: string; offer: number; slot_key: string | null };

export const SearchInput = z.object({
  query: z.string().max(60).describe('Words to match in titles, categories or course codes, e.g. "BIO 210" or "calculator".'),
  kind: z.enum(['diy', 'used', 'book']).optional().describe('Only this kind of listing.'),
});
export const CheapestInput = z.object({
  course: z.string().max(20).describe('A course code such as "BIO 210".'),
});
export const SlotsInput = z.object({});
export const DraftInput = z.object({
  text: z.string().describe('The whole message, written as the buyer.'),
  offer: z.number().int().describe('The offer in whole dollars; the text must say it as $N.'),
  slot_key: z.string().nullable().describe('The key of the meetup slot the text proposes, from find_meetup_slots; null if there are none.'),
});

const MAX_RESULTS = 8;
const LINK_OR_PHONE = /https?:\/\/|www\.|\b\d{3}[-. ]?\d{3}[-. ]?\d{4}\b/i;

/**
 * search_listings: Discover listings matching some words, cheapest first.
 * @returns At most 8 compact rows (no descriptions, no seller ids), so results stay small in the context.
 */
export function searchListings(ctx: LoopyContext, input: z.infer<typeof SearchInput>): object {
  const words = input.query.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = ctx.catalog
    .filter((r) => !input.kind || r.kind === input.kind)
    .filter((r) => words.every((w) => (r.title + ' ' + r.cat + ' ' + (r.course ?? '')).toLowerCase().includes(w)))
    .sort((a, b) => a.price - b.price)
    .slice(0, MAX_RESULTS);
  return { results: rows.map((r) => ({ id: r.id, title: r.title, kind: r.kind, course: r.course, price: r.price, fair: '$' + r.lo + '–$' + r.hi, seller: r.seller_name })) };
}

/**
 * cheapest_path: library reserve → cheapest classmate copy → bookstore, for one course.
 * The buyer's own listings never count as a classmate's copy.
 */
export function cheapestPathTool(ctx: LoopyContext, input: z.infer<typeof CheapestInput>): object {
  const copies: PathListing[] = ctx.catalog.map((r) => ({
    id: r.id, k: r.kind, course: r.course, price: r.price, seller: r.seller_name, fair: '$' + r.lo + '–$' + r.hi, mine: r.seller_id === ctx.buyerId,
  }));
  return cheapestPath(input.course, copies, ctx.books) ?? { error: 'No bookstore data for that course.' };
}

/**
 * find_meetup_slots: the times both people are free, at campus spots only.
 * Computed on the server from both private calendars; the model sees only the overlap.
 */
export function findMeetupSlots(ctx: LoopyContext): object {
  return { slots: ctx.slots.map((s) => ({ key: s.key, when: s.when, where: s.where })) };
}

/**
 * draft_message: checks a draft against the rules the buyer relies on.
 * @returns {ok: true, draft} or {ok: false, problems} so Claude can fix the draft on its next turn.
 * Safety: the offer must sit in the buy sheet's own range and match the buyer's chosen offer, the
 * slot must be one find_meetup_slots returned, and the text may not carry BANNED words, links or
 * phone numbers (common scam vectors). /api/deals still runs the full Safety check when it is sent.
 */
export function checkDraft(ctx: LoopyContext, input: z.infer<typeof DraftInput>): { ok: true; draft: LoopyDraft } | { ok: false; problems: string[] } {
  const problems: string[] = [];
  const text = input.text.trim();
  const low = Math.max(1, ctx.listing.lo - 2);
  if (input.offer !== ctx.offer) problems.push('Use the buyer’s offer, $' + ctx.offer + '.');
  if (input.offer < low || input.offer > ctx.listing.price) problems.push('The offer must be between $' + low + ' and $' + ctx.listing.price + '.');
  if (!text.includes('$' + input.offer)) problems.push('Say the offer in the text as $' + input.offer + '.');
  if (text.length < 20 || text.length > 500) problems.push('Keep the message between 20 and 500 characters.');
  if (BANNED.test(text)) problems.push('Remove words that break the Safety rules.');
  if (LINK_OR_PHONE.test(text)) problems.push('No links or phone numbers: deals stay in StudioLoop.');
  const keys = ctx.slots.map((s) => s.key);
  if (input.slot_key === null ? keys.length > 0 : !keys.includes(input.slot_key)) problems.push('Pick a slot key from find_meetup_slots.');
  if (problems.length) return { ok: false, problems };
  return { ok: true, draft: { text, offer: input.offer, slot_key: input.slot_key } };
}
