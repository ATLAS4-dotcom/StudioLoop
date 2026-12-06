// /api/portfolio (v0.5): your public portfolio link. GET reads your slug (Settings shows "Stop sharing
// my Studio" only when there is one), POST makes it on Studio's Share, DELETE clears it. No Claude call,
// so no AI rate limit; making a public page needs a verified CUNY email, like publishing a listing.

import { json } from '@/server/ai/guard';
import { portfolioLink, stopPortfolio } from '@/server/portfolio';
import { currentUser, serverSupabase } from '@/server/supabase';

// The signed-in student, from the verified session token (never from the request).
async function who(needEmail: boolean): Promise<{ ok: true; sb: Awaited<ReturnType<typeof serverSupabase>>; uid: string } | { ok: false; response: Response }> {
  let sb;
  try {
    sb = await serverSupabase();
  } catch {
    return { ok: false, response: json({ error: 'unavailable' }, 503) };
  }
  const user = await currentUser(sb);
  if (!user) return { ok: false, response: json({ error: 'sign_in_required' }, 401) };
  if (needEmail && !user.email) return { ok: false, response: json({ error: 'email_required' }, 401) };
  return { ok: true, sb, uid: user.uid };
}

/**
 * Handles GET /api/portfolio.
 * @returns {slug} (null when you share no Studio), 401 without a session, 409 with no profile, 503.
 */
export async function GET(): Promise<Response> {
  const w = await who(false);
  if (!w.ok) return w.response;
  const r = await portfolioLink(w, false);
  return r.status === 200 ? json({ slug: r.slug }) : json({ error: r.status === 409 ? 'no_profile' : 'unavailable' }, r.status);
}

/**
 * Handles POST /api/portfolio: Studio's Share.
 * @returns {slug}, the same one on every call; 401 without a session or a verified CUNY email (the page
 *   is public, so it must belong to a real, reachable student); 409 with no profile; 503.
 */
export async function POST(): Promise<Response> {
  const w = await who(true);
  if (!w.ok) return w.response;
  const r = await portfolioLink(w, true);
  return r.status === 200 ? json({ slug: r.slug }) : json({ error: r.status === 409 ? 'no_profile' : 'unavailable' }, r.status);
}

/**
 * Handles DELETE /api/portfolio: "Stop sharing my Studio" in Settings.
 * @returns {ok: true}, 401 without a session, 409 with no profile, 503.
 */
export async function DELETE(): Promise<Response> {
  const w = await who(false);
  if (!w.ok) return w.response;
  const status = await stopPortfolio(w);
  return status === 200 ? json({ ok: true }) : json({ error: status === 409 ? 'no_profile' : 'unavailable' }, status);
}
