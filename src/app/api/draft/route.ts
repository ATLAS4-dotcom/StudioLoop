// POST /api/draft {kind, paths} → {source, kind, draft, tags, basis, n, photo_concerns}
// Session, then rate limit, then Opus 5.5 reads the seller's photos from Storage.

import { DraftRequest } from '@/lib/ai/schemas';
import { guard, json } from '@/server/ai/guard';
import { draftListing } from '@/server/ai/draft';

export const maxDuration = 30;

/**
 * Handles POST /api/draft.
 * @param request JSON body {kind, paths}, see DraftRequest.
 * @returns 401 without a session, 429 over the rate limit, 400 for a bad body, else DraftResponse.
 */
export async function POST(request: Request): Promise<Response> {
  const g = await guard('draft');
  if (!g.ok) return g.response;
  const body = DraftRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return json({ error: 'bad_request' }, 400);
  return draftListing(g.session, body.data);
}
