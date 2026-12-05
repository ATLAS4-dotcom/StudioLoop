// POST /api/deals {listing_id, offer, message, slot} → {deal_id, held, verdict, category, source, slots}
// Session and a verified CUNY email, then rate limit, then Safety on the message, then the deal and message rows (server only).

import { DealRequest } from '@/lib/ai/schemas';
import { guard, json } from '@/server/ai/guard';
import { createDeal } from '@/server/deals';

export const maxDuration = 30;

/**
 * Handles POST /api/deals.
 * @param request JSON body {listing_id, offer, message, slot}, see DealRequest.
 * @returns 401 without a session (sign_in_required) or without a verified CUNY email (email_required),
 *   429 over the rate limit, 400 for a bad body, else see createDeal().
 */
export async function POST(request: Request): Promise<Response> {
  const g = await guard('deals', { savesData: true });
  if (!g.ok) return g.response;
  const body = DealRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return json({ error: 'bad_request' }, 400);
  return createDeal(g.session, body.data);
}
