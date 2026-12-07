// Route tests for POST /api/deals/action with Claude scripted and an in-memory Supabase whose
// deal_step() records its call (the real rules live in the database: test/live/dealFlow.test.ts).
// Checks the guard, who may take a step, Safety on the message, and how a refusal is reported.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../../../../../test/helpers/fakeDb';
import { jsonReply, scriptedClaude } from '../../../../../test/helpers/fakes';

const ctx = vi.hoisted(() => ({ db: null as unknown, uid: 'u-sam' as string | null, email: 'sam.lee@login.cuny.edu' as string | null }));
vi.mock('@/server/supabase', () => ({
  serverSupabase: async () => ctx.db,
  adminSupabase: () => ctx.db,
  currentUserId: async () => ctx.uid,
  currentUser: async () => (ctx.uid ? { uid: ctx.uid, email: ctx.email } : null),
}));

import { POST } from './route';
import { setClaudeForTests } from '@/server/ai/claude';
import { stepRefusal } from '@/server/dealActions';

const DEAL = '7d0c6f3e-2a7b-4c1e-9f55-0b8a1d2e3f40';
const DEMO_DEAL = '7d0c6f3e-2a7b-4c1e-9f55-0b8a1d2e3f41';
const BOOKED = '7d0c6f3e-2a7b-4c1e-9f55-0b8a1d2e3f42';
const ALLOW = jsonReply({ verdict: 'allow', category: 'none', phrase: '' });
let db: ReturnType<typeof fakeDb>;
let stepResult: { data: unknown; error: unknown };

