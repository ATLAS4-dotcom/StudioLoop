import 'server-only';

// /api/listings: publishing a listing. The browser has no insert permission on listings (migration
// 20261205130000), so every listing passes Safety here first. Things that can't be sold are refused;
// anything else Safety isn't sure about is stored with in_review = true, which keeps it out of
// Discover (RLS) until a moderator approves it. Public content fails closed: when the AI check can't
// run, the listing is held for review too. Every listing needs at least one photo (T1), checked here
// before anything else is done; the post's photos are linked to the new listing.

import type { Kind } from '@/lib/mock';
import type { ListingRequest, SafetyCategory, Source } from '@/lib/ai/schemas';
import { normCourse } from '@/lib/algo/cheapestPath';
import { priceRange } from '@/lib/algo/priceRange';
import { adminSupabase } from './supabase';
import { pricingData } from './pricing';
import { classify } from './ai/safety';
import { json, type Session } from './ai/guard';

/** What /api/listings returns. in_review: published, but hidden from Discover until approved. */
export type ListingResponse = {
  id: string; in_review: boolean; verdict: 'allow' | 'review' | 'block'; category: SafetyCategory; source: Source;
};

// The "For you" row on Discover ranks by tags; a new listing starts with the one its kind implies.
const KIND_TAGS: Record<Kind, string[]> = { book: ['Textbooks'], used: ['Used items'], diy: [] };
const CANNOT_BE_SOLD: SafetyCategory[] = ['prohibited_item', 'academic_dishonesty'];

/**
 * Publishes the caller's listing after Safety.
 * @param session The verified user (from guard()).
 * @param req The listing as the review screen shows it, plus its uploaded photo paths.
 * @returns ListingResponse (200); 422 {error: 'no_photo'} without an uploaded photo of yours;
 *   422 {error: 'blocked'} for something that can't be sold; 409 without a profile; 503 when the
 *   database fails (a listing whose photos could not be linked is removed again).
 * Security: seller_id comes from the session, never from the request, and the fair range (lo, hi) is
 * computed here from comparable listings: the browser's range counts only as the estimate, the way
 * Claude's does in /api/draft, and a textbook's stays under the bookstore price (review finding 7).
 * The insert uses the admin
 * client because API roles can't insert listings at all; the photo checks and links use the caller's
 * own client, so RLS lets them count and link only photos they uploaded. The photo check runs before
 * Safety, so a request without one costs no Claude call.
 */
export async function publishListingFor({ sb, uid, aiOff }: Session, req: ListingRequest): Promise<Response> {
  const me = await sb.from('profiles').select('id').eq('user_id', uid).maybeSingle();
  if (me.error) return json({ error: 'unavailable' }, 503);
  if (!me.data) return json({ error: 'no_profile' }, 409);

  // Your own uploads for this post that no listing has claimed yet. The folder check is a cheap first
  // filter; RLS is what makes it safe (the caller's client sees other people's unlinked photos never).
  const own = req.paths.filter((p) => p.startsWith(uid + '/') && !p.includes('..'));
  const photos = own.length
    ? await sb.from('listing_photos').select('path').in('path', own).is('listing_id', null)
    : { data: [] as { path: string }[], error: null };
  if (photos.error) return json({ error: 'unavailable' }, 503);
  const photoPaths = ((photos.data || []) as { path: string }[]).map((p) => p.path);
  if (photoPaths.length === 0) return json({ error: 'no_photo' }, 422);

  const v = await classify(req.title + ' ' + req.descr, 'listing', 'listings', { skipClaude: aiOff });
  if (v.verdict === 'block' && CANNOT_BE_SOLD.includes(v.category)) return json({ error: 'blocked', phrase: v.phrase }, 422);
  // Fail closed for public content: a listing is seen by every student, so when the AI check could
  // not run (Claude down, a timeout, or the global daily cap) the word list alone is not enough to
  // publish it. It is saved, held out of Discover, and the seller sees the review toast and Posted lines.
  // Messages (/api/deals) keep the word-list fallback: they are private and 1:1.
  const inReview = v.verdict !== 'allow' || v.source === 'fallback';
  const course = req.kind === 'book' ? normCourse(req.cat) || null : null;
  const { comps, storePrice } = await pricingData(req.kind, course ?? req.cat);
  const fair = priceRange(comps, { low: req.lo, high: req.hi }, storePrice);

  const ins = await adminSupabase().from('listings').insert({
    seller_id: me.data.id, kind: req.kind, title: req.title, cat: req.cat, course,
    price: req.price, lo: fair.lo, hi: fair.hi, tile: req.tile, ic: req.ic, tags: KIND_TAGS[req.kind], descr: req.descr,
    suggested_offer: req.price, mto: req.mto, status: 'live', in_review: inReview,
  }).select('id').single();
  // 23514: a CHECK failed; the BANNED words are one of them (the final gate if Safety fell back).
  if (ins.error) return json({ error: ins.error.code === '23514' ? 'blocked' : 'unavailable' }, ins.error.code === '23514' ? 422 : 503);
  const id = ins.data.id as string;

  // A listing without its photo would break the "every listing has a photo" rule, so a failed link
  // removes the listing again and the seller can retry.
  const linked = await sb.from('listing_photos').update({ listing_id: id }).in('path', photoPaths).is('listing_id', null);
  if (linked.error) {
    console.warn('StudioLoop: could not link photos to listing ' + id + ' (' + linked.error.code + '); removing it.');
    await adminSupabase().from('listings').delete().eq('id', id);
    return json({ error: 'unavailable' }, 503);
  }

  // A held listing gets a row in the moderator's log (scripts/moderate.mts), with why Safety held it.
  // The listing is already safe (held, out of Discover), so a failed log write only warns.
  if (inReview) {
    const logged = await adminSupabase().from('listing_reviews').insert({
      listing_id: id, seller_id: me.data.id, title: req.title, verdict: v.verdict, category: v.category, source: v.source,
    });
    if (logged.error) console.warn('StudioLoop: could not log the review of listing ' + id + ' (' + logged.error.code + ').');
  }

  const body: ListingResponse = { id, in_review: inReview, verdict: v.verdict, category: v.category, source: v.source };
  return json(body);
}
