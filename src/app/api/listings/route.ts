// POST /api/listings {kind, title, descr, price, lo, hi, cat, tile, ic, mto, paths} → {id, in_review, verdict, category, source}
// Session and a verified CUNY email, then rate limit (its own 'listings' budget), then Safety on the text, then the listing row (server only).

import { ListingRequest } from '@/lib/ai/schemas';
import { PRICE_RULE } from '@/lib/algo/price';
import { guard, json } from '@/server/ai/guard';
import { publishListingFor } from '@/server/listings';

export const maxDuration = 30;

/**
 * Handles POST /api/listings.
 * @param request JSON body, see ListingRequest.
 * @returns 401 without a session (sign_in_required) or without a verified CUNY email (email_required),
 *   429 over the rate limit, 400 bad_price (with PRICE_RULE as the message) for a price that isn't
 *   whole dollars from $1 to $500, 400 bad_request for any other bad body, else see publishListingFor().
 */
export async function POST(request: Request): Promise<Response> {
  const g = await guard('listings', { savesData: true });
  if (!g.ok) return g.response;
  const body = ListingRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    // The seller sets the price (T3), so a wrong one gets a message they can act on.
    const badPrice = body.error.issues.some((issue) => issue.path[0] === 'price');
    return json(badPrice ? { error: 'bad_price', message: PRICE_RULE } : { error: 'bad_request' }, 400);
  }
  return publishListingFor(g.session, body.data);
}
