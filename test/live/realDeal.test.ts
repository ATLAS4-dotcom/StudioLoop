// Live end-to-end check of B2 against the dev project (npm run test:live; skipped in npm test): real
// students, signed in with an emailed code, trade through the same server functions the routes call
// (createDeal for POST /api/deals, dealAction for POST /api/deals/action, listingSlots for GET
// /api/slots), each with that student's own signed-in client. Safety runs on its word list (aiOff), so
// no Claude call is made. Codes come from the admin API, so no email is sent. All users are deleted after.

import { existsSync } from 'node:fs';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { syncAccountWith } from '@/lib/account';
import { initialState } from '@/lib/state';
import { createDeal } from '@/server/deals';
import { dealAction } from '@/server/dealActions';
import { listingSlots } from '@/server/meetup';
import { assertDevTarget } from './target';

const LIVE = process.env.RUN_LIVE === '1';
if (LIVE && existsSync('.env.local')) process.loadEnvFile('.env.local');
if (LIVE) assertDevTarget(process.env.NEXT_PUBLIC_SUPABASE_URL);

const env = (k: string) => { const v = process.env[k]; if (!v) throw new Error('Missing env var ' + k); return v; };
const OPTS = { auth: { persistSession: false, autoRefreshToken: false } };
const tag = Date.now().toString(36);

type Student = { sb: SupabaseClient; uid: string; id: string; aiOff: true };
type Body = Record<string, unknown> & { error?: string };

