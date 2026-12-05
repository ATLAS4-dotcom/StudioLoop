// Live checks against the linked Supabase project. Run with `npm run test:live` (skipped in `npm test`).
// Uses only the publishable key as the client would, plus the secret key to clean up the test user.
// Never prints env values.
import { existsSync } from 'node:fs';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ITEMS } from '@/lib/mock';
import { rowToItem, type ListingCardRow } from '@/lib/algo/rows';
import { demoSellers } from '@/lib/algo/seed';
import { ensureSession, syncAccountWith } from '@/lib/account';
import { initialState } from '@/lib/state';
import { assertDevTarget } from './target';

const LIVE = process.env.RUN_LIVE === '1';
if (LIVE && existsSync('.env.local')) process.loadEnvFile('.env.local');
if (LIVE) assertDevTarget(process.env.NEXT_PUBLIC_SUPABASE_URL);

const env = (k: string) => { const v = process.env[k]; if (!v) throw new Error('Missing env var ' + k); return v; };
const CARD_COLS = 'id, kind, title, cat, course, price, lo, hi, tile, ic, tags, descr, suggested_offer, seller_name, seller_ini, seller_bg, seller_college, seller_rating, seller_sold, seller_sold_noun';
const DEMO_SELLER = '5eed0000-0000-4000-8000-000000000001';

describe.skipIf(!LIVE)('live: public data (no session)', () => {
  let anon: SupabaseClient;
  beforeAll(() => { anon = createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), { auth: { persistSession: false } }); });

  it('anyone can read Discover cards, and they map exactly to ITEMS', async () => {
    const { data, error } = await anon.from('listing_cards').select(CARD_COLS).order('created_at');
    expect(error).toBeNull();
    const seeded = (data as unknown as ListingCardRow[]).filter((r) => ITEMS.some((x) => x.id === r.id)).map(rowToItem);
    expect(seeded).toStrictEqual(ITEMS);
  });

  it('anyone can read books and campus spots', async () => {
    expect((await anon.from('books').select('course').order('course')).data?.map((b) => b.course)).toStrictEqual(['BIO 210', 'ENG 101', 'MAT 206']);
    expect((await anon.from('campus_spots').select('name').order('sort')).data).toHaveLength(3);
  });

  it('no one can read private profile columns or write without a session', async () => {
    expect((await anon.from('profiles').select('cuny_email')).error?.code).toBe('42501');
    expect((await anon.from('listings').insert({ title: 'x' })).error?.code).toBe('42501');
  });

  it('the RLS event-trigger function is not callable through the API', async () => {
    expect((await anon.rpc('rls_auto_enable')).error?.code).toBe('42501');
  });
});

describe.skipIf(!LIVE)('live: the seeded demo sellers after the B1 email migration', () => {
  let anon: SupabaseClient, admin: SupabaseClient;
  beforeAll(() => {
    const opts = { auth: { persistSession: false, autoRefreshToken: false } };
    anon = createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), opts);
    admin = createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('SUPABASE_SECRET_KEY'), opts);
  });

  it('every demo seller keeps exactly the seeded profile (the cleanup and the trigger leave them alone)', async () => {
    const sellers = [...demoSellers().values()];
    const got = await admin.from('profiles')
      .select('id, user_id, is_demo, display_name, ini, avatar_bg, college, rating, sold_count, sold_noun, cuny_email, college_verified')
      .in('id', sellers.map((x) => x.id));
    expect(got.error).toBeNull();
    const byId = new Map((got.data ?? []).map((r) => [r.id as string, r]));
    for (const { id, row } of sellers) {
      expect(byId.get(id), id).toStrictEqual({
        id, user_id: null, is_demo: true, display_name: row.seller_name, ini: row.seller_ini, avatar_bg: row.seller_bg, college: row.seller_college,
        rating: Number(row.seller_rating), sold_count: row.seller_sold, sold_noun: row.seller_sold_noun, cuny_email: null, college_verified: false,
      });
    }
  });

  it('every demo listing is still on Discover, sold by its demo seller', async () => {
    const sellers = demoSellers();
    const { data, error } = await anon.from('listing_cards').select('id, seller_id, seller_name').eq('status', 'live');
    expect(error).toBeNull();
    const cards = new Map((data ?? []).map((r) => [r.id as string, r]));
    for (const it of ITEMS) {
      expect(cards.get(it.id), it.id).toStrictEqual({ id: it.id, seller_id: sellers.get(it.seller)!.id, seller_name: it.seller });
    }
  });
});

