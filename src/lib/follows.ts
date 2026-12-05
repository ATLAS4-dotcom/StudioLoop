// The database calls behind the Follow buttons: find who is following, and write one follow or unfollow.
// Runs in the browser (api.ts, through followQueue.ts) and in the live tests, so both exercise the same
// writes. RLS does the access control: a student can only add or remove follows as their own profile.

import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * The signed-in student's profile id, read from the database rather than from memory.
 * Why: api.ts keeps the id in module state, which a reload or a dev hot reload can reset while the
 * screen still shows a signed-in student. A follow must never depend on that cache surviving.
 * @param sb A client with the student's session.
 * @returns Their profile id, or null when there is no session or no profile yet (onboarding not saved).
 */
export async function resolveProfileId(sb: SupabaseClient): Promise<string | null> {
  const { data, error } = await sb.auth.getUser();
  if (error || !data.user) return null;
  const found = await sb.from('profiles').select('id').eq('user_id', data.user.id).maybeSingle();
  if (found.error || !found.data) return null;
  return found.data.id as string;
}

/**
 * Follows or unfollows one maker.
 * @param sb A client with the student's session.
 * @param profileId The student's profile id (the follower).
 * @param makerId The maker's profile id.
 * @param on true to follow, false to unfollow.
 * @returns null when the database now matches the tap, else the error code (e.g. 42501 when RLS refuses
 *   a follower id that isn't the student's own). Following someone already followed (23505, a second tab
 *   or a double tap) and unfollowing someone not followed both already match, so they count as saved.
 */
export async function writeFollow(sb: SupabaseClient, profileId: string, makerId: string, on: boolean): Promise<string | null> {
  if (on) {
    const r = await sb.from('follows').insert({ follower_id: profileId, maker_id: makerId });
    if (!r.error || r.error.code === '23505') return null;
    return r.error.code || 'unknown';
  }
  const r = await sb.from('follows').delete().eq('follower_id', profileId).eq('maker_id', makerId);
  return r.error ? r.error.code || 'unknown' : null;
}
