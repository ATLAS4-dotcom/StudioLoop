// Live tests write and delete real users, so they must never run against production.
// .env.local points at the dev project; this guard fails the suite at once if it points at production.

/** The production project's ref. Production is reached only through Vercel's env vars. */
export const PROD_REF = 'yuzgsoemkvbowikkomsw';

/**
 * Throws when the Supabase URL belongs to the production project.
 * @param url The value of NEXT_PUBLIC_SUPABASE_URL (never printed).
 * @throws When the URL is production's, so no live test creates or deletes production users.
 */
export function assertDevTarget(url: string | undefined): void {
  if ((url || '').includes(PROD_REF)) {
    throw new Error('Live tests run against the dev Supabase project only: .env.local points at production.');
  }
}
