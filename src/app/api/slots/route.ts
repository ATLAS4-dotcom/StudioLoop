// GET /api/slots?listing_id=… → {slots}: the meetup slots you share with the seller, with real dates.
// Session only: no Claude call and nothing is saved, so there is no AI rate limit (the buy sheet asks
// once per item page). Free times are private, so only the server can compute the overlap.

import { adminSupabase, currentUserId, serverSupabase } from '@/server/supabase';
import { listingSlots } from '@/server/meetup';

/**
 * Handles GET /api/slots.
 * @param request ?listing_id=… (the listing the buy sheet is for).
 * @returns 401 without a session, 400 without a listing id, else see listingSlots().
 */
export async function GET(request: Request): Promise<Response> {
  const listingId = new URL(request.url).searchParams.get('listing_id') ?? '';
  const sb = await serverSupabase();
  const uid = await currentUserId(sb);
  if (!uid) return Response.json({ error: 'sign_in_required' }, { status: 401, headers: { 'cache-control': 'no-store' } });
  if (!listingId || listingId.length > 64) return Response.json({ error: 'bad_request' }, { status: 400, headers: { 'cache-control': 'no-store' } });
  return listingSlots(sb, adminSupabase(), uid, listingId);
}
