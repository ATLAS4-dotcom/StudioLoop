import 'server-only';

// Meetup slots two people share, computed on the server: free times are private (RLS), so the
// browser never sees the other person's calendar, only the overlap. Places come from campus_spots only.

import type { SupabaseClient } from '@supabase/supabase-js';
import { overlapSlots, type FreeMap } from '@/lib/algo/slots';
import type { Slot } from '@/lib/state';

/**
 * The meetup slots a buyer and a seller share (at most two), at campus spots only.
 * @param admin The admin client: free times are private (RLS), so only the server can read both.
 * @param buyerId The buyer's profile id.
 * @param sellerId The seller's profile id.
 * @returns Slots in the same format as the prototype's buy sheet; only the overlap leaves the server.
 * @throws When the free times or spots cannot be read.
 */
export async function meetupSlots(admin: SupabaseClient, buyerId: string, sellerId: string): Promise<Slot[]> {
  const [b, s, spots] = await Promise.all([
    admin.from('free_times').select('day, hour').eq('profile_id', buyerId),
    admin.from('free_times').select('day, hour').eq('profile_id', sellerId).order('day').order('hour'),
    admin.from('campus_spots').select('name').order('sort'),
  ]);
  if (b.error || s.error || spots.error) throw new Error('meetup data unavailable');
  const key = (r: { day: number; hour: number }) => r.day + '-' + r.hour;
  const buyerFree: FreeMap = Object.fromEntries((b.data ?? []).map((r) => [key(r), 1]));
  return overlapSlots(buyerFree, (s.data ?? []).map(key), (spots.data ?? []).map((x) => x.name as string));
}
