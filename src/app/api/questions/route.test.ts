// Route tests for POST /api/questions (v0.5) with Claude scripted and an in-memory Supabase.
// Checks the guard (verified email, rate limit), Safety on every message (held ones stored as held),
// that the user's text reaches Claude only as tagged data, one thread per listing and asker, and
// who may write in a thread. RLS itself is checked live (test/live/questions.test.ts).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../../../../test/helpers/fakeDb';
import { jsonReply, scriptedClaude } from '../../../../test/helpers/fakes';

const ctx = vi.hoisted(() => ({ db: null as unknown, uid: 'u-thet' as string | null, email: 'thet.oo@login.cuny.edu' as string | null }));
vi.mock('@/server/supabase', () => ({
  serverSupabase: async () => ctx.db,
  adminSupabase: () => ctx.db,
  currentUserId: async () => ctx.uid,
  currentUser: async () => (ctx.uid ? { uid: ctx.uid, email: ctx.email } : null),
}));

import { POST } from './route';
import { setClaudeForTests } from '@/server/ai/claude';
import { LIMITS } from '@/server/ai/guard';
import { SAFETY_SYSTEM } from '@/server/ai/safety';

const ALLOW = jsonReply({ verdict: 'allow', category: 'none', phrase: '' });
const BLOCK = jsonReply({ verdict: 'block', category: 'scam', phrase: 'gift card' });
const Q = 'Hi Ye, does it include the lab manual?';
const THREAD = '6a1f0c2e-3b4d-4e5f-8a9b-0c1d2e3f4a5b';
let db: ReturnType<typeof fakeDb>;

