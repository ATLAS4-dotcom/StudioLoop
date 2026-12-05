// The cheapest way to get a course's book: library reserve → a classmate's used copy → the bookstore.
// Same three rungs as the course ladder on Discover. Used by Loopy's cheapest_path tool.
// Unlike the ladder (which shows the first matching copy), this picks the lowest-priced copy.

export type BookInfo = { lib: boolean; store: number };
export type PathListing = { id: string; k: string; course?: string | null; price: number; seller: string; fair: string; mine?: boolean };

export type CheapestPath = {
  course: string;
  library: { onReserve: boolean; price: 0 };
  classmate: { id: string; seller: string; price: number; fair: string } | null;
  store: { price: number };
  best: 'library' | 'classmate' | 'store';
  savingsVsStore: number;
};

/**
 * Normalises a course code the way listings and the books table store it.
 * @param q e.g. "bio 210", "BIO210" or " Bio 210 ".
 * @returns "BIO 210", or "" when the text is not a course code.
 */
export function normCourse(q: string): string {
  const m = (q || '').toUpperCase().replace(/[^A-Z0-9]/g, '').match(/^([A-Z]{2,4})(\d{3})$/);
  return m ? m[1] + ' ' + m[2] : '';
}

/**
 * The cheapest way to get a course's book: free library reserve, else the cheapest classmate copy if it
 * beats the bookstore, else the bookstore.
 * @param courseQuery The course, in any common spelling.
 * @param listings Listings to search; the buyer's own (mine: true) never count.
 * @param books Library and bookstore data by course.
 * @returns All three rungs, the best one and the savings against the bookstore, or null for an unknown course.
 */
export function cheapestPath(courseQuery: string, listings: PathListing[], books: Record<string, BookInfo>): CheapestPath | null {
  const course = normCourse(courseQuery), book = course ? books[course] : undefined;
  if (!book) return null;
  const copies = listings.filter((x) => x.k === 'book' && x.course === course && !x.mine).sort((a, b) => a.price - b.price || a.id.localeCompare(b.id));
  const c = copies[0];
  const classmate = c ? { id: c.id, seller: c.seller, price: c.price, fair: c.fair } : null;
  const best = book.lib ? 'library' : classmate && classmate.price < book.store ? 'classmate' : 'store';
  const paid = best === 'library' ? 0 : best === 'classmate' && classmate ? classmate.price : book.store;
  return { course, library: { onReserve: book.lib, price: 0 }, classmate, store: { price: book.store }, best, savingsVsStore: book.store - paid };
}
