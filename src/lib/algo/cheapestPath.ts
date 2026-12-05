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

// "bio 210", "BIO210", " Bio 210 " → "BIO 210". Anything else → "".
export function normCourse(q: string): string {
  const m = (q || '').toUpperCase().replace(/[^A-Z0-9]/g, '').match(/^([A-Z]{2,4})(\d{3})$/);
  return m ? m[1] + ' ' + m[2] : '';
}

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
