// Live checks of who can see listing photos (migration 20261206000000), against the dev project
// (npm run test:live). A photo is visible exactly when its listing is: its owner always, everyone else
// only while the listing is live and not in review. Storage signs a URL only for a visible photo.
// Removing a photo (T2) is owner-only: its row first, then its file.

import { existsSync } from 'node:fs';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { syncAccountWith } from '@/lib/account';
import { initialState } from '@/lib/state';
import { assertDevTarget } from './target';

const LIVE = process.env.RUN_LIVE === '1';
if (LIVE && existsSync('.env.local')) process.loadEnvFile('.env.local');
if (LIVE) assertDevTarget(process.env.NEXT_PUBLIC_SUPABASE_URL);

const env = (k: string) => { const v = process.env[k]; if (!v) throw new Error('Missing env var ' + k); return v; };
const OPTS = { auth: { persistSession: false, autoRefreshToken: false } };
const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const BUCKET = 'listing-photos';

describe.skipIf(!LIVE)('live: listing photo visibility on dev', () => {
  let admin: SupabaseClient, anon: SupabaseClient, seller: SupabaseClient, stranger: SupabaseClient;
  let sellerUid = '', strangerUid = '', sellerId = '';
  let livePath = '', reviewPath = '', loosePath = '';
  let liveListing = '', reviewListing = '';

  // One listing plus one uploaded, linked photo, as /api/listings leaves them.
  const listingWithPhoto = async (title: string, inReview: boolean, name: string) => {
    const l = await admin.from('listings').insert({
      seller_id: sellerId, kind: 'diy', title, cat: 'Art', price: 12, lo: 10, hi: 14, tile: '#E6ECEA', ic: 'gem', suggested_offer: 12, in_review: inReview,
    }).select('id').single();
    expect(l.error).toBeNull();
    const path = sellerUid + '/' + name;
    expect((await seller.storage.from(BUCKET).upload(path, PNG, { contentType: 'image/png' })).error).toBeNull();
    expect((await seller.from('listing_photos').insert({ path, position: 0 })).error).toBeNull();
    expect((await seller.from('listing_photos').update({ listing_id: l.data!.id }).eq('path', path)).error).toBeNull();
    return { id: l.data!.id as string, path };
  };

  beforeAll(async () => {
    const url = env('NEXT_PUBLIC_SUPABASE_URL'), pub = env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
    admin = createClient(url, env('SUPABASE_SECRET_KEY'), OPTS);
    anon = createClient(url, pub, OPTS);
    seller = createClient(url, pub, OPTS);
    stranger = createClient(url, pub, OPTS);
    sellerUid = (await seller.auth.signInAnonymously()).data.user!.id;
    strangerUid = (await stranger.auth.signInAnonymously()).data.user!.id;
    sellerId = await syncAccountWith(seller, sellerUid, { ...initialState(), first: 'Photo' });
    await syncAccountWith(stranger, strangerUid, { ...initialState(), first: 'Stranger' });
    ({ id: liveListing, path: livePath } = await listingWithPhoto('Clay planter', false, 'live.png'));
    ({ id: reviewListing, path: reviewPath } = await listingWithPhoto('Clay planter in review', true, 'review.png'));
    // Uploaded for a post that was never published: no listing yet.
    loosePath = sellerUid + '/loose.png';
    expect((await seller.storage.from(BUCKET).upload(loosePath, PNG, { contentType: 'image/png' })).error).toBeNull();
    expect((await seller.from('listing_photos').insert({ path: loosePath, position: 0 })).error).toBeNull();
  });

  afterAll(async () => {
    // Storage files don't cascade with the user; remove them first.
    await admin.storage.from(BUCKET).remove([livePath, reviewPath, loosePath].filter(Boolean));
    for (const id of [sellerUid, strangerUid]) if (id) await admin.auth.admin.deleteUser(id);
  });

  it('a stranger cannot see the row, sign or download the photo of a listing in review', async () => {
    expect((await stranger.from('listing_photos').select('path').eq('listing_id', reviewListing)).data).toStrictEqual([]);
    expect((await stranger.storage.from(BUCKET).createSignedUrl(reviewPath, 60)).error).not.toBeNull();
    expect((await stranger.storage.from(BUCKET).download(reviewPath)).error).not.toBeNull();
    expect((await anon.storage.from(BUCKET).createSignedUrl(reviewPath, 60)).error).not.toBeNull();
  });

  it('a stranger cannot see a photo that is not linked to a listing yet', async () => {
    expect((await stranger.from('listing_photos').select('path').eq('path', loosePath)).data).toStrictEqual([]);
    expect((await stranger.storage.from(BUCKET).createSignedUrl(loosePath, 60)).error).not.toBeNull();
  });

  it('anyone, signed in or not, can sign the first photo of a live listing in one batch', async () => {
    for (const who of [stranger, anon]) {
      const rows = await who.from('listing_photos').select('listing_id, path, position').in('listing_id', [liveListing, reviewListing]).eq('position', 0);
      expect(rows.data).toStrictEqual([{ listing_id: liveListing, path: livePath, position: 0 }]);
      const signed = await who.storage.from(BUCKET).createSignedUrls([livePath], 60);
      expect(signed.error).toBeNull();
      expect(signed.data![0].signedUrl).toContain('/object/sign/' + BUCKET + '/');
    }
  });

  it('the owner can always see and sign their own photos, in review or not yet linked', async () => {
    const rows = await seller.from('listing_photos').select('path').in('path', [livePath, reviewPath, loosePath]);
    expect(rows.data?.map((r) => r.path).sort()).toStrictEqual([livePath, reviewPath, loosePath].sort());
    const signed = await seller.storage.from(BUCKET).createSignedUrls([reviewPath, loosePath], 60);
    expect(signed.data?.every((s) => !s.error && !!s.signedUrl)).toBe(true);
  });

  it('the Safety notes on a photo row stay private', async () => {
    expect((await stranger.from('listing_photos').select('safety').eq('listing_id', liveListing)).error?.code).toBe('42501');
  });

  it('a stranger cannot delete, renumber or remove the file of another seller’s photo (T2)', async () => {
    expect((await stranger.from('listing_photos').delete().eq('path', livePath).select('path')).data).toStrictEqual([]);
    expect((await stranger.from('listing_photos').update({ position: 2 }).eq('path', livePath).select('path')).data).toStrictEqual([]);
    await stranger.storage.from(BUCKET).remove([livePath]);
    const row = await admin.from('listing_photos').select('path, position').eq('path', livePath);
    expect(row.data).toStrictEqual([{ path: livePath, position: 0 }]);
    expect((await admin.storage.from(BUCKET).download(livePath)).error).toBeNull();
  });

  it('the owner removes their own photo: the row first, then the file, and renumbers the rest (T2)', async () => {
    const second = sellerUid + '/second.png';
    expect((await seller.storage.from(BUCKET).upload(second, PNG, { contentType: 'image/png' })).error).toBeNull();
    expect((await seller.from('listing_photos').insert({ path: second, position: 1 })).error).toBeNull();
    expect((await seller.from('listing_photos').delete().eq('path', loosePath).select('path')).data).toStrictEqual([{ path: loosePath }]);
    expect((await seller.storage.from(BUCKET).remove([loosePath])).error).toBeNull();
    expect((await seller.from('listing_photos').update({ position: 0 }).eq('path', second).select('position')).data).toStrictEqual([{ position: 0 }]);
    expect((await admin.storage.from(BUCKET).download(loosePath)).error).not.toBeNull();
    await admin.storage.from(BUCKET).remove([second]);
  });

  it('once a moderator holds a live listing, its photo can no longer be signed by others', async () => {
    expect((await admin.from('listings').update({ in_review: true }).eq('id', liveListing)).error).toBeNull();
    expect((await stranger.storage.from(BUCKET).createSignedUrl(livePath, 60)).error).not.toBeNull();
    expect((await admin.from('listings').update({ in_review: false }).eq('id', liveListing)).error).toBeNull();
  });
});
