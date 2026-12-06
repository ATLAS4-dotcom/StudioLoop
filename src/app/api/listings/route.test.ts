// Route tests for POST /api/listings with Claude scripted through the SDK's fetch and an in-memory
// Supabase. Checks the guard, that Safety runs before anything is stored, the review hold, that the
// seller comes from the session, that a listing needs a photo, and that only your own photos are linked.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../../../../test/helpers/fakeDb';
import { hang, httpError, jsonReply, scriptedClaude } from '../../../../test/helpers/fakes';

const ctx = vi.hoisted(() => ({ db: null as unknown, uid: 'u1' as string | null, email: 'ana.perez@login.cuny.edu' as string | null }));
vi.mock('@/server/supabase', () => ({
  serverSupabase: async () => ctx.db,
  adminSupabase: () => ctx.db,
  currentUserId: async () => ctx.uid,
  currentUser: async () => (ctx.uid ? { uid: ctx.uid, email: ctx.email } : null),
}));

import { POST } from './route';
import { setClaudeForTests } from '@/server/ai/claude';
import { DEADLINE_MS } from '@/server/ai/guard';

const verdict = (v: string, category: string, phrase = '') => jsonReply({ verdict: v, category, phrase });
const LISTING = {
  kind: 'book', title: 'Biology: Concepts and Connections, 6th ed.', descr: 'Some highlighting.', price: 32, lo: 28, hi: 38,
  cat: 'BIO 210', tile: '#DCE8FF', ic: 'book', mto: false, paths: ['u1/a.jpg', 'u2/b.jpg', 'u1/../u2/c.jpg'],
};
let db: ReturnType<typeof fakeDb>;

