// Loopy's cheapest_path in real-only mode (the demo sellers off): other students' live copies of the
// same textbook and a fair range from past StudioLoop sales, with no bookstore or library numbers
// (those are the prototype's unverified data). Pure: loopy.ts loads the rows, this decides the facts.

import { isbnIn } from './isbn';
import { normCourse } from './cheapestPath';

/** The text of a listing that tells which book it is. */
export type BookText = { id: string; kind: string; course: string | null; title: string; descr?: string };

/** A live listing the tool may offer as a copy. mine and demo copies never count. */
export type RealCopy = BookText & { price: number; lo: number; hi: number; seller: string; mine?: boolean; demo?: boolean };

/** A past sale: the listing that sold and the price its deal closed at. */
export type Sale = BookText & { price: number };

/** What the real-only cheapest_path returns when at least one student sells the book. */
export type RealPath = {
  course: string;
  copies: { id: string; seller: string; price: number; fair: string; thisListing?: true }[];
  cheapest: { id: string; price: number };
  fair: string;
  fairFrom: string;
};

/** What it returns when nobody does: no prices at all, and the existing watch button as the next step. */
export type NoCopies = { course: string; copies: []; note: string };

export const NO_COPIES_NOTE = 'No CUNY student is selling this yet. The buyer can search the course in Discover and tap “Ask Loopy to watch for it”.';

const MAX_COPIES = 3;
// Share of the shorter title's words the other title must contain for two titles to name one book.
const TITLE_OVERLAP = 0.8;
const MIN_SALES = 2;
// Words that say nothing about which book it is.
const FILLER = new Set(['the', 'a', 'an', 'of', 'and', 'for', 'to', 'in', 'on', 'with', 'textbook', 'text', 'book', 'books', 'used', 'copy',
  'new', 'like', 'good', 'great', 'condition', 'isbn', 'hardcover', 'paperback', 'loose', 'leaf', 'ed', 'edition']);
const EDITION = /\b(\d{1,2})(?:st|nd|rd|th)?\s*(?:edition\b|ed\b\.?|e\b)|\bedition\s*(\d{1,2})\b/i;

/**
 * The edition a title states ("12th ed", "12th Edition", "3e", "edition 3").
 * @param text A listing's title (or title and description).
 * @returns The edition number, or null when none is stated.
 */
export function editionOf(text: string): number | null {
  const m = (text || '').match(EDITION);
  return m ? Number(m[1] ?? m[2]) : null;
}

// The words of a title that name the book: lower case, without the edition, numbers or filler words.
function titleWords(title: string): Set<string> {
  const words = title.toLowerCase().replace(EDITION, ' ').split(/[^a-z0-9]+/);
  return new Set(words.filter((w) => w.length > 1 && !/^\d+$/.test(w) && !FILLER.has(w)));
}

function similarTitles(a: string, b: string): boolean {
  const wa = titleWords(a), wb = titleWords(b);
  const shorter = Math.min(wa.size, wb.size);
  if (shorter === 0) return false;
  let shared = 0;
  for (const w of wa) if (wb.has(w)) shared++;
  // Two shared words at least (one when both titles have only one), so a vague "Biology textbook"
  // does not match every biology book of the course.
  const enough = Math.min(2, Math.max(wa.size, wb.size));
  return shared >= enough && shared / shorter >= TITLE_OVERLAP;
}

/**
 * Whether two listings are the same book. An ISBN in both decides (it may match across courses);
 * otherwise both need the same course, similar titles and the same edition whenever either states one.
 * Strict on purpose: a wrong match would show the buyer a price for a different book.
 * @param a One listing.
 * @param b The other.
 */
export function sameBook(a: BookText, b: BookText): boolean {
  const ia = isbnIn(a.title + ' ' + (a.descr ?? '')), ib = isbnIn(b.title + ' ' + (b.descr ?? ''));
  if (ia && ib) return ia === ib;
  if (!a.course || a.course !== b.course) return false;
  const ea = editionOf(a.title), eb = editionOf(b.title);
  if ((ea !== null || eb !== null) && ea !== eb) return false;
  return similarTitles(a.title, b.title);
}

/**
 * The fair range from past StudioLoop sales of a book.
 * @param prices The prices the deals closed at.
 * @returns The lowest and highest price and how many sales, or null with fewer than two (one sale is
 *   an anecdote, not a range).
 */
export function fairFromSales(prices: number[]): { lo: number; hi: number; sales: number } | null {
  if (prices.length < MIN_SALES) return null;
  return { lo: Math.min(...prices), hi: Math.max(...prices), sales: prices.length };
}

/**
 * cheapest_path on real StudioLoop data: live copies of the book, cheapest first, and its fair range.
 * @param courseQuery The course Claude asked about, in any common spelling.
 * @param listing The listing the buyer opened. For its own course the tool matches its book exactly
 *   (sameBook); for another course, any textbook listed for that course.
 * @param copies Live listings (read with the buyer's RLS); the buyer's own and demo sellers' never count.
 * @param sales Past sales of real students' textbooks.
 * @returns The copies (at most 3) and the fair range, NoCopies when nobody sells it, or null when the
 *   text is not a course code.
 */
export function realCheapestPath(courseQuery: string, listing: BookText & { lo: number; hi: number }, copies: RealCopy[], sales: Sale[]): RealPath | NoCopies | null {
  const course = normCourse(courseQuery);
  if (!course) return null;
  const exact = listing.kind === 'book' && listing.course === course;
  const isTheBook = (x: BookText) => x.kind === 'book' && (exact ? x.id === listing.id || sameBook(listing, x) : x.course === course);

  const found = copies.filter((x) => !x.mine && !x.demo && isTheBook(x)).sort((a, b) => a.price - b.price || a.id.localeCompare(b.id)).slice(0, MAX_COPIES);
  if (found.length === 0) return { course, copies: [], note: NO_COPIES_NOTE };

  const past = fairFromSales(sales.filter(isTheBook).map((s) => s.price));
  const own = exact ? listing : found[0];
  return {
    course,
    copies: found.map((x) => ({ id: x.id, seller: x.seller, price: x.price, fair: '$' + x.lo + '–$' + x.hi, ...(x.id === listing.id ? { thisListing: true as const } : {}) })),
    cheapest: { id: found[0].id, price: found[0].price },
    fair: past ? '$' + past.lo + '–$' + past.hi : '$' + own.lo + '–$' + own.hi,
    fairFrom: past ? past.sales + ' past StudioLoop sales' : exact ? 'this listing’s fair range' : 'the cheapest copy’s fair range',
  };
}
