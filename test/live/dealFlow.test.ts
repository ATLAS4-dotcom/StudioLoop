// Live checks of the deal rules in the database (migration 20261208000000) against the dev project
// (npm run test:live). The server's deal_step() is called with the admin client, the way /api/deals/action
// does; the browser's own client is used to prove it can no longer change a deal or rate one.
// Three anonymous students: a seller and two buyers. Everything they create is deleted afterwards.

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

type Person = { client: SupabaseClient; uid: string; id: string };

describe.skipIf(!LIVE)('live: deal stages, reservation and expiry are enforced by the database', () => {
  let admin: SupabaseClient;
  let seller: Person, buyer: Person, rival: Person;
  const uids: string[] = [];

  async function person(first: string): Promise<Person> {
    const client = createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), OPTS);
    const uid = (await client.auth.signInAnonymously()).data.user!.id;
    uids.push(uid);
    const id = await syncAccountWith(client, uid, { ...initialState(), first });
    return { client, uid, id };
  }

  async function listing(kind: 'used' | 'diy' = 'used'): Promise<string> {
    const r = await admin.from('listings').insert({
      seller_id: seller.id, kind, title: 'Desk lamp', cat: 'Dorm stuff', price: 24, lo: 18, hi: 26, tile: '#E6ECEA', ic: 'lamp', suggested_offer: 20,
    }).select('id').single();
    expect(r.error).toBeNull();
    return r.data!.id as string;
  }

  async function offer(listingId: string, who: Person, amount = 20): Promise<string> {
    const r = await admin.from('deals').insert({ listing_id: listingId, buyer_id: who.id, seller_id: who.id, offer: amount, msg: 'Hi!' }).select('id, seller_id, stage, expires_at').single();
    expect(r.error).toBeNull();
    return r.data!.id as string;
  }

  const step = (deal: string, actor: Person, action: string, extra: { p_price?: number; p_stars?: number; p_tags?: string[]; p_code?: string } = {}) =>
    admin.rpc('deal_step', { p_deal: deal, p_actor: actor.id, p_action: action, ...extra });

  const stageOf = async (deal: string) => (await admin.from('deals').select('stage, ended, price, counter, rating').eq('id', deal).single()).data!;

  const handoffOf = async (deal: string) => (await admin.from('deals').select('handoff_at, handoff_tries').eq('id', deal).single()).data!;

  // The buyer's code, read the way the ticket reads it (the buyer's own client, through RLS).
  const codeOf = async (deal: string) => ((await buyer.client.from('deal_codes').select('code').eq('deal_id', deal).maybeSingle()).data?.code ?? null) as string | null;

  // A code that is not the right one.
  const wrong = (code: string) => String((Number(code) + 1) % 10000).padStart(4, '0');

  beforeAll(async () => {
    admin = createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('SUPABASE_SECRET_KEY'), OPTS);
    [seller, buyer, rival] = await Promise.all([person('Seller'), person('Buyer'), person('Rival')]);
  });

  afterAll(async () => {
    for (const uid of uids) await admin.auth.admin.deleteUser(uid);
  });

  it('an offer takes its seller from the listing, starts as sent and expires in 72 h', async () => {
    const l = await listing();
    const r = await admin.from('deals').select('seller_id, stage, expires_at').eq('id', await offer(l, buyer)).single();
    expect(r.data!.seller_id).toBe(seller.id); // the insert said the buyer; the guard corrected it
    expect(r.data!.stage).toBe('sent');
    const hours = (new Date(r.data!.expires_at as string).getTime() - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(71.9);
    expect(hours).toBeLessThanOrEqual(72);
  });

  it('refuses an offer on your own listing, a second open offer, and one outside the range', async () => {
    const l = await listing();
    expect((await admin.from('deals').insert({ listing_id: l, buyer_id: seller.id, seller_id: seller.id, offer: 20 })).error?.message).toMatch(/deal_own_listing/);
    await offer(l, buyer);
    expect((await admin.from('deals').insert({ listing_id: l, buyer_id: buyer.id, seller_id: seller.id, offer: 21 })).error?.code).toBe('23505');
    expect((await admin.from('deals').insert({ listing_id: l, buyer_id: rival.id, seller_id: seller.id, offer: 25 })).error?.message).toMatch(/deal_offer_out_of_range/);
  });

  it('a full deal: counter, accept the counter, book, rate (the rating is written with it)', async () => {
    const l = await listing();
    const d = await offer(l, buyer);
    expect((await step(d, buyer, 'counter', { p_price: 22 })).error?.message).toMatch(/deal_not_yours/); // only the seller counters
    expect((await step(d, seller, 'counter', { p_price: 25 })).error?.message).toMatch(/deal_counter_out_of_range/); // above the asking price
    expect((await step(d, seller, 'counter', { p_price: 20 })).error?.message).toMatch(/deal_counter_out_of_range/); // not above the offer
    expect((await step(d, seller, 'counter', { p_price: 22 })).error).toBeNull();
    expect((await step(d, seller, 'accept_counter')).error?.message).toMatch(/deal_not_yours/);
    expect((await step(d, buyer, 'rate', { p_stars: 5 })).error?.message).toMatch(/deal_bad/); // can't skip to done
    expect((await step(d, buyer, 'accept_counter')).error).toBeNull();
    expect(await stageOf(d)).toMatchObject({ stage: 'accepted', price: 22 });
    expect((await step(d, seller, 'confirm')).error?.message).toMatch(/deal_not_yours/);
    expect((await step(d, buyer, 'confirm')).error).toBeNull();
    expect((await admin.from('listings').select('status').eq('id', l).single()).data!.status).toBe('reserved');
    // The handoff: the buyer's code, entered by the seller, before any rating.
    expect((await step(d, buyer, 'rate', { p_stars: 4 })).error?.message).toMatch(/deal_no_handoff/);
    const code = await codeOf(d);
    expect(code).toMatch(/^[0-9]{4}$/);
    expect((await step(d, buyer, 'handoff', { p_code: code! })).error?.message).toMatch(/deal_not_yours/); // a real seller enters it
    expect((await step(d, seller, 'handoff', { p_code: wrong(code!) })).error).toBeNull(); // a wrong try is recorded, not refused
    expect(await handoffOf(d)).toMatchObject({ handoff_at: null, handoff_tries: 1 });
    expect((await step(d, seller, 'handoff', { p_code: code! })).error).toBeNull();
    expect((await handoffOf(d)).handoff_at).not.toBeNull();
    expect((await step(d, seller, 'handoff', { p_code: code! })).error?.message).toMatch(/deal_bad_transition/); // once
    expect((await step(d, buyer, 'rate', { p_stars: 4, p_tags: ['On time'] })).error).toBeNull();
    expect(await stageOf(d)).toMatchObject({ stage: 'done', rating: 4 });
    const rating = await admin.from('ratings').select('rater_id, ratee_id, stars, tags').eq('deal_id', d).single();
    expect(rating.data).toStrictEqual({ rater_id: buyer.id, ratee_id: seller.id, stars: 4, tags: ['On time'] });
    expect((await admin.from('listings').select('status').eq('id', l).single()).data!.status).toBe('sold');
    expect((await step(d, buyer, 'rate', { p_stars: 5 })).error).not.toBeNull(); // only once
  });

  it('only the buyer reads the handoff code; 5 wrong codes lock the handoff; no handoff before booking', async () => {
    const l = await listing();
    const d = await offer(l, buyer);
    expect((await step(d, seller, 'accept')).error).toBeNull();
    expect((await step(d, seller, 'handoff', { p_code: '0000' })).error?.message).toMatch(/deal_bad_transition/); // not booked yet
    expect(await codeOf(d)).toBeNull(); // no code before booking
    expect((await step(d, buyer, 'confirm')).error).toBeNull();
    const code = (await codeOf(d))!;
    expect(code).toMatch(/^[0-9]{4}$/);
    expect((await seller.client.from('deal_codes').select('code').eq('deal_id', d)).data).toStrictEqual([]);
    expect((await rival.client.from('deal_codes').select('code').eq('deal_id', d)).data).toStrictEqual([]);
    expect((await buyer.client.from('deal_codes').insert({ deal_id: d, code: '1234' })).error?.code).toBe('42501');
    expect((await buyer.client.from('deal_codes').update({ code: '1234' }).eq('deal_id', d)).error?.code).toBe('42501');
    // The browser can't write the handoff itself either.
    expect((await seller.client.from('deals').update({ handoff_at: new Date().toISOString() }).eq('id', d)).error?.code).toBe('42501');
    for (let i = 0; i < 5; i++) expect((await step(d, seller, 'handoff', { p_code: wrong(code) })).error).toBeNull();
    expect(await handoffOf(d)).toMatchObject({ handoff_at: null, handoff_tries: 5 });
    expect((await step(d, seller, 'handoff', { p_code: code })).error?.message).toMatch(/deal_code_locked/);
    expect((await step(d, buyer, 'rate', { p_stars: 5 })).error?.message).toMatch(/deal_no_handoff/);
  });

  it('chat after booking (v0.5.1): both sides read each other’s message, a held one only its sender, a third student none', async () => {
    const lst = await listing();
    const deal = await offer(lst, buyer);
    expect((await step(deal, seller, 'accept')).error).toBeNull();
    expect((await step(deal, buyer, 'confirm')).error).toBeNull();
    // The server writes chat messages with the service key, after Safety (src/server/dealActions.ts).
    const ins = await admin.from('messages').insert([
      { deal_id: deal, sender_id: buyer.id, body: 'Running 10 min late, sorry!', verdict: 'allow', source: 'regex', held: false, chat: true },
      { deal_id: deal, sender_id: seller.id, body: 'No problem, see you there.', verdict: 'allow', source: 'regex', held: false, chat: true },
      { deal_id: deal, sender_id: seller.id, body: 'held text', verdict: 'block', source: 'regex', held: true, chat: true },
    ]);
    expect(ins.error).toBeNull();
    const read = async (who: Person) => ((await who.client.from('messages').select('body, chat').eq('deal_id', deal).order('created_at')).data ?? []).map((m) => m.body as string);
    expect(await read(buyer)).toStrictEqual(['Running 10 min late, sorry!', 'No problem, see you there.']);
    expect((await read(seller)).sort()).toStrictEqual(['No problem, see you there.', 'Running 10 min late, sorry!', 'held text']);
    expect(await read(rival)).toStrictEqual([]);
    // The browser still can't write a message itself, chat or not.
    const direct = await buyer.client.from('messages').insert({ deal_id: deal, sender_id: buyer.id, body: 'x', verdict: 'allow', source: 'regex', chat: true });
    expect(direct.error).not.toBeNull();
  });

  it('decline (seller only) and cancel (either side, never after booking)', async () => {
    const l = await listing();
    const d1 = await offer(l, buyer);
    expect((await step(d1, buyer, 'decline')).error?.message).toMatch(/deal_not_yours/);
    expect((await step(d1, seller, 'decline')).error).toBeNull();
    expect(await stageOf(d1)).toMatchObject({ stage: 'declined', ended: null });
    expect((await step(d1, buyer, 'accept_counter')).error).not.toBeNull(); // declined is final
    const d2 = await offer(l, buyer); // a declined deal no longer blocks a new offer
    expect((await step(d2, seller, 'cancel')).error).toBeNull();
    expect(await stageOf(d2)).toMatchObject({ stage: 'cancelled', ended: 'seller' });
    const d3 = await offer(l, buyer);
    expect((await step(d3, seller, 'accept')).error).toBeNull();
    expect((await step(d3, buyer, 'cancel')).error).toBeNull();
    expect(await stageOf(d3)).toMatchObject({ stage: 'cancelled', ended: 'buyer' });
    const d4 = await offer(l, buyer);
    expect((await step(d4, seller, 'accept')).error).toBeNull();
    expect((await step(d4, buyer, 'confirm')).error).toBeNull();
    expect((await step(d4, buyer, 'cancel')).error?.message).toMatch(/deal_bad_transition/);
  });

  it('two buyers race to book: one wins, the other deal is cancelled as sold', async () => {
    const l = await listing();
    const a = await offer(l, buyer), b = await offer(l, rival);
    expect((await step(a, seller, 'accept')).error).toBeNull();
    expect((await step(b, seller, 'accept')).error).toBeNull();
    const [ra, rb] = await Promise.all([step(a, buyer, 'confirm'), step(b, rival, 'confirm')]);
    expect([ra.error, rb.error].filter((e) => e === null)).toHaveLength(1);
    const [sa, sb] = [await stageOf(a), await stageOf(b)];
    const stages = [sa.stage, sb.stage].sort();
    expect(stages).toStrictEqual(['booked', 'cancelled']);
    expect([sa, sb].find((s) => s.stage === 'cancelled')!.ended).toBe('sold');
    // The reserved listing takes no new offers.
    expect((await admin.from('deals').insert({ listing_id: l, buyer_id: buyer.id, seller_id: seller.id, offer: 22 })).error).not.toBeNull();
  });

  it('a handmade listing is not reserved by one booking', async () => {
    const l = await listing('diy');
    const a = await offer(l, buyer), b = await offer(l, rival);
    for (const [d, who] of [[a, buyer], [b, rival]] as const) {
      expect((await step(d, seller, 'accept')).error).toBeNull();
      expect((await step(d, who, 'confirm')).error).toBeNull();
    }
    expect((await admin.from('listings').select('status').eq('id', l).single()).data!.status).toBe('live');
  });

  it('an offer with no answer for 72 h expires and can no longer be accepted', async () => {
    const l = await listing();
    const d = await offer(l, buyer);
    expect((await admin.from('deals').update({ expires_at: new Date(Date.now() - 60_000).toISOString() }).eq('id', d)).error).toBeNull();
    expect((await step(d, seller, 'accept')).error?.message).toMatch(/deal_expired/);
    expect(((await admin.rpc('expire_deals')).data as number)).toBeGreaterThanOrEqual(1);
    expect(await stageOf(d)).toMatchObject({ stage: 'cancelled', ended: 'expired' });
  });

  it('the browser can read its deals but not change them, rate, or call the server functions', async () => {
    const l = await listing();
    const d = await offer(l, buyer);
    expect((await buyer.client.from('deals').select('id').eq('id', d)).data).toStrictEqual([{ id: d }]);
    expect((await rival.client.from('deals').select('id').eq('id', d)).data).toStrictEqual([]);
    const upd = await seller.client.from('deals').update({ stage: 'accepted', price: 20 }).eq('id', d);
    expect(upd.error?.code).toBe('42501');
    expect((await stageOf(d)).stage).toBe('sent');
    expect((await buyer.client.from('ratings').insert({ deal_id: d, rater_id: buyer.id, ratee_id: seller.id, stars: 5 })).error?.code).toBe('42501');
    expect((await buyer.client.rpc('deal_step', { p_deal: d, p_actor: seller.id, p_action: 'accept' })).error).not.toBeNull();
    expect((await buyer.client.rpc('expire_deals')).error).not.toBeNull();
    // The Manage screen writes 'live'; that must not lift a reservation.
    expect((await step(d, seller, 'accept')).error).toBeNull();
    expect((await step(d, buyer, 'confirm')).error).toBeNull();
    expect((await seller.client.from('listings').update({ status: 'live', price: 23 }).eq('id', l)).error).toBeNull();
    expect((await admin.from('listings').select('status').eq('id', l).single()).data!.status).toBe('reserved');
  });
});
