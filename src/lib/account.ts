// Saves the signed-in user's profile and free times to Supabase. Runs in the browser (api.ts) and in live tests.
// RLS does the access control: a user can only create, edit and read back their own rows.

import type { SupabaseClient } from '@supabase/supabase-js';
import { freeRowsFromState, profileFromState, type AccountState } from './algo/account';

// The current auth user id, signing in anonymously if there is no session yet.
// The email code is simulated (Demo mode), so the session is anonymous until real email auth exists.
export async function ensureSession(sb: SupabaseClient): Promise<string> {
  const { data } = await sb.auth.getSession();
  if (data.session?.user) return data.session.user.id;
  const r = await sb.auth.signInAnonymously();
  if (r.error || !r.data.user) throw new Error('Anonymous sign-in failed: ' + (r.error?.code || 'no user'));
  return r.data.user.id;
}

// Creates or updates the profile, then replaces the free hours. Returns the profile id.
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