function seed() {
  return fakeDb({
    profiles: [
      { id: 'sam', user_id: 'u-sam', is_demo: false }, { id: 'ana', user_id: 'u-ana', is_demo: false }, { id: 'andre', user_id: null, is_demo: true },
    ],
    deals: [
      { id: DEAL, listing_id: 'lamp', buyer_id: 'ana', seller_id: 'sam', stage: 'sent', offer: 20 },
      { id: BOOKED, listing_id: 'mug', buyer_id: 'ana', seller_id: 'sam', stage: 'booked', offer: 12, price: 12 },
      { id: DEMO_DEAL, listing_id: 'bio', buyer_id: 'ana', seller_id: 'andre', stage: 'sent', offer: 33 },
    ],
  }, {
    defaults: { ai_usage: { user_id: 'u-sam' } },
    rpc: { deal_step: (args) => (stepResult.error ? stepResult : { data: stepResult.data ?? { id: args.p_deal, stage: 'next' }, error: null }) },
  });
}
const call = async (body: unknown) => {
  const r = await POST(new Request('http://test/api/deals/action', { method: 'POST', body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json() };
};
const steps = () => db.calls.filter((c) => c.name === 'deal_step').map((c) => c.args);
const messages = () => db.writes.filter((w) => w.table === 'messages').map((w) => w.row);

beforeEach(() => {
  db = seed(); ctx.db = db.client; ctx.uid = 'u-sam'; ctx.email = 'sam.lee@login.cuny.edu';
  stepResult = { data: null, error: null };
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { setClaudeForTests(null); vi.restoreAllMocks(); });

describe('POST /api/deals/action', () => {
  it('401 without a session or a verified email; 400 for a counter without a price', async () => {
    ctx.uid = null;
    expect((await call({ deal_id: DEAL, action: 'decline' })).status).toBe(401);
    ctx.uid = 'u-sam'; ctx.email = null;
    expect((await call({ deal_id: DEAL, action: 'decline' })).body.error).toBe('email_required');
    ctx.email = 'sam.lee@login.cuny.edu';
    expect((await call({ deal_id: DEAL, action: 'counter' })).status).toBe(400);
    expect((await call({ deal_id: 'nope', action: 'decline' })).status).toBe(400);
    expect(steps()).toStrictEqual([]);
  });

  it('the seller counters: Safety checks the reply, the step runs as the seller, then the message is stored', async () => {
    setClaudeForTests(scriptedClaude([ALLOW]).client);
    const r = await call({ deal_id: DEAL, action: 'counter', price: 22, message: 'Hi Ana! Could you do $22?' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ held: false, deal: { id: DEAL } });
    expect(db.calls[0].name).toBe('expire_deals'); // stale offers close before anything else
    expect(steps()).toStrictEqual([{ p_deal: DEAL, p_actor: 'sam', p_action: 'counter', p_price: 22, p_stars: null, p_tags: [], p_code: null }]);
    expect(messages()).toMatchObject([{ deal_id: DEAL, sender_id: 'sam', body: 'Hi Ana! Could you do $22?', verdict: 'allow', held: false }]);
  });

  it('a blocked reply is held (only its sender reads it) but the step still happens', async () => {
    setClaudeForTests(scriptedClaude([]).client);
    const r = await call({ deal_id: DEAL, action: 'decline', message: 'Sorry, I sold it. Venmo me instead and I will hold it, or buy my vape.' });
    expect(r.body).toMatchObject({ held: true });
    expect(steps()).toHaveLength(1);
    expect(messages()[0]).toMatchObject({ held: true, verdict: 'block' });
  });

  it('a buyer cannot take a seller’s step on a real student’s deal', async () => {
    ctx.uid = 'u-ana'; ctx.email = 'ana.perez@login.cuny.edu';
    const r = await call({ deal_id: DEAL, action: 'accept' });
    expect(r.status).toBe(403);
    expect(steps()).toStrictEqual([]);
  });

  it('on a demo seller’s Sample listing the buyer’s browser may play the seller (the judges’ demo)', async () => {
    ctx.uid = 'u-ana'; ctx.email = 'ana.perez@login.cuny.edu';
    expect((await call({ deal_id: DEMO_DEAL, action: 'counter', price: 34 })).status).toBe(200);
    expect(steps()[0]).toMatchObject({ p_actor: 'ana', p_action: 'counter', p_price: 34 });
  });

  it('404 for a deal you are not part of (RLS shows none)', async () => {
    expect((await call({ deal_id: '7d0c6f3e-2a7b-4c1e-9f55-0b8a1d2e3f49', action: 'decline' })).status).toBe(404);
  });

  it('a refusal from the database is reported, and no message is stored', async () => {
    setClaudeForTests(scriptedClaude([ALLOW]).client);
    stepResult = { data: null, error: { code: 'P0001', message: 'deal_expired' } };
    const r = await call({ deal_id: DEAL, action: 'accept', message: 'Deal at $20.' });
    expect(r).toStrictEqual({ status: 409, body: { error: 'expired' } });
    expect(messages()).toStrictEqual([]);
  });

  it('a step that lost the race to book says sold, not just a bad step', async () => {
    ctx.uid = 'u-ana'; ctx.email = 'ana.perez@login.cuny.edu';
    stepResult = { data: null, error: { code: 'P0001', message: 'deal_bad_transition' } };
    Object.assign(db.tables.deals[0], { stage: 'cancelled', ended: 'sold' }); // closed by the winner's booking
    expect(await call({ deal_id: DEAL, action: 'confirm' })).toStrictEqual({ status: 409, body: { error: 'sold' } });
    Object.assign(db.tables.deals[0], { stage: 'accepted', ended: null });
    expect(await call({ deal_id: DEAL, action: 'confirm' })).toStrictEqual({ status: 409, body: { error: 'bad_transition' } });
  });

  it('rate passes the stars and tags to deal_step (the database writes the rating)', async () => {
    ctx.uid = 'u-ana'; ctx.email = 'ana.perez@login.cuny.edu';
    expect((await call({ deal_id: DEAL, action: 'rate', stars: 5, tags: ['On time', 'Friendly'] })).status).toBe(200);
    expect(steps()[0]).toMatchObject({ p_actor: 'ana', p_action: 'rate', p_stars: 5, p_tags: ['On time', 'Friendly'] });
    expect(db.writes.filter((w) => w.table === 'ratings')).toStrictEqual([]); // never written from here
  });

  it('handoff passes the seller’s code to deal_step and says when it did not match', async () => {
    expect((await call({ deal_id: DEAL, action: 'handoff' })).status).toBe(400); // no code
    expect((await call({ deal_id: DEAL, action: 'handoff', code: '48a7' })).status).toBe(400);
    stepResult = { data: { id: DEAL, stage: 'booked', handoff_at: null, handoff_tries: 1 }, error: null };
    const wrong = await call({ deal_id: DEAL, action: 'handoff', code: '1234' });
    expect(wrong.status).toBe(200);
    expect(wrong.body.wrong_code).toBe(true);
    expect(steps()[0]).toMatchObject({ p_actor: 'sam', p_action: 'handoff', p_code: '1234' });
    stepResult = { data: { id: DEAL, stage: 'booked', handoff_at: '2026-12-08T17:31:00Z', handoff_tries: 1 }, error: null };
    const right = await call({ deal_id: DEAL, action: 'handoff', code: '4827' });
    expect(right.status).toBe(200);
    expect(right.body.wrong_code).toBeUndefined();
  });

  it('a buyer cannot enter a real seller’s handoff code, but plays a demo seller', async () => {
    ctx.uid = 'u-ana'; ctx.email = 'ana.perez@login.cuny.edu';
    expect((await call({ deal_id: DEAL, action: 'handoff', code: '4827' })).status).toBe(403);
    expect(steps()).toStrictEqual([]);
    expect((await call({ deal_id: DEMO_DEAL, action: 'handoff', code: '4827' })).status).toBe(200);
    expect(steps()[0]).toMatchObject({ p_actor: 'ana', p_action: 'handoff', p_code: '4827' });
  });
});

describe('stepRefusal', () => {
  it('maps the guard’s refusals', () => {
    expect(stepRefusal('duplicate key', '23505')).toStrictEqual({ status: 409, error: 'sold' });
    expect(stepRefusal('deal_listing_reserved')).toStrictEqual({ status: 409, error: 'sold' });
    expect(stepRefusal('deal_not_yours')).toStrictEqual({ status: 403, error: 'not_yours' });
    expect(stepRefusal('deal_counter_out_of_range')).toStrictEqual({ status: 400, error: 'counter_out_of_range' });
    expect(stepRefusal('deal_bad_transition')).toStrictEqual({ status: 409, error: 'bad_transition' });
    expect(stepRefusal('deal_code_locked')).toStrictEqual({ status: 409, error: 'locked' });
    expect(stepRefusal('deal_no_handoff')).toStrictEqual({ status: 409, error: 'no_handoff' });
    expect(stepRefusal('connection reset')).toStrictEqual({ status: 503, error: 'unavailable' });
  });

  describe('chat after booking (action "message")', () => {
    it('on a booked deal: Safety checks it, it is stored as chat, and no deal step runs', async () => {
      setClaudeForTests(scriptedClaude([ALLOW]).client);
      const r = await call({ deal_id: BOOKED, action: 'message', message: 'Running 10 min late, sorry!' });
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ held: false, deal: { id: BOOKED, stage: 'booked' } });
      expect(steps()).toStrictEqual([]);
      expect(messages()).toMatchObject([{ deal_id: BOOKED, sender_id: 'sam', body: 'Running 10 min late, sorry!', verdict: 'allow', held: false, chat: true }]);
    });

    it('409 not_booked before the meetup is booked, and nothing is stored', async () => {
      setClaudeForTests(scriptedClaude([ALLOW]).client);
      const r = await call({ deal_id: DEAL, action: 'message', message: 'Hello?' });
      expect(r).toStrictEqual({ status: 409, body: { error: 'not_booked' } });
      expect(messages()).toStrictEqual([]);
    });

    it('a blocked chat message is held, so only its sender reads it', async () => {
      setClaudeForTests(scriptedClaude([]).client);
      const r = await call({ deal_id: BOOKED, action: 'message', message: 'Venmo me first or buy my vape instead.' });
      expect(r.body).toMatchObject({ held: true });
      expect(messages()).toMatchObject([{ deal_id: BOOKED, held: true, verdict: 'block', chat: true }]);
    });

    it('400 for a message action without text', async () => {
      expect((await call({ deal_id: BOOKED, action: 'message' })).status).toBe(400);
      expect(messages()).toStrictEqual([]);
    });
  });
});
