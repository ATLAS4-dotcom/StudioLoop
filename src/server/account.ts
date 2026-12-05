import 'server-only';

// Reads the signed-in user's own onboarding answers and free times, for GET /api/account.
// Why a server route: the API roles can't read private profile columns (not even your own; see the
// column grants in 20261205070100_rls.sql), so restoring an account on a new device goes through here.

import type { SupabaseClient } from '@supabase/supabase-js';
import type { State } from '@/lib/state';

/** What the browser gets back: the caller's own private profile fields and free hours, nothing else. */
export type OwnAccount = {
  profile: {
    first_name: string | null; last_name: string | null; major: string | null; college: string;
    why: string[]; interests: string[]; notif: State['notif'];
  } | null;
  free: { day: number; hour: number }[];
};

type ProfileRow = NonNullable<OwnAccount['profile']> & { id: string };

/**
 * The caller's own account, read with the admin client.
 * Security: the admin client bypasses RLS, so the user id must come from a verified session
 * (currentUserId), never from the request; the query is filtered to that id, and only the listed
 * fields are copied into the answer (no ids, no email, no reputation fields).
 * @param admin The admin client.
 * @param userId The auth user id from the verified session.
 * @returns The account (profile null when the user has none yet), or null when a read fails.
 */
export async function loadOwnAccount(admin: SupabaseClient, userId: string): Promise<OwnAccount | null> {
  const found = await admin.from('profiles')
    .select('id, first_name, last_name, major, college, why, interests, notif')
    .eq('user_id', userId)
    .maybeSingle();
  if (found.error) return null;
  if (!found.data) return { profile: null, free: [] };
  const row = found.data as ProfileRow;
  const hours = await admin.from('free_times').select('day, hour').eq('profile_id', row.id);
  if (hours.error) return null;
  return {
    profile: {
      first_name: row.first_name, last_name: row.last_name, major: row.major, college: row.college,
      why: row.why, interests: row.interests, notif: row.notif,
    },
    free: ((hours.data ?? []) as { day: number; hour: number }[]).map((r) => ({ day: r.day, hour: r.hour })),
  };
}
