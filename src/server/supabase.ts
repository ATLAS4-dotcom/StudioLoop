import 'server-only';

// Server-side Supabase clients.
// - serverSupabase(): acts as the signed-in user (session from cookies), so RLS applies. Use in route handlers.
// - adminSupabase(): secret key, bypasses RLS. Only for writes the client is not allowed to make
//   (deals and messages after the Safety check, Safety verdicts) and for reads the user may not see
//   directly (another person's free times, to compute an overlap). Never return its raw results to the client.

import { createServerClient } from '@supabase/ssr';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

function need(name: string, v: string | undefined): string {
  if (!v) throw new Error('Missing env var ' + name);
  return v;
}

export async function serverSupabase(): Promise<SupabaseClient> {
  const cookieStore = await cookies();
  return createServerClient(
    need('NEXT_PUBLIC_SUPABASE_URL', process.env.NEXT_PUBLIC_SUPABASE_URL),
    need('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
    {
      cookies: {
        getAll() { return cookieStore.getAll(); },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Called outside a route handler or server action; src/proxy.ts refreshes sessions for /api.
          }
        },
      },
    },
  );
}

let admin: SupabaseClient | null = null;

export function adminSupabase(): SupabaseClient {
  if (!admin) {
    admin = createClient(
      need('NEXT_PUBLIC_SUPABASE_URL', process.env.NEXT_PUBLIC_SUPABASE_URL),
      need('SUPABASE_SECRET_KEY', process.env.SUPABASE_SECRET_KEY),
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
  }
  return admin;
}

// The signed-in user's id from a verified JWT, or null. getClaims() checks the signature, unlike getSession().
export async function currentUserId(sb: SupabaseClient): Promise<string | null> {
  const { data, error } = await sb.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  return data.claims.sub;
}