describe.skipIf(!LIVE)('live RLS: signed-in user (anonymous sign-in)', () => {
  let anon: SupabaseClient, user: SupabaseClient, other: SupabaseClient, admin: SupabaseClient;
  let uid = '', otherUid = '', profileId = '';

  beforeAll(async () => {
    const url = env('NEXT_PUBLIC_SUPABASE_URL'), pub = env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
    const opts = { auth: { persistSession: false, autoRefreshToken: false } };
    anon = createClient(url, pub, opts);
    user = createClient(url, pub, opts);
    other = createClient(url, pub, opts);
    admin = createClient(url, env('SUPABASE_SECRET_KEY'), opts);
    const { data, error } = await user.auth.signInAnonymously();
    expect(error).toBeNull();
    uid = data.user!.id;
    // A second signed-in student, to check what other people can see.
    const second = await other.auth.signInAnonymously();
    expect(second.error).toBeNull();
    otherUid = second.data.user!.id;
    const ins = await user.from('profiles').insert({ user_id: uid, display_name: 'Test U.', ini: 'TU' }).select('id').single();
    expect(ins.error).toBeNull();
    profileId = ins.data!.id;
  });

  afterAll(async () => {
    if (uid) await admin.auth.admin.deleteUser(uid); // cascades to the profile and everything it owns
    if (otherUid) await admin.auth.admin.deleteUser(otherUid);
  });

  it('private profile columns are not readable, even your own', async () => {
    expect((await anon.from('profiles').select('cuny_email')).error?.code).toBe('42501');
    expect((await user.from('profiles').select('cuny_email').eq('id', profileId)).error?.code).toBe('42501');
    expect((await user.from('profiles').select('display_name').eq('id', profileId)).data).toStrictEqual([{ display_name: 'Test U.' }]);
  });

  it('you cannot raise your own rating or create a demo profile', async () => {
    expect((await user.from('profiles').update({ rating: 1 }).eq('id', profileId)).error?.code).toBe('42501');
    expect((await user.from('profiles').insert({ user_id: uid, is_demo: true, display_name: 'X', ini: 'X' })).error).not.toBeNull();
  });

  it('you cannot claim an email or a verified college; the database rejects a non-CUNY email', async () => {
    expect((await user.from('profiles').update({ cuny_email: 'test.user1@login.cuny.edu' }).eq('id', profileId)).error?.code).toBe('42501');
    expect((await user.from('profiles').update({ college_verified: true }).eq('id', profileId)).error?.code).toBe('42501');
    expect((await admin.from('profiles').update({ cuny_email: 'someone@gmail.com' }).eq('id', profileId)).error?.code).toBe('23514');
  });

  it('the RLS event-trigger function is not callable by a signed-in user', async () => {
    expect((await user.rpc('rls_auto_enable')).error?.code).toBe('42501');
  });

  it('deals and messages cannot be inserted from the client', async () => {
    expect((await user.from('deals').insert({ listing_id: 'bio', buyer_id: profileId, seller_id: DEMO_SELLER, offer: 33 })).error?.code).toBe('42501');
    expect((await user.from('messages').insert({ deal_id: '00000000-0000-4000-8000-000000000000', sender_id: profileId, body: 'hi', verdict: 'allow', source: 'regex' })).error?.code).toBe('42501');
  });

  it('listings can be posted only by the server (after Safety); the banned-word CHECK is still the final gate', async () => {
    const base = { seller_id: profileId, kind: 'diy', cat: 'Crochet', price: 26, lo: 22, hi: 30, tile: '#DCEBD8', ic: 'hat', descr: 'Hand-crocheted.', suggested_offer: 26 };
    // A direct insert with the publishable key fails, signed in or not.
    expect((await user.from('listings').insert({ ...base, title: 'Crochet bucket hat, sage green' })).error?.code).toBe('42501');
    expect((await anon.from('listings').insert({ ...base, title: 'Crochet bucket hat, sage green' })).error?.code).toBe('42501');
    expect((await admin.from('listings').insert({ ...base, title: 'Crochet bucket hat + vape pen case' })).error?.code).toBe('23514');
  });

  it('a seller cannot put their own live listing into or out of review', async () => {
    const ins = await admin.from('listings').insert({
      seller_id: profileId, kind: 'used', title: 'Floor lamp', cat: 'Dorm', price: 15, lo: 10, hi: 18, tile: '#E6ECEA', ic: 'lamp', suggested_offer: 15,
    }).select('id').single();
    expect(ins.error).toBeNull();
    expect((await user.from('listings').update({ in_review: true }).eq('id', ins.data!.id)).error?.code).toBe('42501');
  });

  it('you cannot post as someone else', async () => {
    const r = await user.from('listings').insert({ seller_id: DEMO_SELLER, kind: 'diy', title: 'Not mine', cat: 'Crochet', price: 10, lo: 8, hi: 12, tile: '#DCEBD8', ic: 'hat', suggested_offer: 10 });
    expect(r.error?.code).toBe('42501');
  });

  it('a listing in review is hidden from everyone but its seller, who can’t approve it or change its text', async () => {
    const ins = await admin.from('listings').insert({
      seller_id: profileId, kind: 'used', title: 'Desk, solid wood', cat: 'Dorm', price: 40, lo: 30, hi: 45, tile: '#E6ECEA', ic: 'lamp',
      descr: 'Pick it up at my apartment.', suggested_offer: 40, in_review: true,
    }).select('id').single();
    expect(ins.error).toBeNull();
    const id = ins.data!.id as string;
    // Another student sees it neither in Discover (listing_cards) nor by selecting the table directly.
    expect((await other.from('listing_cards').select('id').eq('id', id)).data).toStrictEqual([]);
    expect((await other.from('listings').select('id').eq('id', id)).data).toStrictEqual([]);
    expect((await anon.from('listing_cards').select('id').eq('id', id)).data).toStrictEqual([]);
    expect((await user.from('listing_cards').select('id').eq('id', id)).data).toStrictEqual([{ id }]);
    // The seller can't approve it, and can't change the text Safety checked.
    expect((await user.from('listings').update({ in_review: false }).eq('id', id)).error?.code).toBe('42501');
    expect((await user.from('listings').update({ title: 'Something else' }).eq('id', id)).error?.code).toBe('42501');
    expect((await user.from('listings').update({ descr: 'Meet on campus.' }).eq('id', id)).error?.code).toBe('42501');
    expect((await user.from('listings').update({ price: 35, status: 'paused' }).eq('id', id)).error).toBeNull();
    expect((await admin.from('listings').select('price, status, in_review, title').eq('id', id).single()).data).toStrictEqual({ price: 35, status: 'paused', in_review: true, title: 'Desk, solid wood' });
  });

  it('other people’s free times are hidden; your own are writable', async () => {
    expect((await user.from('free_times').select('day').eq('profile_id', DEMO_SELLER)).data).toStrictEqual([]);
    expect((await user.from('free_times').insert({ profile_id: profileId, day: 1, hour: 12 })).error).toBeNull();
    expect((await user.from('free_times').select('day, hour')).data).toStrictEqual([{ day: 1, hour: 12 }]);
  });

  it('AI usage rows are written only by the server: no one can trip the global cap from the browser', async () => {
    // Review finding 2: one bulk insert of 5,001 rows used to switch off AI for everyone for 24 h.
    const bulk = Array.from({ length: 50 }, () => ({ route: 'safety' }));
    expect((await user.from('ai_usage').insert(bulk)).error?.code).toBe('42501');
    expect((await user.from('ai_usage').insert({ route: 'safety' })).error?.code).toBe('42501');
    // The server logs the call (guard.ts, admin client); the user can read their own rows, never delete them.
    expect((await admin.from('ai_usage').insert({ user_id: uid, route: 'listings' })).error).toBeNull();
    expect((await user.from('ai_usage').select('route')).data).toStrictEqual([{ route: 'listings' }]);
    expect((await user.from('ai_usage').delete().eq('route', 'listings')).error?.code).toBe('42501');
  });

  it('ratings are written only by the server, even on a deal you pushed to done yourself', async () => {
    // Review finding 1: a buyer could set their own deal to "done", then rate any seller.
    const deal = await admin.from('deals').insert({ listing_id: 'bio', buyer_id: profileId, seller_id: DEMO_SELLER, offer: 33 }).select('id').single();
    expect(deal.error).toBeNull();
    // Stage changes from the browser are still allowed until B2 adds transition checks (known gap).
    expect((await user.from('deals').update({ stage: 'done' }).eq('id', deal.data!.id)).error).toBeNull();
    const forged = await user.from('ratings').insert({ deal_id: deal.data!.id, rater_id: profileId, ratee_id: DEMO_SELLER, stars: 1 });
    expect(forged.error?.code).toBe('42501');
    expect((await admin.from('ratings').select('id').eq('deal_id', deal.data!.id)).data).toStrictEqual([]);
  });

  it('visitors cannot read auth user ids; signed-in users can still find their own profile', async () => {
    expect((await anon.from('profiles').select('user_id').limit(1)).error?.code).toBe('42501');
    expect((await user.from('profiles').select('id').eq('user_id', uid)).data).toStrictEqual([{ id: profileId }]);
  });

  it('a photo row can be linked only to your own listing', async () => {
    const own = await admin.from('listings').insert({
      seller_id: profileId, kind: 'diy', title: 'Beaded keychain', cat: 'Jewelry', price: 8, lo: 6, hi: 10, tile: '#DCEBD8', ic: 'gem', suggested_offer: 8,
    }).select('id').single();
    expect(own.error).toBeNull();
    const path = uid + '/link-test.jpg';
    expect((await user.from('listing_photos').insert({ path, position: 0 })).error).toBeNull();
    expect((await user.from('listing_photos').update({ listing_id: 'bio' }).eq('path', path)).error?.code).toBe('42501');
    expect((await user.from('listing_photos').update({ listing_id: own.data!.id }).eq('path', path)).error).toBeNull();
    expect((await user.from('listing_photos').insert({ path: uid + '/other.jpg', listing_id: 'bio' })).error?.code).toBe('42501');
  });

  it('photos go only into your own storage folder', async () => {
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    expect((await user.storage.from('listing-photos').upload(uid + '/t.png', png, { contentType: 'image/png' })).error).toBeNull();
    expect((await user.storage.from('listing-photos').upload(DEMO_SELLER + '/t.png', png, { contentType: 'image/png' })).error).not.toBeNull();
    await admin.storage.from('listing-photos').remove([uid + '/t.png']);
  });
});

