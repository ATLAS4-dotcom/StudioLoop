// Turns Claude's listing draft into the prototype's Draft shape (title, description, range, category,
// "why" line, icon, tile) that the review screen shows. Pure and deterministic, so it is unit-tested.
// Claude writes words and a rough estimate; the price range comes from priceRange() and the "why"
// line from fixed templates, so the model never decides a price or explains it in its own words.

import { DRAFTS, type Draft, type IconKey, type Kind } from '../mock';
import { priceRange, type PriceRange } from './priceRange';

/** What /api/draft takes from Claude's validated output (see DraftOutput in src/lib/ai/schemas.ts). */
export type DraftIn = {
  kind: Kind; title: string; description: string; tags: string[]; category: string; estimate: { low: number; high: number };
};

/** The review screen's draft plus how its price was found ('comps' or 'estimate') and from how many listings. */
export type DraftOut = { kind: Kind; draft: Draft; basis: PriceRange['basis']; n: number };

// Tile colour and icon by the first tag, using the prototype's own pairs; otherwise the kind's sample draft.
const LOOK: Record<string, { ic: IconKey; tile: string }> = {
  Crochet: { ic: 'hat', tile: '#DCEBD8' },
  Jewelry: { ic: 'gem', tile: '#EADCF2' },
  Textbooks: { ic: 'book', tile: '#D9E4F5' },
  Tech: { ic: 'calc', tile: '#E2E6EE' },
  'Dorm stuff': { ic: 'lamp', tile: '#ECE6DA' },
  Clothing: { ic: 'bag', tile: '#F3E2D2' },
};

// The tile colour and icon: by the first tag when we have a pair for it, then by kind.
function lookFor(d: DraftIn): { ic: IconKey; tile: string } {
  const byTag = d.tags.length > 0 ? LOOK[d.tags[0]] : undefined;
  if (byTag) return byTag;
  if (d.kind === 'book') return LOOK.Textbooks;
  return { ic: DRAFTS[d.kind].ic, tile: DRAFTS[d.kind].tile };
}

const COURSE = /\b([A-Z]{2,4}) ?-?(\d{3})\b/;

/**
 * Finds a CUNY course code in free text and writes it the way listings and the books table store it.
 * @param s Text such as "bio-212 lab manual".
 * @returns "BIO 212", or null when there is no code. Normalising matters: comparable listings and the
 *   bookstore price are looked up by exact course code.
 */
export function courseCode(s: string): string | null {
  const m = COURSE.exec(s.toUpperCase());
  return m ? m[1] + ' ' + m[2] : null;
}

/**
 * The category chip on the review screen.
 * @param kind The listing kind.
 * @param category Claude's category text.
 * @returns For a textbook, its course code when one is found; otherwise the trimmed category (at most
 *   40 characters, the database limit), or the prototype's sample category when it is empty.
 */
export function draftCategory(kind: Kind, category: string): string {
  const c = category.trim().slice(0, 40);
  if (kind === 'book') return courseCode(c) || c || DRAFTS.book.cat;
  return c || DRAFTS[kind].cat;
}

/**
 * The sentence under the price that explains where the range came from.
 * Fixed templates, never model text, so it can only state what the numbers show
 * (e.g. it says "Loopy's estimate" when there were too few comparable listings).
 * @param r The computed range.
 * @param kind The listing kind (textbooks mention the bookstore price).
 * @param storePrice The bookstore's new price, for textbooks.
 * @returns One sentence, in the prototype's style.
 */
export function whyLine(r: PriceRange, kind: Kind, storePrice?: number): string {
  if (kind === 'book' && storePrice) {
    return r.basis === 'comps'
      ? 'Bookstore sells it new for $' + storePrice + '. Used copies at CUNY go for $' + r.lo + '–$' + r.hi + '.'
      : 'Bookstore sells it new for $' + storePrice + '. Loopy’s estimate keeps it under that.';
  }
  return r.basis === 'comps'
    ? 'From ' + r.n + ' similar ' + (kind === 'book' ? 'copies' : 'listings') + ' at CUNY.'
    : 'No similar CUNY sales yet, so this is Loopy’s estimate from your photos.';
}

/**
 * Builds the review screen's draft from Claude's output and the marketplace data.
 * @param d Claude's validated draft.
 * @param comps Prices of comparable CUNY listings (same kind and category or course).
 * @param storePrice The bookstore's new price, for textbooks; the range stays under it.
 * @returns The draft, plus the pricing basis and the number of comparable listings used.
 */
export function toDraft(d: DraftIn, comps: number[], storePrice?: number): DraftOut {
  const r = priceRange(comps, d.estimate, storePrice);
  const look = lookFor(d);
  return {
    kind: d.kind,
    basis: r.basis,
    n: r.n,
    draft: {
      t: d.title.trim().slice(0, 80), d: d.description.trim().slice(0, 400), lo: r.lo, hi: r.hi, p: r.p,
      cat: draftCategory(d.kind, d.category), why: whyLine(r, d.kind, storePrice), ic: look.ic, tile: look.tile,
    },
  };
}
