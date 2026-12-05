// GET /api/account → {profile, free}: the signed-in user's own onboarding answers and free hours.
// Used after an emailed code signs someone in on a new device (or after a reload), so their account
// comes back instead of the prototype's sample answers. No Claude call, so no AI rate limit.

import { json } from '@/server/ai/guard';
import { loadOwnAccount } from '@/server/account';
import { adminSupabase, currentUserId, serverSupabase } from '@/server/supabase';

/**
 * Handles GET /api/account.
 * @returns 401 without a verified session, 503 when the read fails, else the caller's own account.
 */
export async function GET(): Promise<Response> {
  const uid = await currentUserId(await serverSupabase());
  if (!uid) return json({ error: 'unauthorized' }, 401);
  const account = await loadOwnAccount(adminSupabase(), uid);
  if (!account) return json({ error: 'unavailable' }, 503);
  return json(account);
}