function seed() {
  return fakeDb({
    profiles: [
      { id: 'thet', user_id: 'u-thet', is_demo: false }, { id: 'ye', user_id: 'u-ye', is_demo: false },
      { id: 'kai', user_id: 'u-kai', is_demo: false }, { id: 'andre', user_id: null, is_demo: true },
    ],
    listings: [
      { id: 'lamp', seller_id: 'ye', status: 'live', in_review: false }, { id: 'bio', seller_id: 'andre', status: 'live', in_review: false },
      { id: 'paused', seller_id: 'ye', status: 'paused', in_review: false },
    ],
    questions: [], question_messages: [],
  }, { defaults: { ai_usage: { user_id: 'u-thet' } } });
}
const call = async (body: unknown) => {
  const r = await POST(new Request('http://test/api/questions', { method: 'POST', body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json() };
};
const rows = (t: string) => db.writes.filter((w) => w.table === t && w.op === 'insert').map((w) => w.row);
const as = (who: 'thet' | 'ye' | 'kai') => { ctx.uid = 'u-' + who; ctx.email = who + '@login.cuny.edu'; };

beforeEach(() => { db = seed(); ctx.db = db.client; as('thet'); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { setClaudeForTests(null); vi.restoreAllMocks(); });

describe('POST /api/questions', () => {
  it('401 without a session or a verified CUNY email, before any Claude call; nothing written', async () => {
    const c = scriptedClaude([]);
    setClaudeForTests(c.client);
    ctx.uid = null;
    expect((await call({ listing_id: 'lamp', message: Q })).status).toBe(401);
    ctx.uid = 'u-thet'; ctx.email = null;
    expect(await call({ listing_id: 'lamp', message: Q })).toStrictEqual({ status: 401, body: { error: 'email_required' } });
    expect(c.requests).toHaveLength(0);
    expect(db.writes.filter((w) => w.table !== 'ai_usage')).toStrictEqual([]);
  });

  it('400 for an empty message, or for a listing and a thread at once', async () => {
    setClaudeForTests(scriptedClaude([]).client);
    expect((await call({ listing_id: 'lamp', message: '   ' })).status).toBe(400);
    expect((await call({ listing_id: 'lamp', question_id: THREAD, message: Q })).status).toBe(400);
    expect((await call({ message: Q })).status).toBe(400);
  });

  it('429 after the per-minute limit, before Safety', async () => {
    const c = scriptedClaude([]);
    setClaudeForTests(c.client);
    db.tables.ai_usage = Array.from({ length: LIMITS.questions.perMin }, () => ({ user_id: 'u-thet', route: 'questions' }));
    expect((await call({ listing_id: 'lamp', message: Q })).status).toBe(429);
    expect(c.requests).toHaveLength(0);
  });

  it('a question starts a thread with the seller after Safety, with the text only as tagged data', async () => {
    const c = scriptedClaude([ALLOW]);
    setClaudeForTests(c.client);
    const r = await call({ listing_id: 'lamp', message: Q });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ held: false, category: 'none' });
    expect(rows('questions')).toMatchObject([{ listing_id: 'lamp', asker_id: 'thet', seller_id: 'ye', held: false }]);
    expect(rows('question_messages')).toMatchObject([{ question_id: r.body.question_id, sender_id: 'thet', body: Q, verdict: 'allow', held: false }]);
    const sent = c.requests[0] as { system: string; messages: { content: string }[] };
    expect(sent.system).toBe(SAFETY_SYSTEM);
    expect(sent.system).not.toContain('lab manual');
    expect(sent.messages[0].content).toContain('<text_to_classify>\n' + Q + '\n</text_to_classify>');
  });

  it('a second question on the same listing joins the first thread', async () => {
    setClaudeForTests(scriptedClaude([ALLOW, ALLOW]).client);
    const first = await call({ listing_id: 'lamp', message: Q });
    const again = await call({ listing_id: 'lamp', message: 'Is it still available?' });
    expect(again.body.question_id).toBe(first.body.question_id);
    expect(rows('questions')).toHaveLength(1);
    expect(rows('question_messages')).toHaveLength(2);
  });

  it('a question Safety blocks is stored as held, and its thread is held from the seller', async () => {
    setClaudeForTests(scriptedClaude([BLOCK]).client);
    const r = await call({ listing_id: 'lamp', message: 'Pay me with a gift card first' });
    expect(r.body).toMatchObject({ held: true, category: 'scam' });
    expect(rows('questions')[0]).toMatchObject({ held: true });
    expect(rows('question_messages')[0]).toMatchObject({ verdict: 'block', held: true });
  });

  it('no question on your own listing, a sample student’s listing, a paused or unknown one', async () => {
    const c = scriptedClaude([]);
    setClaudeForTests(c.client);
    as('ye');
    expect((await call({ listing_id: 'lamp', message: Q })).body).toStrictEqual({ error: 'own_listing' });
    as('thet');
    expect((await call({ listing_id: 'bio', message: Q })).body).toStrictEqual({ error: 'sample' });
    expect((await call({ listing_id: 'paused', message: Q })).status).toBe(404);
    expect((await call({ listing_id: 'nope', message: Q })).status).toBe(404);
    expect(c.requests).toHaveLength(0);
    expect(rows('questions')).toStrictEqual([]);
  });

  it('the seller’s reply marks the question answered; a held reply does not', async () => {
    setClaudeForTests(scriptedClaude([BLOCK, ALLOW]).client);
    db.tables.questions.push({ id: THREAD, listing_id: 'lamp', asker_id: 'thet', seller_id: 'ye', held: false });
    as('ye');
    expect((await call({ question_id: THREAD, message: 'Send me a gift card' })).body.held).toBe(true);
    expect(db.tables.questions[0].answered_at).toBeUndefined();
    expect((await call({ question_id: THREAD, message: 'Yes, the lab manual is included.' })).body.held).toBe(false);
    expect(db.tables.questions[0].answered_at).toEqual(expect.any(String));
    expect(rows('question_messages').map((m) => [m.sender_id, m.held])).toStrictEqual([['ye', true], ['ye', false]]);
  });

  it('the asker’s later message lets the seller see a thread whose first question was held', async () => {
    setClaudeForTests(scriptedClaude([ALLOW]).client);
    db.tables.questions.push({ id: THREAD, listing_id: 'lamp', asker_id: 'thet', seller_id: 'ye', held: true });
    expect((await call({ question_id: THREAD, message: Q })).body.held).toBe(false);
    expect(db.tables.questions[0].held).toBe(false);
  });

  it('a thread you are not part of is not found (RLS shows none in the database)', async () => {
    setClaudeForTests(scriptedClaude([]).client);
    expect((await call({ question_id: '6a1f0c2e-3b4d-4e5f-8a9b-0c1d2e3f4a5c', message: 'Hello' })).status).toBe(404);
  });
});