describe.skipIf(!LIVE)('live: account sync (T3)', () => {
  let user: SupabaseClient, admin: SupabaseClient;
  let uid = '';

  beforeAll(() => {
    const opts = { auth: { persistSession: false, autoRefreshToken: false } };
    user = createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), opts);
    admin = createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('SUPABASE_SECRET_KEY'), opts);
  });

  afterAll(async () => {
    if (uid) await admin.auth.admin.deleteUser(uid);
  });

  it('signs in anonymously, then creates and updates one profile with its free times', async () => {
    uid = await ensureSession(user);
    expect(await ensureSession(user)).toBe(uid); // reuses the session, no second sign-in
    // With a backend, onboarding starts empty (initialState), so the answers are filled in here.
    const answered = { ...initialState(), first: 'Jasmine', last: 'Rivera', interests: ['Crochet', 'Textbooks'] };
    const id1 = await syncAccountWith(user, uid, answered);
    const id2 = await syncAccountWith(user, uid, { ...answered, first: 'Jas', free: { '4-15': 1 } });
    expect(id2).toBe(id1);
    expect((await user.from('profiles').select('display_name, ini').eq('id', id1)).data).toStrictEqual([{ display_name: 'Jas R.', ini: 'JR' }]);
    expect((await user.from('free_times').select('day, hour')).data).toStrictEqual([{ day: 4, hour: 15 }]);
    // Private fields reached the database (checked with the secret key, since the API cannot read them back).
    // An anonymous user has no verified email, so the trigger leaves cuny_email empty.
    const priv = await admin.from('profiles').select('cuny_email, college_verified, first_name, interests').eq('id', id1).single();
    expect(priv.data).toStrictEqual({ cuny_email: null, college_verified: false, first_name: 'Jas', interests: ['Crochet', 'Textbooks'] });
  });
});
