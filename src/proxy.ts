// Refreshes the Supabase session cookie before /api route handlers run (Supabase SSR guide, Next.js 16 proxy).
// Matched to /api only, so the app page stays static.

import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Next.js proxy (formerly middleware) for /api requests: refreshes an expiring Supabase session and
 * writes the new cookies to both the request and the response.
 * Why: route handlers verify the session with getClaims(); without this refresh a user whose access
 * token just expired would get a 401 from the AI routes.
 * @param request The incoming request.
 * @returns The request passed on, with refreshed session cookies when needed.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() { return request.cookies.getAll(); },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  // Nothing between createServerClient and getClaims(): this call refreshes an expired token.
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  matcher: ['/api/:path*'],
};
