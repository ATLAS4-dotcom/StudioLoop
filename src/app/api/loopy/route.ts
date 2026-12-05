// POST /api/loopy: Loopy drafts the buyer's first message when the buy sheet opens.
// Session, then rate limit, then the tool loop in src/server/ai/loopy.ts. Read-only: it never
// creates a deal or a message; /api/deals does that when the buyer taps "Approve & send".

import { LoopyRequest } from '@/lib/ai/schemas';
import { guard, json } from '@/server/ai/guard';
import { askLoopy } from '@/server/ai/loopy';

export const maxDuration = 30;

/**
 * Handles POST /api/loopy.
 * @param request JSON body {listing_id, offer}, see LoopyRequest.
 * @returns 401 without a session, 429 over the rate limit, 400 for a bad body, else LoopyResponse.
 */
export async function POST(request: Request): Promise<Response> {
  const g = await guard('loopy');
  if (!g.ok) return g.response;
  const body = LoopyRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return json({ error: 'bad_request' }, 400);
  return askLoopy(g.session, body.data);
}