beforeEach(() => {
  db = fakeDb({
    profiles: [{ id: 'me', user_id: 'u1' }],
    listing_photos: [{ path: 'u1/a.jpg', owner: 'u1', listing_id: null }, { path: 'u2/b.jpg', owner: 'u2', listing_id: null }],
  }, { defaults: { ai_usage: { user_id: 'u1' } } });
  ctx.db = db.client; ctx.uid = 'u1'; ctx.email = 'ana.perez@login.cuny.edu';
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { setClaudeForTests(null); vi.restoreAllMocks(); });

// Each post comes with its own fresh upload: u1/a.jpg is unclaimed again before every call.
const call = async (body: unknown, opts: { freshPhoto?: boolean } = { freshPhoto: true }) => {
  if (opts.freshPhoto) for (const p of db.tables.listing_photos) if (p.path === 'u1/a.jpg') p.listing_id = null;
  const r = await POST(new Request('http://test/api/listings', { method: 'POST', body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json() };
};
const listings = () => db.writes.filter((w) => w.table === 'listings').map((w) => w.row);
const reviews = () => db.writes.filter((w) => w.table === 'listing_reviews').map((w) => w.row);

describe('POST /api/listings', () => {
  it('401 without a session; nothing written', async () => {
    ctx.uid = null;
    expect((await call(LISTING)).status).toBe(401);
    expect(db.writes).toHaveLength(0);
  });

  it('401 email_required for an anonymous or unverified session, before any Claude call; nothing written', async () => {
    const claude = scriptedClaude([]);
    setClaudeForTests(claude.client);
    ctx.email = null;
    const r = await call(LISTING);
    expect(r.status).toBe(401);
    expect(r.body).toStrictEqual({ error: 'email_required' });
    expect(db.writes).toHaveLength(0);
    expect(claude.requests).toHaveLength(0);
  });

  it('400 bad_price with the rule as its message for a price that isn’t whole dollars from $1 to $500; nothing written', async () => {
    for (const price of [0, 501, 12.5, -1]) {
      expect(await call({ ...LISTING, price })).toStrictEqual({ status: 400, body: { error: 'bad_price', message: 'Enter a whole-dollar price from $1 to $500.' } });
    }
    expect((await call({ ...LISTING, price: '20' })).body.error).toBe('bad_price');
    expect(listings()).toHaveLength(0);
  });

  it('accepts any whole-dollar price from $1 to $500, inside the fair range or not', async () => {
    setClaudeForTests(scriptedClaude([verdict('allow', 'none'), verdict('allow', 'none')]).client);
    expect((await call({ ...LISTING, price: 1 })).status).toBe(200);
    expect((await call({ ...LISTING, price: 500 })).status).toBe(200);
    expect(listings().map((l) => l.price)).toStrictEqual([1, 500]);
  });

  it('400 for a malformed body (bad range, unknown icon)', async () => {
    expect((await call({ ...LISTING, lo: 40, hi: 30 })).status).toBe(400);
    expect((await call({ ...LISTING, ic: 'skull' })).status).toBe(400);
  });

  it('a clean listing goes live as yours, with its course, and links only your own photos', async () => {
    setClaudeForTests(scriptedClaude([verdict('allow', 'none')]).client);
    const r = await call({ ...LISTING, seller_id: 'someone-else' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ in_review: false, verdict: 'allow', source: 'claude' });
    expect(listings()).toHaveLength(1);
    expect(listings()[0]).toMatchObject({ seller_id: 'me', course: 'BIO 210', tags: ['Textbooks'], status: 'live', in_review: false, suggested_offer: 32 });
    expect(db.tables.listing_photos).toStrictEqual([
      { path: 'u1/a.jpg', owner: 'u1', listing_id: r.body.id },
      { path: 'u2/b.jpg', owner: 'u2', listing_id: null },
    ]);
    expect(reviews()).toStrictEqual([]); // nothing for the moderator
  });

  it('a review (or a block for another reason) is published but waits out of Discover', async () => {
    setClaudeForTests(scriptedClaude([verdict('review', 'off_campus', 'my apartment'), verdict('block', 'scam', 'deposit')]).client);
    expect((await call({ ...LISTING, descr: 'Pick it up at my apartment.' })).body).toMatchObject({ in_review: true, verdict: 'review' });
    expect((await call({ ...LISTING, descr: 'Send a deposit first.' })).body).toMatchObject({ in_review: true, verdict: 'block', category: 'scam' });
    expect(listings().map((l) => l.in_review)).toStrictEqual([true, true]);
    // The moderator's log says why each was held (scripts/moderate.mts lists it).
    const ids = listings().map((l) => l.id);
    expect(reviews()).toMatchObject([
      { listing_id: ids[0], seller_id: 'me', title: LISTING.title, verdict: 'review', category: 'off_campus', source: 'claude' },
      { listing_id: ids[1], seller_id: 'me', title: LISTING.title, verdict: 'block', category: 'scam', source: 'claude' },
    ]);
  });

  it('a held listing stays published and held when its log row can’t be written', async () => {
    setClaudeForTests(scriptedClaude([verdict('review', 'off_campus', 'my apartment')]).client);
    ctx.db = fakeDb(db.tables, { fail: ['listing_reviews'], defaults: { ai_usage: { user_id: 'u1' } } }).client;
    const r = await call({ ...LISTING, descr: 'Pick it up at my apartment.' });
    expect(r).toMatchObject({ status: 200, body: { in_review: true } });
    expect(db.tables.listings).toMatchObject([{ in_review: true, status: 'live' }]);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('could not log the review'));
  });

  it('refuses what can’t be sold, before storing anything', async () => {
    setClaudeForTests(scriptedClaude([verdict('review', 'prohibited_item', 'brass knuckles')]).client);
    const r = await call({ ...LISTING, kind: 'used', title: 'Novelty brass knuckles keychain', cat: 'Gifts', ic: 'gem' });
    expect(r).toStrictEqual({ status: 422, body: { error: 'blocked', phrase: 'brass knuckles' } });
    const regex = await call({ ...LISTING, title: 'Crochet hat + vape pen case' });
    expect(regex.status).toBe(422);
    expect(listings()).toHaveLength(0);
  });

  it('422 no_photo without an uploaded photo of yours, before any Claude call; nothing written', async () => {
    const claude = scriptedClaude([]);
    setClaudeForTests(claude.client);
    // No paths at all; only someone else's photo or a path escaping your folder; your photo already used by another listing.
    expect(await call({ ...LISTING, paths: [] })).toStrictEqual({ status: 422, body: { error: 'no_photo' } });
    expect(await call({ ...LISTING, paths: ['u2/b.jpg', 'u1/../u2/b.jpg'] })).toStrictEqual({ status: 422, body: { error: 'no_photo' } });
    db.tables.listing_photos[0].listing_id = 'older-listing';
    expect(await call({ ...LISTING, paths: ['u1/a.jpg'] }, { freshPhoto: false })).toStrictEqual({ status: 422, body: { error: 'no_photo' } });
    expect(db.writes.filter((w) => w.table !== 'ai_usage')).toHaveLength(0);
    expect(claude.requests).toHaveLength(0);
  });

  it('one photo is enough, and only the photos sent are linked', async () => {
    setClaudeForTests(scriptedClaude([verdict('allow', 'none')]).client);
    db.tables.listing_photos.push({ path: 'u1/old.jpg', owner: 'u1', listing_id: null });
    const r = await call({ ...LISTING, paths: ['u1/a.jpg'] });
    expect(r.status).toBe(200);
    expect(db.tables.listing_photos.map((p) => [p.path, p.listing_id])).toStrictEqual([['u1/a.jpg', r.body.id], ['u2/b.jpg', null], ['u1/old.jpg', null]]);
  });

  it('409 before onboarding has created a profile', async () => {
    db.tables.profiles = [];
    expect((await call(LISTING)).body.error).toBe('no_profile');
  });

  it('stores the fair range the server computes, not the one the browser sent', async () => {
    setClaudeForTests(scriptedClaude([verdict('allow', 'none'), verdict('allow', 'none')]).client);
    // Comparable copies decide: their middle half ($30, $32, $34, $36 → $32–$35), whatever the request says.
    db.tables.listings = [30, 32, 34, 36].map((price, i) => ({ id: 'c' + i, kind: 'book', course: 'BIO 210', price }));
    db.tables.books = [{ course: 'BIO 210', store_price: 142 }];
    await call({ ...LISTING, price: 90, lo: 85, hi: 120 });
    expect(listings()[0]).toMatchObject({ price: 90, lo: 32, hi: 35 });
    // Without enough comps the browser's range is only the estimate, and a used textbook stays under the bookstore price.
    db.tables.listings = [];
    await call({ ...LISTING, cat: 'BIO 210', price: 90, lo: 85, hi: 160 });
    expect(listings()[1]).toMatchObject({ lo: 85, hi: 141 });
  });

  it('counts against its own “listings” budget, not Safety’s typing checks', async () => {
    setClaudeForTests(scriptedClaude([verdict('allow', 'none')]).client);
    await call(LISTING);
    expect(db.writes.filter((w) => w.table === 'ai_usage').map((w) => w.row)).toMatchObject([{ user_id: 'u1', route: 'listings' }]);
  });

  it('over the global daily AI cap it saves the listing but holds it for review (no Claude call)', async () => {
    db.tables.ai_usage = Array.from({ length: 5001 }, () => ({ user_id: 'someone', route: 'safety' }));
    const { client, requests } = scriptedClaude([]);
    setClaudeForTests(client);
    const r = await call(LISTING);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ in_review: true, verdict: 'allow', source: 'fallback' });
    expect(listings()[0]).toMatchObject({ in_review: true, status: 'live' });
    expect(reviews()).toMatchObject([{ verdict: 'allow', source: 'fallback' }]);
    expect(requests).toHaveLength(0);
    expect((await call({ ...LISTING, title: 'Crochet hat + vape pen case' })).status).toBe(422);
  });

  it('fails closed when Claude is down or too slow: saved, but held out of Discover', async () => {
    setClaudeForTests(scriptedClaude([httpError(500), httpError(500)]).client);
    expect((await call(LISTING)).body).toMatchObject({ in_review: true, source: 'fallback' });
    const saved = DEADLINE_MS.listings;
    DEADLINE_MS.listings = 50;
    try {
      setClaudeForTests(scriptedClaude([hang]).client);
      expect((await call(LISTING)).body).toMatchObject({ in_review: true, source: 'fallback' });
    } finally {
      DEADLINE_MS.listings = saved;
    }
    expect(listings().map((l) => l.in_review)).toStrictEqual([true, true]);
  });
});
