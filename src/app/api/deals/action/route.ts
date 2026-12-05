// POST /api/deals/action {deal_id, action, price?, message?, stars?, tags?} → {deal, held, category}
// Session and a verified CUNY email, then rate limit (the deals budget), then Safety on any message,
// then the step through public.deal_step(), which the database guard judges (B2).

import { DealActionRequest } from '@/lib/ai/schemas';
import { guard, json } from '@/server/ai/guard';
import { dealAction } from '@/server/dealActions';

export const maxDuration = 30;

/**
 * Handles POST /api/deals/action.
 * @param request JSON body, see DealActionRequest.
 * @returns 401 without a session or a verified CUNY email, 429 over the rate limit, 400 for a bad body,
 *   else see dealAction().
 */
export async function POST(request: Request): Promise<Response> {
  const g = await guard('deals', { savesData: true });
  if (!g.ok) return g.response;
  const body = DealActionRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return json({ error: 'bad_request' }, 400);
  return dealAction(g.session, body.data);
}
