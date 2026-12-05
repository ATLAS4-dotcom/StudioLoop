import 'server-only';

// What every AI route runs, in this order (CLAUDE.md, AI rules):
//   1. session: a verified Supabase user (401 without one)
//   2. rate limit: per user per route per minute and per day, plus a global daily cap (429)
//   3. the Claude call under a deadline, its output checked by the caller
//   4. on timeout, refusal, API error or invalid output: the prototype's simulated result, source 'fallback'
// The demo must never break, so step 3 never throws to the route.

import type { SupabaseClient } from '@supabase/supabase-js';
import { adminSupabase, currentUser, serverSupabase } from '../supabase';

export type AiRoute = 'draft' | 'safety' | 'loopy' | 'deals' | 'listings' | 'questions';

export const LIMITS: Record<AiRoute, { perMin: number; perDay: number }> = {
  draft: { perMin: 6, perDay: 30 },
  safety: { perMin: 30, perDay: 600 },
  loopy: { perMin: 10, perDay: 60 },
  deals: { perMin: 20, perDay: 200 },
  // Publishing has its own budget: sharing Safety's let the review screen's typing checks use it up,
  // and the Publish that followed was refused (review finding 3).
  listings: { perMin: 10, perDay: 60 },
  // Questions to sellers and their replies (v0.5): a conversation, so close to the deals budget.
  questions: { perMin: 10, perDay: 100 },
};

// All users, all routes, per rolling 24 h. Caps spend if anonymous accounts are farmed.
export const GLOBAL_DAILY_CAP = 5000;

// Per route. Safety and deals are short because a person is waiting on them; the draft runs behind
// the drafting animation; Loopy runs a few model rounds while the buy sheet already shows the
// prototype's message, so it can take longer without making anyone wait.
export const DEADLINE_MS: Record<AiRoute, number> = { draft: 12_000, safety: 4_000, loopy: 20_000, deals: 5_000, listings: 5_000, questions: 5_000 };

export type FallbackReason = 'timeout' | 'refusal' | 'stopped' | 'invalid' | 'error' | 'unavailable';

export class AiFallback extends Error {
  constructor(public readonly reason: FallbackReason, detail?: string) {
    super(detail ?? reason);
    this.name = 'AiFallback';
  }
}

export type AiResult<T> = { source: 'claude'; data: T } | { source: 'fallback'; data: T; reason: FallbackReason };

/**
 * A verified user, as guard() hands it to a route. aiOff is true when the global daily cap is reached
 * on a route that saves something (offers, listings): the route still saves, with the BANNED list and
 * the database CHECK as its Safety, rather than refusing a student's offer or listing.
 */
export type Session = { sb: SupabaseClient; uid: string; aiOff?: boolean };

/**
 * A JSON response that is never cached, since every AI answer is specific to one user and request.
 * @param body The response body.
 * @param status The HTTP status (200 by default).
 */
export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
}

/**
 * Steps 1 and 2 for every AI route: a verified session, then the rate limit.
 * @param route Which route is being called; each has its own limits.
 * @param opts.savesData For routes that store a user's offer or listing (deals, listings): over the
 *   global daily cap they go on without Claude (session.aiOff) instead of answering 429. The user's
 *   own per-minute and per-day limits still apply. These routes also require a verified CUNY email:
 *   what they save is shown to other students, so it must come from a real, reachable student.
 * @returns {ok: true, session} to continue, or {ok: false, response} to send as is
 *   (401 'sign_in_required' with no session, 401 'email_required' for an anonymous or unverified
 *   session on a route that saves data, 429 over a limit, 503 when the limit cannot be checked).
 * Security: the session is checked before anything else, and the limit before any Claude call,
 * so an anonymous or over-limit request never costs money.
 */
export async function guard(route: AiRoute, opts: { savesData?: boolean } = {}): Promise<{ ok: true; session: Session } | { ok: false; response: Response }> {
  let sb: SupabaseClient;
  try {
    sb = await serverSupabase();
  } catch {
    return { ok: false, response: json({ error: 'unavailable' }, 503) };
  }
  const user = await currentUser(sb);
  if (!user) return { ok: false, response: json({ error: 'sign_in_required' }, 401) };
  // Checked before the rate limit, so an anonymous session can't use up anyone's quota either.
  if (opts.savesData && !user.email) return { ok: false, response: json({ error: 'email_required' }, 401) };
  const uid = user.uid;
  let admin: SupabaseClient;
  try {
    admin = adminSupabase();
  } catch {
    return { ok: false, response: json({ error: 'unavailable' }, 503) }; // the secret key is missing on this deployment
  }
  const quota = await takeQuota(admin, uid, route);
  if (quota === 'daily_cap' && opts.savesData) return { ok: true, session: { sb, uid, aiOff: true } };
  if (quota !== 'ok') return { ok: false, response: json({ error: quota }, quota === 'unavailable' ? 503 : 429) };
  return { ok: true, session: { sb, uid } };
}

