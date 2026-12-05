// Browser Supabase client (publishable key only). createBrowserClient keeps one instance per page.
// Returns null on the server and when the env vars are missing, so the app falls back to demo data.

import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

let warned = false;

/**
 * The browser's Supabase client.
 * @returns The client, or null on the server or when the env vars are missing; callers then keep the
 *   demo data, so a misconfigured deployment still shows the prototype.
 */
export function browserSupabase(): SupabaseClient | null {
  if (typeof window === 'undefined') return null;
  // Written out in full so Next.js inlines them at build time.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    if (!warned) { console.warn('StudioLoop: Supabase env vars are not set; running on demo data only.'); warned = true; }
    return null;
  }
  return createBrowserClient(url, key);
}
