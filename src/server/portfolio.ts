import 'server-only';

// The public portfolio (v0.5): Studio's Share makes a link /m/<slug>, and the page shows the student's
// public card and works to anyone with it. The slug lives in profiles.portfolio_slug, which no API role
// can read or write (migration 20261211000000), so it is set, cleared and read only here, with the
// admin client. The page gets public fields only: never an email, a last name, onboarding answers
// other than major and interests, notification settings, or any id.

import { randomInt } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ICON, KB, KL, type IconKey, type Kind } from '@/lib/mock';
import { averageRating } from '@/lib/algo/studio';
import { firstPhotoPaths } from '@/lib/algo/photos';
import { isPortfolioSlug, makeSlug, portfolioMeta, portfolioSold, workMeta } from '@/lib/algo/portfolio';
import { adminSupabase } from './supabase';

/** One card on the page. icon is a CSS background-image value; photo the page's own photo URL, or "" for none. */
export type PortfolioWork = { t: string; kind: string; kindBg: string; meta: string; price: string; tile: string; icon: string; photo: string };

/** Everything the page shows, as display strings. */
export type PortfolioPage = {
  name: string; ini: string; avatarBg: string; meta: string;
  pieces: string; sold: string; rating: string; ratingLabel: string;
  works: PortfolioWork[];
};

const SLUG_TRIES = 3;

type Who = { sb: SupabaseClient; uid: string };

// Your profile id, read through RLS with your own client, so the session decides whose slug changes.
async function ownProfileId({ sb, uid }: Who): Promise<string | null | 'error'> {
  const me = await sb.from('profiles').select('id').eq('user_id', uid).maybeSingle();
  if (me.error) return 'error';
  return (me.data?.id as string | undefined) ?? null;
}

/**
 * Your portfolio link's slug, made the first time when create is true (Studio's Share).
 * @param who The signed-in student (their own client and auth user id).
 * @param create Make a slug when there is none (POST); false only reads it (GET).
 * @returns {status, slug}: 200 with the slug (null when none and create is false), 409 with no profile
 *   yet, 503 when the database can't be read or written.
 * Security: the slug is random (crypto.randomInt), never chosen by the student, so a link can't be
 * made to look like someone else's; a second tap returns the same slug instead of making another.
 */
export async function portfolioLink(who: Who, create: boolean): Promise<{ status: number; slug: string | null }> {
  const id = await ownProfileId(who);
  if (id === 'error') return { status: 503, slug: null };
  if (!id) return { status: 409, slug: null };
  const admin = adminSupabase();
  const row = await admin.from('profiles').select('portfolio_slug, first_name, display_name').eq('id', id).maybeSingle();
  if (row.error || !row.data) return { status: 503, slug: null };
  if (row.data.portfolio_slug || !create) return { status: 200, slug: (row.data.portfolio_slug as string | null) ?? null };

  const first = (row.data.first_name as string | null) || String(row.data.display_name || '').split(' ')[0];
  for (let i = 0; i < SLUG_TRIES; i++) {
    const slug = makeSlug(first, randomInt);
    // Only when there is still none: two taps at once end with one slug, which both then read.
    const up = await admin.from('profiles').update({ portfolio_slug: slug }).eq('id', id).is('portfolio_slug', null);
    if (!up.error) {
      const now = await admin.from('profiles').select('portfolio_slug').eq('id', id).maybeSingle();
      if (now.error || !now.data?.portfolio_slug) return { status: 503, slug: null };
      return { status: 200, slug: now.data.portfolio_slug as string };
    }
    // 23505: another student has this slug already; try another random tail.
    if (up.error.code !== '23505') return { status: 503, slug: null };
  }
  return { status: 503, slug: null };
}

/**
 * "Stop sharing my Studio": clears your slug, so the old link shows "This Studio isn't shared."
 * A later Share makes a new, different link.
 * @param who The signed-in student.
 * @returns 200, 409 with no profile, or 503.
 */
export async function stopPortfolio(who: Who): Promise<number> {
  const id = await ownProfileId(who);
  if (id === 'error') return 503;
  if (!id) return 409;
  const up = await adminSupabase().from('profiles').update({ portfolio_slug: null }).eq('id', id);
  return up.error ? 503 : 200;
}

type WorkRow = { id: string; kind: Kind; title: string; price: number; tile: string; ic: IconKey; status: string; mto: boolean };
type Profile = { id: string; display_name: string; ini: string; avatar_bg: string; college: string; major: string | null; interests: string[] | null };

