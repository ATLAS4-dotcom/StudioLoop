// Whether this build has a Supabase backend. Safe on the server and in the browser alike.
// Next.js inlines NEXT_PUBLIC_* values at build time, so the server HTML and the first browser render agree.

/**
 * Whether the Supabase URL and publishable key are set for this build.
 * @returns true when real sign-in and data are on; false for the pure prototype demo (no backend),
 *   where the fixed code and the prototype's sample account still apply.
 */
export function backendConfigured(): boolean {
  // Written out in full so Next.js inlines them.
  return !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}
