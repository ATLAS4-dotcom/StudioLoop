import 'server-only';

// The four tools Loopy (the buy-sheet agent) may call, as plain deterministic handlers over data the
// route loaded once from Supabase. Claude chooses which to call and writes the message; these
// functions decide every fact (prices, meetup times, places) and validate the final draft, so a wrong
// or injected model choice can only produce a rejected draft, never a wrong price or an off-campus spot.

import * as z from 'zod';
import { BANNED } from '@/lib/mock';
import { cheapestPath, type BookInfo, type CheapestPath, type PathListing } from '@/lib/algo/cheapestPath';
import { realCheapestPath, type NoCopies, type RealPath, type Sale } from '@/lib/algo/bookMatch';
import type { Slot } from '@/lib/state';

/** One Discover card as the tools see it (from the listing_cards view, read with the buyer's own RLS). */
export type CatalogRow = {
  id: string; kind: string; title: string; cat: string; course: string | null; price: number; lo: number; hi: number;
  seller_name: string; seller_id: string; descr?: string;
};

/** Everything the tools may use. Loaded by the route before the loop starts; the tools never query. */
export type LoopyContext = {
  listing: CatalogRow & { descr: string };
  offer: number;
  buyerId: string;
  slots: Slot[];
  catalog: CatalogRow[];
  books: Record<string, BookInfo>;
  /** Whether the demo sellers are on; off, the route leaves out books data and cheapest_path uses real data only. */
  demoOn: boolean;
  /** Past sales of real students' textbooks (real-only mode; empty while the demo sellers are on). */
  sales: Sale[];
  /** The demo sellers' profile ids: their listings never count as a real copy. */
  demoSellers: string[];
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
// The prompt asks for under 150 characters (about 3 lines in the buy sheet's frozen message box at
// 390 px); the check allows a little slack so a near miss is not sent back for another round.
const MAX_MESSAGE = 160;
const DOLLARS = /\$(\d+)/g;
const LINK_OR_PHONE = /https?:\/\/|www\.|\b\d{3}[-. ]?\d{3}[-. ]?\d{4}\b/i;

/** One search_listings row: compact, with no description and no seller id. */
export type SearchResult = { id: string; title: string; kind: string; course: string | null; price: number; fair: string; seller: string };

/**
 * search_listings: Discover listings matching some words, cheapest first.
 * @returns At most 8 compact rows (no descriptions, no seller ids), so results stay small in the context.
 */
export function searchListings(ctx: LoopyContext, input: z.infer<typeof SearchInput>): { results: SearchResult[] } {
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
 * cheapest_path in real-only mode: other students' live copies of the book, cheapest first, and a
 * fair range from past StudioLoop sales. No bookstore or library numbers (unverified prototype data).
 * The buyer's own listings and the demo sellers' never count as a copy.
 */
export function realCheapestPathTool(ctx: LoopyContext, input: z.infer<typeof CheapestInput>): RealPath | NoCopies | { error: string } {
  const demo = new Set(ctx.demoSellers);
  const copies = ctx.catalog.map((r) => ({
    id: r.id, kind: r.kind, course: r.course, title: r.title, descr: r.descr ?? '', price: r.price, lo: r.lo, hi: r.hi,
    seller: r.seller_name, mine: r.seller_id === ctx.buyerId, demo: demo.has(r.seller_id),
  }));
  return realCheapestPath(input.course, ctx.listing, copies, ctx.sales) ?? { error: 'Not a course code.' };
}

/**
 * How many real ways to get the book a cheapest_path result found. With the demo on: the library
 * reserve (when the book is on reserve), a classmate's copy (when there is one) and the bookstore
 * (always). In real-only mode: the students' copies it found.
 * @param result What cheapestPathTool or realCheapestPathTool returned.
 * @returns The count, or null when the course was unknown or nobody sells the book.
 */
export function pathOptions(result: object): number | null {
  if ('error' in result) return null;
  if ('copies' in result) return (result as RealPath | NoCopies).copies.length || null;
  const path = result as CheapestPath;
  return (path.library.onReserve ? 1 : 0) + (path.classmate ? 1 : 0) + 1;
}

/**
 * The saving a textbook offer makes against the bookstore's new price: the one concrete fact Loopy's
 * message must carry for a textbook, so the buyer sees what the agent found.
 * @returns store price minus the offer, or null when the listing is not a textbook, the course has no
 *   bookstore price, or the offer does not save anything.
 */
export function bookSaving(ctx: LoopyContext): number | null {
  const l = ctx.listing;
  const book = l.kind === 'book' && l.course ? ctx.books[l.course] : undefined;
  if (!book || book.store <= ctx.offer) return null;
  return book.store - ctx.offer;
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
 * slot must be one find_meetup_slots returned, every dollar amount must come from the listing or the
 * tools, and the text may not carry BANNED words, links or phone numbers (common scam vectors). For a
 * textbook it must state the saving against the bookstore, so the buyer sees what Loopy found (demo
 * on); in real-only mode a "cheapest copy" claim must match what cheapest_path found.
 * /api/deals still runs the full Safety check when the message is sent.
 */
export function checkDraft(ctx: LoopyContext, input: z.infer<typeof DraftInput>): { ok: true; draft: LoopyDraft } | { ok: false; problems: string[] } {
  const problems: string[] = [];
  const text = input.text.trim();
  const low = Math.max(1, ctx.listing.lo - 2);
  if (input.offer !== ctx.offer) problems.push('Use the buyer’s offer, $' + ctx.offer + '.');
  if (input.offer < low || input.offer > ctx.listing.price) problems.push('The offer must be between $' + low + ' and $' + ctx.listing.price + '.');
  if (!text.includes('$' + input.offer)) problems.push('Say the offer in the text as $' + input.offer + '.');
  if (text.length < 20 || text.length > MAX_MESSAGE) problems.push('Keep the message between 20 and 150 characters (it has ' + text.length + ').');
  const saving = bookSaving(ctx);
  if (saving !== null && !text.includes('$' + saving)) problems.push('Mention the saving: $' + saving + ' less than the bookstore’s new price.');
  // Every dollar amount must come from the listing or the tools, so the message never states a price
  // Claude made up (or one a seller's description tried to plant).
  const allowed = groundedDollars(ctx, saving);
  const real = listingPath(ctx);
  // Real-only mode: "cheapest copy" is a claim the tools must back (the demo prompt never makes it).
  if (!ctx.demoOn && /cheapest/i.test(text) && (!real || real.cheapest.id !== ctx.listing.id)) problems.push('This listing is not the cheapest copy on StudioLoop: leave that out.');
  for (const m of text.matchAll(DOLLARS)) {
    if (!allowed.has(Number(m[1]))) problems.push('$' + m[1] + ' is not a price from the listing or the tools: leave it out.');
  }
  if (BANNED.test(text)) problems.push('Remove words that break the Safety rules.');
  if (LINK_OR_PHONE.test(text)) problems.push('No links or phone numbers: deals stay in StudioLoop.');
  const keys = ctx.slots.map((s) => s.key);
  if (input.slot_key === null ? keys.length > 0 : !keys.includes(input.slot_key)) problems.push('Pick a slot key from find_meetup_slots.');
  if (problems.length) return { ok: false, problems };
  return { ok: true, draft: { text, offer: input.offer, slot_key: input.slot_key } };
}

// The dollar amounts a draft may state: the offer, the listing's price and fair range, for a textbook
// the bookstore price and the saving against it (demo on), or the copies and fair range cheapest_path
// finds for the listing's own book (real-only mode).
function groundedDollars(ctx: LoopyContext, saving: number | null): Set<number> {
  const l = ctx.listing;
  const allowed = new Set([ctx.offer, l.price, l.lo, l.hi]);
  const book = l.course ? ctx.books[l.course] : undefined;
  if (book) allowed.add(book.store);
  if (saving !== null) allowed.add(saving);
  const real = listingPath(ctx);
  if (real) {
    for (const c of real.copies) allowed.add(c.price);
    for (const n of (real.fair + ' ' + real.copies.map((c) => c.fair).join(' ')).match(/\d+/g) ?? []) allowed.add(Number(n));
  }
  return allowed;
}

// What real-only cheapest_path says about the opened textbook's own course; null with the demo on, for
// anything that is not a textbook with a course, or when nobody else sells it.
function listingPath(ctx: LoopyContext): RealPath | null {
  const l = ctx.listing;
  if (ctx.demoOn || l.kind !== 'book' || !l.course) return null;
  const result = realCheapestPathTool(ctx, { course: l.course });
  return 'cheapest' in result ? result : null;
}

/** What the tools found during one Loopy run; null for a tool Loopy did not call. */
export type ToolFindings = { options: number | null; listings: number | null; slots: number | null };

/**
 * The one-line summary under "Loopy drafted this" in the buy sheet, e.g. "Checked 3 options · found
 * 2 shared times". Built from the tools' results, not from Claude's text, so it can't overstate.
 * @param found What the tools returned during the run.
 * @returns The line, or null when no tool reported anything.
 */
export function toolNote(found: ToolFindings): string | null {
  const parts: string[] = [];
  if (found.options !== null) parts.push('checked ' + countOf(found.options, 'option'));
  if (found.listings !== null) parts.push('compared ' + countOf(found.listings, 'listing'));
  if (found.slots !== null) parts.push(found.slots > 0 ? 'found ' + countOf(found.slots, 'shared time') : 'no shared free time yet');
  if (parts.length === 0) return null;
  const line = parts.join(' · ');
  return line.charAt(0).toUpperCase() + line.slice(1);
}

function countOf(n: number, noun: string): string {
  return n + ' ' + noun + (n === 1 ? '' : 's');
}
