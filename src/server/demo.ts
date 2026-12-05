import 'server-only';

// The demo-seller switch (public.app_settings.show_demo_sellers), for server code that reads listings
// with the admin client. RLS already applies the switch to every read made as a user; the admin client
// bypasses RLS, so price comparisons must apply it themselves.

import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Whether the seeded demo sellers are shown.
 * @param admin The admin client.
 * @returns The switch; true when the read fails or the row is missing, matching the column default,
 *   because a failed read must not change prices or hide listings by accident.
 */
export async function demoSellersShown(admin: SupabaseClient): Promise<boolean> {
  const r = await admin.from('app_settings').select('show_demo_sellers').eq('id', 1).maybeSingle();
  if (r.error || !r.data) return true;
  return r.data.show_demo_sellers !== false;
}

/**
 * The profile ids of the demo sellers.
 * @param admin The admin client.
 * @returns Their ids (empty when the read fails).
 */
export async function demoSellerIds(admin: SupabaseClient): Promise<Set<string>> {
  const r = await admin.from('profiles').select('id').eq('is_demo', true);
  return new Set(((r.data ?? []) as { id: string }[]).map((p) => p.id));
}
