// The public portfolio page (/m/<slug>, v0.5): how a slug is made and checked, and how the page's
// profile card and cards are worded. Pure, so the server (src/server/portfolio.ts) and the tests share
// it with no database. The page reuses the prototype's maker Studio markup (17-maker-studio.png).

/** A portfolio slug: the first name in lowercase letters, a dash and 4 random letters or digits. */
export const SLUG_PATTERN = /^[a-z]{1,20}-[a-z0-9]{4}$/;

const SLUG_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';

/**
 * Whether a string is a well-formed portfolio slug (the database CHECK has the same pattern).
 * The page checks it before any query, so a made-up URL costs no database read.
 * @param slug The path segment from /m/<slug>.
 */
export function isPortfolioSlug(slug: string): boolean {
  return SLUG_PATTERN.test(slug);
}

/**
 * A new slug for a student, like "amara-7k2f".
 * @param first The student's first name (any letters; accents and other scripts are dropped).
 * @param randomIndex Returns a random integer from 0 to n - 1; the server passes crypto.randomInt,
 *   so the 4 characters can't be guessed from the name.
 * @returns The slug. "maker" stands in for a name with no a–z letters.
 */
export function makeSlug(first: string, randomIndex: (n: number) => number): string {
  const letters = first.normalize('NFD').toLowerCase().replace(/[^a-z]/g, '').slice(0, 20) || 'maker';
  let tail = '';
  for (let i = 0; i < 4; i++) tail += SLUG_CHARS[randomIndex(SLUG_CHARS.length)];
  return letters + '-' + tail;
}

/**
 * The profile card's meta line, like Maya's "BMCC · Jewelry · Fine Arts major".
 * @param college The college's short name ("BMCC").
 * @param interests The interests chosen in onboarding; the first two make the specialty, as on Studio.
 * @param major The major as stored ("Fine Arts (ART)"), or null.
 * @returns "BMCC · Crochet & Jewelry · Fine Arts major" (the major joined by no-break spaces), leaving
 *   out the parts that are empty.
 */
export function portfolioMeta(college: string, interests: string[], major: string | null): string {
  const specialty = interests.slice(0, 2).join(' & ');
  // No-break spaces keep "Fine Arts major" whole when the line wraps at 390 px (it is longer than Maya's).
  const majorText = major ? (major.split(' (')[0] + ' major').replace(/ /g, '\u00a0') : '';
  return [college, specialty, majorText].filter(Boolean).join(' · ');
}

/**
 * How many sales the page counts: each finished deal, plus each work marked sold by hand with no
 * finished deal. The same rule as Studio's sold count (a made-to-order piece sells many times and stays
 * live; a used item sold through a deal is both done and sold, and counts once).
 * @param works The student's listings (id and status).
 * @param doneDeals Their finished deals (listing id only).
 */
export function portfolioSold(works: { id: string; status: string }[], doneDeals: { listing_id: string }[]): number {
  const withDeal = new Set(doneDeals.map((d) => d.listing_id));
  const byHand = works.filter((w) => w.status === 'sold' && !withDeal.has(w.id)).length;
  return doneDeals.length + byHand;
}

/**
 * A card's meta line, in the words of Maya's cards.
 * @param status The listing's status ('live' or 'sold'; the page shows no paused listing).
 * @param mto Whether it is made to order.
 */
export function workMeta(status: string, mto: boolean): string {
  if (status === 'sold') return 'Sold out';
  return mto ? 'Made to order' : 'In stock';
}

/**
 * The link Share copies, as the toast shows it (without "https://").
 * @param host The site's host, like "studioloop-rouge.vercel.app".
 * @param slug The student's slug.
 */
export function portfolioLinkText(host: string, slug: string): string {
  return host + '/m/' + slug;
}
