// Route tests for POST /api/deals with Claude scripted through the SDK's fetch and an in-memory
// Supabase. Checks the guard, the Safety gate (held messages), the server-computed meetup slots,
// the offer bounds and that a deal is created or updated, never duplicated.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../../../../test/helpers/fakeDb';
import { httpError, jsonReply, scriptedClaude } from '../../../../test/helpers/fakes';

const ctx = vi.hoisted(() => ({ db: null as unknown, uid: 'u1' as string | null, email: 'ana.perez@login.cuny.edu' as string | null }));
vi.mock('@/server/supabase', () => ({
  serverSupabase: async () => ctx.db,
  adminSupabase: () => ctx.db,
  currentUserId: async () => ctx.uid,
  currentUser: async () => (ctx.uid ? { uid: ctx.uid, email: ctx.email } : null),
}));

import { POST } from './route';
import { setClaudeForTests } from '@/server/ai/claude';

const ALLOW = jsonReply({ verdict: 'allow', category: 'none', phrase: '' });
const MSG = 'Hi Andre! I need this for BIO 210 this spring. Would you take $33? I’m free Mon, Dec 7 at 12:30 PM.';
let db: ReturnType<typeof fakeDb>;

function seed() {
  return fakeDb({
    profiles: [{ id: 'buyer', user_id: 'u1' }, { id: 'andre', user_id: null }],
    listings: [{ id: 'bio', seller_id: 'andre', price: 35, lo: 30, status: 'live' }, { id: 'mine', seller_id: 'buyer', price: 20, lo: 15, status: 'live' }],
    free_times: [
      { profile_id: 'buyer', day: 1, hour: 12 }, { profile_id: 'buyer', day: 2, hour: 13 },
      { profile_id: 'andre', day: 1, hour: 12 }, { profile_id: 'andre', day: 2, hour: 12 }, { profile_id: 'andre', day: 2, hour: 13 },
    ],
    campus_spots: [{ name: 'Library entrance, 2nd floor' }, { name: 'Fiterman Hall lobby' }],
  }, {
    defaults: { ai_usage: { user_id: 'u1' } },
    // The database's one-open-deal-per-buyer index (migration 20261208000000).
    unique: { deals: (r, x) => r.listing_id === x.listing_id && r.buyer_id === x.buyer_id && ['sent', 'counter', 'accepted', 'booked'].includes(x.stage as string) },
  });
}
const call = async (body: unknown) => {
  const r = await POST(new Request('http://test/api/deals', { method: 'POST', body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json() };
};
const rows = (t: string) => db.writes.filter((w) => w.table === t).map((w) => w.row);

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-05T15:00:00Z')); db = seed(); ctx.db = db.client; ctx.uid = 'u1'; ctx.email = 'ana.perez@login.cuny.edu'; vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { setClaudeForTests(null); vi.restoreAllMocks(); vi.useRealTimers(); });

describe('POST /api/deals', () => {
  it('401 without a session; nothing written', async () => {
    ctx.uid = null;
    expect((await call({ listing_id: 'bio', offer: 33, message: MSG })).status).toBe(401);
    expect(db.writes).toHaveLength(0);
  });

  it('401 email_required for an anonymous or unverified session, before any Claude call; nothing written', async () => {
    const claude = scriptedClaude([]);
    setClaudeForTests(claude.client);
    ctx.email = null;
    const r = await call({ listing_id: 'bio', offer: 33, message: MSG });
    expect(r.status).toBe(401);
    expect(r.body).toStrictEqual({ error: 'email_required' });
    expect(db.writes).toHaveLength(0);
    expect(claude.requests).toHaveLength(0);
  });

  it('a clean message: the deal and message are stored, with meetup slots computed on the server', async () => {
    setClaudeForTests(scriptedClaude([ALLOW]).client);
    const r = await call({ listing_id: 'bio', offer: 33, message: MSG, slot: 0 });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ held: false, verdict: 'allow', source: 'claude' });
    expect(r.body.slots).toStrictEqual([
      { key: '1-12', when: 'Tue, Dec 8 · 12:30 PM', where: 'Library entrance, 2nd floor' },
      { key: '2-13', when: 'Wed, Dec 9 · 1:30 PM', where: 'Fiterman Hall lobby' },
    ]);
    expect(rows('deals')[0]).toMatchObject({ listing_id: 'bio', buyer_id: 'buyer', seller_id: 'andre', stage: 'sent', offer: 33, msg: MSG });
    expect(rows('messages')[0]).toMatchObject({ sender_id: 'buyer', body: MSG, verdict: 'allow', source: 'claude', held: false });
  });

  it('stores the chosen slot by key with its real date, and refuses a slot the calendars don’t share', async () => {
    setClaudeForTests(scriptedClaude([ALLOW, ALLOW]).client);
    const r = await call({ listing_id: 'bio', offer: 33, message: MSG, slot: 0, slot_key: '2-13' });
    expect(r.status).toBe(200);
    expect(rows('deals')[0]).toMatchObject({ slot: 1, slot_key: '2-13', meet_on: '2026-12-09' });
    db.tables.deals = [];
    const bad = await call({ listing_id: 'bio', offer: 33, message: MSG, slot_key: '4-15' });
    expect(bad.status).toBe(409);
    expect(bad.body.error).toBe('slot_unavailable');
  });

  it('a scam message is held: the seller gets the offer without it', async () => {
    setClaudeForTests(scriptedClaude([jsonReply({ verdict: 'block', category: 'scam', phrase: 'gift card' })]).client);
    const r = await call({ listing_id: 'bio', offer: 33, message: 'Pay me with a gift card first and I will hold it.' });
    expect(r.body).toMatchObject({ held: true, verdict: 'block', category: 'scam', source: 'claude' });
    expect(rows('deals')[0].msg).toBeNull();
    expect(rows('messages')[0]).toMatchObject({ held: true, verdict: 'block', category: 'scam' });
  });

  it('a BANNED word is held without a Claude call', async () => {
    const c = scriptedClaude([]);
    setClaudeForTests(c.client);
    const r = await call({ listing_id: 'bio', offer: 33, message: 'Want some weed with it?' });
    expect(r.body).toMatchObject({ held: true, source: 'regex', category: 'prohibited_item' });
    expect(c.requests).toHaveLength(0);
  });

  it('when Claude is down the message goes through on the BANNED list alone (prototype behaviour)', async () => {
    setClaudeForTests(scriptedClaude([httpError(500)]).client);
    const r = await call({ listing_id: 'bio', offer: 33, message: MSG });
    expect(r.body).toMatchObject({ held: false, verdict: 'allow', source: 'fallback' });
    expect(rows('messages')[0]).toMatchObject({ source: 'fallback', held: false });
  });

  it('a second offer while the first is still open is refused (one open deal per buyer per listing)', async () => {
    setClaudeForTests(scriptedClaude([ALLOW, ALLOW]).client);
    expect((await call({ listing_id: 'bio', offer: 33, message: MSG })).status).toBe(200);
    const again = await call({ listing_id: 'bio', offer: 34, message: MSG });
    expect(again.status).toBe(409);
    expect(again.body.error).toBe('deal_open');
    expect(db.tables.deals).toHaveLength(1);
    expect(db.tables.deals[0].offer).toBe(33);
    expect(db.calls.map((c) => c.name)).toContain('expire_deals'); // stale offers are closed before the check
  });

  it('no offer on a listing reserved by another student’s booking', async () => {
    setClaudeForTests(scriptedClaude([]).client);
    db.tables.listings.find((l) => l.id === 'bio')!.status = 'reserved';
    expect((await call({ listing_id: 'bio', offer: 33, message: MSG })).body.error).toBe('sold');
  });

  it('rejects offers outside the buy sheet’s range, your own listing, and unknown or in-review listings', async () => {
    setClaudeForTests(scriptedClaude([]).client);
    expect((await call({ listing_id: 'bio', offer: 27, message: MSG })).body.error).toBe('offer_out_of_range');
    expect((await call({ listing_id: 'bio', offer: 36, message: MSG })).body.error).toBe('offer_out_of_range');
    expect((await call({ listing_id: 'mine', offer: 18, message: MSG })).body.error).toBe('own_listing');
    expect((await call({ listing_id: 'nope', offer: 18, message: MSG })).status).toBe(404);
    db.tables.listings.push({ id: 'held', seller_id: 'andre', price: 20, lo: 15, status: 'live', in_review: true });
    expect((await call({ listing_id: 'held', offer: 18, message: MSG })).status).toBe(404);
    expect((await call({ listing_id: 'bio', offer: 33, message: '   ' })).status).toBe(400);
    expect(rows('deals')).toHaveLength(0);
  });

  it('409 before onboarding has created a profile', async () => {
    db.tables.profiles = [];
    expect((await call({ listing_id: 'bio', offer: 33, message: MSG })).body.error).toBe('no_profile');
  });

  it('over the global daily AI cap the offer is still stored, with the BANNED list as its Safety', async () => {
    db.tables.ai_usage = Array.from({ length: 5001 }, () => ({ user_id: 'someone', route: 'safety' }));
    const { client, requests } = scriptedClaude([]);
    setClaudeForTests(client);
    const r = await call({ listing_id: 'bio', offer: 33, message: MSG });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ held: false, source: 'fallback' });
    expect(requests).toHaveLength(0);
    // Private 1:1 messages keep the word-list fallback: delivered, unlike a listing, which is held.
    expect(rows('deals')[0]).toMatchObject({ msg: MSG });
    expect(rows('messages')[0]).toMatchObject({ held: false, source: 'fallback' });
  });
});
