import 'server-only';

// Server-side Supabase clients.
// - serverSupabase(): acts as the signed-in user (session from cookies), so RLS applies. Use in route handlers.
// - adminSupabase(): secret key, bypasses RLS. Only for writes the client is not allowed to make
//   (deals and messages after the Safety check, Safety verdicts) and for reads the user may not see
//   directly (another person's free times, to compute an overlap). Never return its raw results to the client.

import { createServerClient } from '@supabase/ssr';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { verifiedCunyEmail } from '@/lib/algo/cunyEmail';

function need(name: string, v: string | undefined): string {
  if (!v) throw new Error('Missing env var ' + name);
  return v;
}

/**
 * A Supabase client that acts as the signed-in user, from the request's session cookies.
 * Use it in route handlers for anything the user may do themselves, so RLS policies apply.
 * @returns The user's client (anonymous requests get a client with no session).
 * @throws When the Supabase URL or publishable key is missing.
 */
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

/**
 * The admin client (secret key), shared by all requests on this server instance.
 * Security: it bypasses RLS, so use it only for the narrow server-side jobs listed at the top of this
 * file, and never return its raw rows to the browser.
 * @returns The admin client.
 * @throws When SUPABASE_SECRET_KEY is missing.
 */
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

/**
 * The signed-in user's id, from a verified session token.
 * Security: getClaims() checks the token's signature; getSession() would trust whatever the cookie says.
 * @param sb A client from serverSupabase().
 * @returns The auth user id, or null when there is no valid session.
 */
export async function currentUserId(sb: SupabaseClient): Promise<string | null> {
  return (await currentUser(sb))?.uid ?? null;
}

/**
 * The signed-in user's id and verified CUNY email, from a verified session token.
 * Security: as currentUserId(); the email comes from the signed claims, never from the request body.
 * @param sb A client from serverSupabase().
 * @returns {uid, email}, email null for an anonymous session; or null when there is no valid session.
 */
export async function currentUser(sb: SupabaseClient): Promise<{ uid: string; email: string | null } | null> {
  const { data, error } = await sb.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  return { uid: data.claims.sub, email: verifiedCunyEmail(data.claims) };
}
