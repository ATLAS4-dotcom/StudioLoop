import 'server-only';

// Meetup slots two people share, computed on the server: free times are private (RLS), so the
// browser never sees the other person's calendar, only the overlap. Places come from campus_spots only.
// Dates are real: each slot falls on the next date of its weekday from tomorrow on (weekDates).

import type { SupabaseClient } from '@supabase/supabase-js';
import { byDate, overlapSlots, weekDates, type FreeMap, type Week } from '@/lib/algo/slots';
import type { Slot } from '@/lib/state';

/**
 * The meetup slots a buyer and a seller share (at most two), at campus spots only.
 * @param admin The admin client: free times are private (RLS), so only the server can read both.
 * @param buyerId The buyer's profile id.
 * @param sellerId The seller's profile id.
 * @param week The real week (weekDates(now)); the caller passes it to store the slot's date too.
 * @returns Slots in the same format as the prototype's buy sheet, soonest first, each with its key;
 *   only the overlap leaves the server.
 * @throws When the free times or spots cannot be read.
 */
export async function meetupSlots(admin: SupabaseClient, buyerId: string, sellerId: string, week: Week = weekDates(new Date())): Promise<Slot[]> {
  const [b, s, spots] = await Promise.all([
    admin.from('free_times').select('day, hour').eq('profile_id', buyerId),
    admin.from('free_times').select('day, hour').eq('profile_id', sellerId).order('day').order('hour'),
    admin.from('campus_spots').select('name').order('sort'),
  ]);
  if (b.error || s.error || spots.error) throw new Error('meetup data unavailable');
  const key = (r: { day: number; hour: number }) => r.day + '-' + r.hour;
  const buyerFree: FreeMap = Object.fromEntries((b.data ?? []).map((r) => [key(r), 1]));
  return overlapSlots(buyerFree, byDate((s.data ?? []).map(key), week), (spots.data ?? []).map((x) => x.name as string), 2, week.labels);
}

/**
 * The meetup slots you share with a listing's seller, for the buy sheet (GET /api/slots).
 * @param sb The signed-in user's own client: RLS decides whether they may see the listing at all.
 * @param admin The admin client, for both calendars (free times are private).
 * @param uid The verified user id.
 * @param listingId The listing the buy sheet is for.
 * @returns 200 {slots} (soonest first, real dates), 404 for a listing you can't see, 409 before
 *   onboarding or for your own listing, 503 when the data can't be read.
 * Security: only the overlap leaves the server, never the seller's free hours themselves.
 */
export async function listingSlots(sb: SupabaseClient, admin: SupabaseClient, uid: string, listingId: string): Promise<Response> {
  const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
  const [me, l] = await Promise.all([
    sb.from('profiles').select('id').eq('user_id', uid).maybeSingle(),
    sb.from('listings').select('id, seller_id').eq('id', listingId).maybeSingle(),
  ]);
  if (me.error || l.error) return json({ error: 'unavailable' }, 503);
  if (!me.data) return json({ error: 'no_profile' }, 409);
  if (!l.data) return json({ error: 'not_found' }, 404);
  if (l.data.seller_id === me.data.id) return json({ error: 'own_listing' }, 409);
  try {
    return json({ slots: await meetupSlots(admin, me.data.id as string, l.data.seller_id as string) });
  } catch {
    return json({ error: 'unavailable' }, 503);
  }
}