// The profile behind a slug and its public works, newest first, with each work's first photo path.
// Read with the admin client because the visitor is usually signed out, so this repeats the rules RLS
// would apply: live or sold listings only, never a paused one or one Safety holds for review.
async function sharedStudio(slug: string): Promise<{ profile: Profile; rows: WorkRow[]; photos: Map<string, string> } | null> {
  if (!isPortfolioSlug(slug)) return null;
  const admin = adminSupabase();
  const p = await admin.from('profiles')
    .select('id, is_demo, display_name, ini, avatar_bg, college, major, interests')
    .eq('portfolio_slug', slug).maybeSingle();
  // A sample student never has a slug (Share works only on your own profile); checked anyway.
  if (p.error || !p.data || p.data.is_demo) return null;
  const listings = await admin.from('listings').select('id, kind, title, price, tile, ic, status, mto')
    .eq('seller_id', p.data.id).in('status', ['live', 'sold']).eq('in_review', false).order('created_at', { ascending: false });
  if (listings.error) return null;
  const rows = (listings.data ?? []) as WorkRow[];
  let photos = new Map<string, string>();
  if (rows.length > 0) {
    const ph = await admin.from('listing_photos').select('listing_id, path, position').in('listing_id', rows.map((r) => r.id));
    photos = firstPhotoPaths((ph.data ?? []) as { listing_id: string | null; path: string; position: number }[]);
  }
  return { profile: p.data as Profile, rows, photos };
}

/**
 * The page's content for a slug.
 * @param slug The path segment from /m/<slug>.
 * @returns The page, or null when no profile shares that slug (or it is malformed, or the database
 *   can't be read: the page then shows "This Studio isn't shared." rather than an error).
 * Security: public columns only (see PortfolioPage). Photos are served by the page's own route,
 *   /m/<slug>/photo/<n>, not as signed Storage URLs: a Storage path begins with the owner's auth user
 *   id, which a signed-out visitor must not see.
 */
export async function loadPortfolio(slug: string): Promise<PortfolioPage | null> {
  const studio = await sharedStudio(slug);
  if (!studio) return null;
  const { profile, rows, photos } = studio;
  const admin = adminSupabase();
  const [deals, ratings] = await Promise.all([
    admin.from('deals').select('listing_id').eq('seller_id', profile.id).eq('stage', 'done'),
    admin.from('ratings').select('stars').eq('ratee_id', profile.id),
  ]);
  if (deals.error || ratings.error) return null;
  const rating = averageRating(((ratings.data ?? []) as { stars: number }[]).map((r) => r.stars));
  return {
    name: profile.display_name,
    ini: profile.ini,
    avatarBg: profile.avatar_bg,
    meta: portfolioMeta(profile.college, profile.interests ?? [], profile.major ?? null),
    pieces: String(rows.length),
    sold: String(portfolioSold(rows, (deals.data ?? []) as { listing_id: string }[])),
    // No-break spaces keep "no rating yet" on one line under the stat, as on Studio.
    rating: rating ?? '–',
    ratingLabel: rating ? '★ rating' : 'no rating yet',
    works: rows.map((r, i) => ({
      t: r.title, kind: KL[r.kind], kindBg: KB[r.kind], meta: workMeta(r.status, r.mto), price: '$' + r.price,
      tile: r.tile, icon: ICON[r.ic], photo: photos.has(r.id) ? '/m/' + slug + '/photo/' + i : '',
    })),
  };
}

/**
 * The first photo of the page's n-th work, for /m/<slug>/photo/<n>.
 * @param slug The shared Studio's slug.
 * @param n The work's place on the page (0 is the first card).
 * @returns The image bytes and type, or null when the Studio isn't shared, there is no such work,
 *   it has no photo, or Storage can't be read.
 * Security: the same checks as the page (sharedStudio), so a stopped link or a paused or held
 *   listing serves no photo either.
 */
export async function loadPortfolioPhoto(slug: string, n: number): Promise<{ bytes: ArrayBuffer; type: string } | null> {
  if (!Number.isInteger(n) || n < 0) return null;
  const studio = await sharedStudio(slug);
  const row = studio?.rows[n];
  const path = row ? studio!.photos.get(row.id) : undefined;
  if (!path) return null;
  const file = await adminSupabase().storage.from('listing-photos').download(path);
  if (file.error || !file.data) return null;
  return { bytes: await file.data.arrayBuffer(), type: file.data.type || 'image/jpeg' };
}