/**
 * Records one call in ai_usage and checks the user's and the global limits.
 * It logs the call first and counts afterwards, so a burst of parallel requests cannot all slip
 * under the limit. It fails closed: if usage cannot be read, Claude is not called.
 * Security: only the server writes ai_usage (migration 20261205200000). When the browser could
 * insert its own rows, one request with 5,001 rows tripped the global daily cap for everyone.
 * @param admin The admin client (adminSupabase()); guard() passes it after the session check.
 * @param uid The verified user's id, from the session (never from the request).
 * @param route The route being called.
 * @param now The current time in ms (tests pass a fixed value).
 * @returns 'ok', 'rate_limited' (this user), 'daily_cap' (everyone) or 'unavailable'.
 */
export async function takeQuota(admin: SupabaseClient, uid: string, route: AiRoute, now = Date.now()): Promise<'ok' | 'rate_limited' | 'daily_cap' | 'unavailable'> {
  const minAgo = new Date(now - 60_000).toISOString(), dayAgo = new Date(now - 86_400_000).toISOString();
  const mine = (since: string) => admin.from('ai_usage').select('id', { count: 'exact', head: true }).eq('user_id', uid).eq('route', route).gte('at', since);
  let perMin, perDay, global;
  try {
    const ins = await admin.from('ai_usage').insert({ user_id: uid, route });
    if (ins.error) return 'unavailable';
    [perMin, perDay, global] = await Promise.all([
      mine(minAgo),
      mine(dayAgo),
      admin.from('ai_usage').select('id', { count: 'exact', head: true }).gte('at', dayAgo),
    ]);
  } catch {
    return 'unavailable';
  }
  if (perMin.error || perDay.error || global.error) return 'unavailable';
  if ((perMin.count ?? 0) > LIMITS[route].perMin || (perDay.count ?? 0) > LIMITS[route].perDay) return 'rate_limited';
  if ((global.count ?? 0) > GLOBAL_DAILY_CAP) return 'daily_cap';
  return 'ok';
}

/**
 * Steps 3 and 4: runs a Claude call under the route's deadline and never throws.
 * @param opts.route The route, which sets the default deadline.
 * @param opts.call Makes the call; it gets an AbortSignal to pass to the SDK, so a late request is
 *   cancelled rather than left running (and billed) after we have given up on it.
 * @param opts.fallback Produces the prototype's simulated result.
 * @param opts.deadlineMs Overrides the route's deadline.
 * @returns {source: 'claude', data} or {source: 'fallback', data, reason}. A timeout, refusal,
 *   API error or invalid output all become the fallback, so the demo never breaks.
 */
export async function runClaude<T>(opts: {
  route: AiRoute;
  call: (signal: AbortSignal) => Promise<T>;
  fallback: () => T | Promise<T>;
  deadlineMs?: number;
}): Promise<AiResult<T>> {
  const ctl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { reject(new AiFallback('timeout')); ctl.abort(); }, opts.deadlineMs ?? DEADLINE_MS[opts.route]);
  });
  try {
    return { source: 'claude', data: await Promise.race([opts.call(ctl.signal), deadline]) };
  } catch (e) {
    // Aborting makes the SDK call reject too; whichever settles first, an aborted call is a timeout.
    const reason: FallbackReason = ctl.signal.aborted ? 'timeout' : e instanceof AiFallback ? e.reason : 'error';
    // Reason and HTTP status only: never user text, never keys.
    const status = (e as { status?: unknown })?.status;
    console.warn('StudioLoop AI: ' + opts.route + ' fell back (' + reason + (typeof status === 'number' ? ', HTTP ' + status : '') + ').');
    return { source: 'fallback', reason, data: await opts.fallback() };
  } finally {
    clearTimeout(timer);
  }
}
