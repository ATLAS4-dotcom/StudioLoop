// Signs the user in with an emailed code and saves their profile and free times to Supabase.
// Runs in the browser (through api.ts) and in tests. RLS does the access control: a user can only
// create, edit and read back their own rows.

import type { SupabaseClient } from '@supabase/supabase-js';
import { freeRowsFromState, profileFromState, type AccountState } from './algo/account';

/**
 * The current auth user id, signing in anonymously when there is no session yet.
 * Why anonymous: the prototype's dev journeys (?jump=) and the pure demo start without an emailed
 * code; an anonymous session still gives each person their own rows under RLS, and a later code
 * converts that same user (sendCodeWith), so nothing they made is lost.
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

// ---------- sign-in with an emailed code (B1) ----------

/** How the code was sent, which decides how it is checked: converting an anonymous user, or signing in. */
export type CodeKind = 'email_change' | 'email';
export type CodeSent = { ok: true; kind: CodeKind } | { ok: false; error: string };
export type CodeChecked = { ok: true; userId: string } | { ok: false; error: string };

/**
 * Emails a 6-digit code to a CUNY address.
 * - An anonymous session is converted in place (updateUser): the auth user keeps its id, so the profile,
 *   free times, listings and photos made before signing up stay theirs.
 * - When that address already has an account (email_exists), or there is no session, or the session
 *   belongs to another address, it is a sign-in code instead (signInWithOtp). An unknown address
 *   becomes a new account, so Sign in needs no "no account" message.
 * @param sb The browser client.
 * @param email The address the student typed (already checked against LOGIN_RE).
 * @returns How the code was sent, or the Supabase error code (e.g. over_email_send_rate_limit).
 */
export async function sendCodeWith(sb: SupabaseClient, email: string): Promise<CodeSent> {
  const address = email.trim().toLowerCase();
  const { data } = await sb.auth.getSession();
  const user = data.session?.user;
  if (user?.is_anonymous) {
    const changed = await sb.auth.updateUser({ email: address });
    if (!changed.error) return { ok: true, kind: 'email_change' };
    // An existing account can't be merged into this anonymous one: sign into it instead.
    if (changed.error.code !== 'email_exists') return { ok: false, error: changed.error.code || 'unknown' };
  } else if (user && (user.email || '').toLowerCase() !== address) {
    // Someone else's session on this device: leave it before signing in as this address.
    await sb.auth.signOut({ scope: 'local' });
  }
  const sent = await sb.auth.signInWithOtp({ email: address, options: { shouldCreateUser: true } });
  return sent.error ? { ok: false, error: sent.error.code || 'unknown' } : { ok: true, kind: 'email' };
}

/**
 * Checks the code the student typed. On success Supabase replaces the session with the email user's.
 * @param sb The browser client.
 * @param email The address the code went to.
 * @param code The 6 digits.
 * @param kind How the code was sent (sendCodeWith).
 * @returns The auth user id, or the error code. A wrong and an expired code both come back as
 *   otp_expired, which is why the screen shows one message for both.
 */
export async function checkCodeWith(sb: SupabaseClient, email: string, code: string, kind: CodeKind): Promise<CodeChecked> {
  const r = await sb.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code, type: kind });
  if (r.error || !r.data.user || !r.data.session) return { ok: false, error: r.error?.code || 'no_session' };
  return { ok: true, userId: r.data.user.id };
}

/**
 * The verified email of this device's session, if it is a signed-in (not anonymous) user.
 * Reads the stored session without a network call; the server still verifies the token itself
 * (getClaims in /api/account) before returning any data.
 * @param sb The browser client.
 * @returns The address, or null for no session or an anonymous one.
 */
export async function sessionEmailWith(sb: SupabaseClient): Promise<string | null> {
  const { data } = await sb.auth.getSession();
  const user = data.session?.user;
  if (!user || user.is_anonymous || !user.email) return null;
  return user.email.toLowerCase();
}
