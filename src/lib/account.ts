// Saves the signed-in user's profile and free times to Supabase. Runs in the browser (api.ts) and in live tests.
// RLS does the access control: a user can only create, edit and read back their own rows.

import type { SupabaseClient } from '@supabase/supabase-js';
import { freeRowsFromState, profileFromState, type AccountState } from './algo/account';

/**
 * The current auth user id, signing in anonymously when there is no session yet.
 * Why anonymous: the emailed code is simulated (Demo mode), so there is no verified email to sign in
 * with; an anonymous session still gives each person their own rows under RLS.
 * @param sb The browser client.
 * @returns The auth user id.
 * @throws When anonymous sign-in fails (e.g. it is turned off for the project).
 */
export async function ensureSession(sb: SupabaseClient): Promise<string> {
  const { data } = await sb.auth.getSession();
  if (data.session?.user) return data.session.user.id;
  const r = await sb.auth.signInAnonymously();
  if (r.error || !r.data.user) throw new Error('Anonymous sign-in failed: ' + (r.error?.code || 'no user'));
  return r.data.user.id;
}

/**
 * Creates or updates the user's profile, then replaces their free hours.
 * @param sb A client signed in as the user (RLS limits every write to their own rows).
 * @param uid The auth user id.
 * @param st The account fields of the app state.
 * @returns The profile id.
 * @throws With the database error code when a step fails.
 */
export async function syncAccountWith(sb: SupabaseClient, uid: string, st: AccountState): Promise<string> {
  const p = profileFromState(st);
  const found = await sb.from('profiles').select('id').eq('user_id', uid).maybeSingle();
  if (found.error) throw new Error('Profile lookup failed: ' + found.error.code);
  let id = found.data?.id as string | undefined;
  if (id) {
    const up = await sb.from('profiles').update(p).eq('id', id);
    if (up.error) throw new Error('Profile update failed: ' + up.error.code);
  } else {
    const ins = await sb.from('profiles').insert({ user_id: uid, ...p }).select('id').single();
    if (ins.error) throw new Error('Profile insert failed: ' + ins.error.code);
    id = ins.data.id as string;
  }
  await replaceFreeTimes(sb, id, freeRowsFromState(st.free));
  return id;
}

/**
 * Makes the user's saved free hours match the ones they picked.
 * Adds first, then removes: if a step fails, the user briefly keeps an hour too many, never none.
 * Deleting everything and re-inserting (as before) left an empty calendar when the insert failed,
 * and a meetup computed in between saw no shared time (review finding 12).
 * @param sb A client signed in as the user (RLS limits it to their own rows).
 * @param profileId The user's profile id.
 * @param wanted The hours to keep, as {day, hour}.
 * @throws With the database error code when a step fails.
 */
export async function replaceFreeTimes(sb: SupabaseClient, profileId: string, wanted: { day: number; hour: number }[]): Promise<void> {
  if (wanted.length) {
    const rows = wanted.map((r) => ({ profile_id: profileId, ...r }));
    const add = await sb.from('free_times').upsert(rows, { onConflict: 'profile_id,day,hour', ignoreDuplicates: true });
    if (add.error) throw new Error('Free times insert failed: ' + add.error.code);
  }
  const have = await sb.from('free_times').select('day, hour').eq('profile_id', profileId);
  if (have.error) throw new Error('Free times read failed: ' + have.error.code);
  const keep = new Set(wanted.map((r) => r.day + '-' + r.hour));
  const staleByDay = new Map<number, number[]>();
  for (const r of (have.data ?? []) as { day: number; hour: number }[]) {
    if (!keep.has(r.day + '-' + r.hour)) staleByDay.set(r.day, [...(staleByDay.get(r.day) ?? []), r.hour]);
  }
  // At most five deletes, one per weekday with hours to drop.
  for (const [day, hours] of staleByDay) {
    const del = await sb.from('free_times').delete().eq('profile_id', profileId).eq('day', day).in('hour', hours);
    if (del.error) throw new Error('Free times clear failed: ' + del.error.code);
  }
}