describe.skipIf(!LIVE)('live: two students complete a real deal', () => {
  let admin: SupabaseClient;
  let sam: Student, ana: Student, kai: Student;
  const uids: string[] = [];

  // A real student: an email account, signed in with a code as the Verify screen does, then onboarded
  // with the same free hours (Tue 12:30, Wed 1:30), so every pair shares meetup slots.
  async function student(name: string, last: string): Promise<Student> {
    const email = 'claude.check' + tag + name.toLowerCase() + '@login.cuny.edu';
    const created = await admin.auth.admin.createUser({ email, email_confirm: true });
    expect(created.error).toBeNull();
    uids.push(created.data.user!.id);
    const sb = createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), OPTS);
    const link = await admin.auth.admin.generateLink({ type: 'magiclink', email });
    expect(link.error).toBeNull();
    const signed = await sb.auth.verifyOtp({ email, token: link.data.properties!.email_otp, type: 'email' });
    expect(signed.error).toBeNull();
    const uid = signed.data.user!.id;
    const id = await syncAccountWith(sb, uid, { ...initialState(), first: name, last, major: 'Biology (BIO)', free: { '1-12': 1, '2-13': 1 } });
    return { sb, uid, id, aiOff: true };
  }

  // A listing of Sam's. Publishing has its own tests; this inserts it the way /api/listings ends.
  async function samSells(kind: 'book' | 'used' = 'book'): Promise<string> {
    const r = await admin.from('listings').insert({
      seller_id: sam.id, kind, title: kind === 'book' ? 'Campbell Biology 12th ed' : 'Desk lamp', cat: kind === 'book' ? 'BIO 210' : 'Dorm stuff',
      course: kind === 'book' ? 'BIO 210' : null, price: 30, lo: 24, hi: 34, tile: '#E6ECEA', ic: kind === 'book' ? 'book' : 'lamp', suggested_offer: 26,
    }).select('id').single();
    expect(r.error).toBeNull();
    return r.data!.id as string;
  }

  const read = async (r: Response) => ({ status: r.status, body: (await r.json()) as Body });

  async function offer(who: Student, listingId: string, amount = 26): Promise<{ status: number; body: Body }> {
    const slots = await read(await listingSlots(who.sb, admin, who.uid, listingId));
    const key = slots.status === 200 ? ((slots.body.slots as { key: string }[])[0]?.key ?? null) : null;
    return read(await createDeal(who, { listing_id: listingId, offer: amount, message: 'Hi Sam! Would you take $' + amount + '?', slot: 0, slot_key: key }));
  }

  const step = async (who: Student, deal_id: string, action: string, extra: { price?: number; message?: string; stars?: number; tags?: string[]; code?: string } = {}) =>
    read(await dealAction(who, { deal_id, action, ...extra } as Parameters<typeof dealAction>[1]));

  const dealRow = async (id: string) => (await admin.from('deals').select('stage, ended, price, counter, rating, slot_key, meet_on').eq('id', id).single()).data!;
  const listingStatus = async (id: string) => (await admin.from('listings').select('status').eq('id', id).single()).data!.status;

  beforeAll(async () => {
    admin = createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('SUPABASE_SECRET_KEY'), OPTS);
    sam = await student('Sam', 'Lee');
    ana = await student('Ana', 'Perez');
    kai = await student('Kai', 'Chen');
  }, 60_000);

  afterAll(async () => {
    // Deleting a user cascades to the profile, listings, deals, messages and ratings.
    for (const uid of uids) await admin.auth.admin.deleteUser(uid);
  });

  // About 15 round trips to the dev project (more since the handoff step), so close to vitest's 5 s default.
  it('full deal: offer with a real slot → counter → accept → confirm → rate; the listing is sold', { timeout: 20_000 }, async () => {
    const book = await samSells();
    const sent = await offer(ana, book);
    expect(sent.status).toBe(200);
    const dealId = sent.body.deal_id as string;
    const stored = await dealRow(dealId);
    expect(stored.stage).toBe('sent');
    expect(stored.slot_key).toBe('1-12');
    expect(stored.meet_on).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // Sam sees the offer in his own (RLS) view of deals, as Loopy's seller rows do.
    const mine = await sam.sb.from('deals').select('id, stage, offer').eq('seller_id', sam.id);
    expect(mine.data).toContainEqual({ id: dealId, stage: 'sent', offer: 26 });

    // Steps that aren't yours are refused.
    expect((await step(ana, dealId, 'counter', { price: 28 })).status).toBe(403);
    expect((await step(sam, dealId, 'counter', { price: 31 })).body.error).toBe('counter_out_of_range');

    expect((await step(sam, dealId, 'counter', { price: 28, message: 'Hi Ana! Could you do $28?' })).status).toBe(200);
    expect((await dealRow(dealId))).toMatchObject({ stage: 'counter', counter: 28 });
    expect((await step(sam, dealId, 'accept_counter')).status).toBe(403);
    expect((await step(ana, dealId, 'accept_counter')).status).toBe(200);
    expect((await dealRow(dealId))).toMatchObject({ stage: 'accepted', price: 28 });

    // The browser can't skip ahead: no update grant on deals, and the seller can't confirm for the buyer.
    expect((await ana.sb.from('deals').update({ stage: 'done' }).eq('id', dealId)).error?.code).toBe('42501');
    expect((await step(sam, dealId, 'confirm')).status).toBe(403);

    expect((await step(ana, dealId, 'confirm')).status).toBe(200);
    expect((await dealRow(dealId)).stage).toBe('booked');
    expect(await listingStatus(book)).toBe('reserved');
    expect((await step(ana, dealId, 'cancel')).body.error).toBe('bad_transition'); // too late once booked

    // The handoff: Sam enters the code from Ana's ticket; a rating before it is refused.
    expect((await step(ana, dealId, 'rate', { stars: 5 })).body.error).toBe('no_handoff');
    const code = (await ana.sb.from('deal_codes').select('code').eq('deal_id', dealId).single()).data!.code as string;
    expect((await sam.sb.from('deal_codes').select('code').eq('deal_id', dealId)).data).toStrictEqual([]);
    expect((await step(ana, dealId, 'handoff', { code })).status).toBe(403);
    const miss = await step(sam, dealId, 'handoff', { code: String((Number(code) + 1) % 10000).padStart(4, '0') });
    expect(miss.status).toBe(200);
    expect(miss.body.wrong_code).toBe(true);
    expect((await step(sam, dealId, 'handoff', { code })).body.wrong_code).toBeUndefined();
    expect((await step(ana, dealId, 'rate', { stars: 5, tags: ['On time', 'Friendly'] })).status).toBe(200);
    expect((await dealRow(dealId))).toMatchObject({ stage: 'done', price: 28, rating: 5 });
    expect(await listingStatus(book)).toBe('sold');
    const ratings = await admin.from('ratings').select('rater_id, ratee_id, stars').eq('deal_id', dealId);
    expect(ratings.data).toStrictEqual([{ rater_id: ana.id, ratee_id: sam.id, stars: 5 }]);

    // Both messages reached the deal; each side reads them through RLS.
    const msgs = await sam.sb.from('messages').select('sender_id, body').eq('deal_id', dealId).order('created_at');
    expect(msgs.data).toStrictEqual([
      { sender_id: ana.id, body: 'Hi Sam! Would you take $26?' },
      { sender_id: sam.id, body: 'Hi Ana! Could you do $28?' },
    ]);
  });

  it('decline: the seller says no, and the buyer sees it closed', async () => {
    const lamp = await samSells('used');
    expect((await offer(ana, lamp, 24)).status).toBe(200);
    const id = (await ana.sb.from('deals').select('id').eq('listing_id', lamp).single()).data!.id;
    expect((await step(sam, id, 'decline', { message: 'Thanks, Ana, but I can’t take this offer.' })).status).toBe(200);
    expect((await ana.sb.from('deals').select('stage').eq('id', id).single()).data!.stage).toBe('declined');
    expect((await step(sam, id, 'accept')).body.error).toBe('bad_transition');
  });

  it('cancel: the buyer withdraws before booking; a new offer may follow', async () => {
    const lamp = await samSells('used');
    expect((await offer(kai, lamp)).status).toBe(200);
    const id = (await kai.sb.from('deals').select('id').eq('listing_id', lamp).single()).data!.id;
    expect((await offer(kai, lamp, 27)).body.error).toBe('deal_open'); // one open offer per buyer
    expect((await step(kai, id, 'cancel')).status).toBe(200);
    expect(await dealRow(id)).toMatchObject({ stage: 'cancelled', ended: 'buyer' });
    expect((await offer(kai, lamp, 27)).status).toBe(200);
  });

  it('expiry: an offer left 72 h closes, and a late answer is refused', async () => {
    const lamp = await samSells('used');
    expect((await offer(ana, lamp)).status).toBe(200);
    const id = (await ana.sb.from('deals').select('id').eq('listing_id', lamp).single()).data!.id;
    expect((await admin.from('deals').update({ expires_at: new Date(Date.now() - 60_000).toISOString() }).eq('id', id)).error).toBeNull();
    const late = await step(sam, id, 'accept');
    expect(late.status).toBe(409);
    expect(await dealRow(id)).toMatchObject({ stage: 'cancelled', ended: 'expired' });
  });

  it('two buyers race to book one item: exactly one wins, the other is cancelled as sold', async () => {
    const book = await samSells();
    expect((await offer(ana, book)).status).toBe(200);
    expect((await offer(kai, book, 27)).status).toBe(200);
    const deals = (await sam.sb.from('deals').select('id, buyer_id').eq('listing_id', book)).data!;
    const anaDeal = deals.find((d) => d.buyer_id === ana.id)!.id, kaiDeal = deals.find((d) => d.buyer_id === kai.id)!.id;
    expect((await step(sam, anaDeal, 'accept')).status).toBe(200);
    expect((await step(sam, kaiDeal, 'accept')).status).toBe(200);

    const [a, k] = await Promise.all([step(ana, anaDeal, 'confirm'), step(kai, kaiDeal, 'confirm')]);
    expect([a.status, k.status].sort()).toStrictEqual([200, 409]);
    const loser = a.status === 200 ? kaiDeal : anaDeal;
    expect((a.status === 200 ? k : a).body.error).toBe('sold');
    expect(await dealRow(loser)).toMatchObject({ stage: 'cancelled', ended: 'sold' });
    expect(await listingStatus(book)).toBe('reserved');
    // A reserved item takes no new offers.
    const late = await student('Lia', 'Park');
    expect((await offer(late, book)).body.error).toBe('sold');
  });

  it('an offer on your own listing is refused', async () => {
    const lamp = await samSells('used');
    const own = await read(await createDeal(sam, { listing_id: lamp, offer: 26, message: 'Hi!', slot: 0, slot_key: null }));
    expect(own).toStrictEqual({ status: 409, body: { error: 'own_listing' } });
  });
});
