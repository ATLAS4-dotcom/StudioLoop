import 'server-only';

// Price data for a listing's fair range, shared by /api/draft (the range the review screen shows) and
// /api/listings (the range that is stored). Both compute it on the server from the same comparable
// listings, so the "fair" range on Discover never comes from what the browser sent.

import type { Kind } from '@/lib/mock';
import { draftCategory } from '@/lib/algo/draft';
import { demoSellerIds, demoSellersShown } from './demo';
import { adminSupabase } from './supabase';

/**
 * Comparable listings and, for textbooks, the bookstore's new price.
 * Comparable means the same kind and category (or course, for a book), in any status: sold listings
 * are real sales. Read with the admin client because paused and sold listings are hidden by RLS but
 * still count as price data; only prices leave this function. When the demo sellers are switched off
 * (app_settings), their seeded prices no longer count: the market is real students only. Nor does the
 * bookstore price: public.books holds the prototype's unverified numbers, which are demo data too.
 * @param kind The listing kind.
 * @param category The category, or for a textbook the course code (normalised by draftCategory()).
 * @returns The comparable prices (empty when the read fails, so the estimate is used) and the
 *   bookstore price when there is one and the demo sellers are on.
 */
export async function pricingData(kind: Kind, category: string): Promise<{ comps: number[]; storePrice?: number }> {
  const admin = adminSupabase();
  const cat = draftCategory(kind, category);
  const q = admin.from('listings').select('price, seller_id').eq('kind', kind);
  const [l, b, shown] = await Promise.all([
    (kind === 'book' ? q.eq('course', cat) : q.eq('cat', cat)).limit(50),
    kind === 'book' ? admin.from('books').select('store_price').eq('course', cat).maybeSingle() : Promise.resolve({ data: null, error: null }),
    demoSellersShown(admin),
  ]);
  const demo = shown ? new Set<string>() : await demoSellerIds(admin);
  const rows = l.error ? [] : ((l.data ?? []) as { price: number; seller_id: string }[]);
  return {
    comps: rows.filter((x) => !demo.has(x.seller_id)).map((x) => Number(x.price)),
    storePrice: shown && b.data?.store_price ? Number(b.data.store_price) : undefined,
  };
}
