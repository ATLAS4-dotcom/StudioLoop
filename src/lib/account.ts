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
  const del = await sb.from('free_times').delete().eq('profile_id', id);
  if (del.error) throw new Error('Free times clear failed: ' + del.error.code);
  const rows = freeRowsFromState(st.free).map((r) => ({ profile_id: id, ...r }));
  if (rows.length) {
    const ft = await sb.from('free_times').insert(rows);
    if (ft.error) throw new Error('Free times insert failed: ' + ft.error.code);
  }
  return id;
}
