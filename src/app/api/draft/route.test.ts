// Route tests for POST /api/draft with Claude scripted through the SDK's fetch and a fake Storage.
// Checks the own-folder rule, the image blocks sent to Opus 5.5, pricing from comparable listings,
// the bookstore cap and every fallback to the prototype's sample draft.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../../../../test/helpers/fakeDb';
import { hang, jsonReply, scriptedClaude } from '../../../../test/helpers/fakes';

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
import { DRAFTS } from '@/lib/mock';

const PHOTO = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const HAT = { kind: 'diy', title: 'Crochet bucket hat, cream', description: 'Hand-crocheted cotton bucket hat. Fits most heads.', tags: ['Crochet'], category: 'Crochet', estimate: { low: 15, high: 40 }, photo_concerns: [] };
let db: ReturnType<typeof fakeDb>;
let downloads: string[];

function setup(listings: Record<string, unknown>[] = [], books: Record<string, unknown>[] = []) {
  db = fakeDb({ listings, books }, { defaults: { ai_usage: { user_id: 'u1' } } });
  downloads = [];
  const storage = { from: () => ({ download: async (p: string) => { downloads.push(p); return p.includes('missing') ? { data: null, error: { message: 'not found' } } : { data: new Blob([PHOTO], { type: 'image/jpeg' }), error: null }; } }) };
  ctx.db = { ...(db.client as object), storage };
}
const call = async (body: unknown) => {
  const r = await POST(new Request('http://test/api/draft', { method: 'POST', body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json() };
};

beforeEach(() => { setup(); ctx.uid = 'u1'; vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { setClaudeForTests(null); vi.restoreAllMocks(); });

describe('POST /api/draft', () => {
  it('401 without a session', async () => {
    ctx.uid = null;
    expect((await call({ kind: 'diy', paths: ['u1/a.jpg'] })).status).toBe(401);
  });

  it('refuses photos outside your own folder, before any download or Claude call', async () => {
    const c = scriptedClaude([]);
    setClaudeForTests(c.client);
    for (const p of ['u2/a.jpg', 'u1/../u2/a.jpg']) expect((await call({ kind: 'diy', paths: [p] })).body.error).toBe('not_your_photo');
    expect(downloads).toHaveLength(0);
    expect(c.requests).toHaveLength(0);
  });

  it('sends the photos to Opus 5.5 as image blocks and prices from comparable listings', async () => {
    setup([22, 24, 26, 28].map((price, i) => ({ id: 'c' + i, kind: 'diy', cat: 'Crochet', price })));
    const c = scriptedClaude([jsonReply(HAT)]);
    setClaudeForTests(c.client);
    const r = await call({ kind: 'diy', paths: ['u1/1.jpg', 'u1/2.jpg'] });
    expect(r.body).toMatchObject({ source: 'claude', kind: 'diy', basis: 'comps', n: 4, tags: ['Crochet'] });
    expect(r.body.draft).toStrictEqual({ t: 'Crochet bucket hat, cream', d: 'Hand-crocheted cotton bucket hat. Fits most heads.', lo: 24, hi: 27, p: 25, cat: 'Crochet', why: 'From 4 similar listings at CUNY.', ic: 'hat', tile: '#DCEBD8' });
    const sent = c.requests[0] as { model: string; output_config: { effort: string }; messages: { content: { type: string; source?: { data: string; media_type: string } }[] }[] };
    expect(sent.model).toBe('claude-opus-5-5');
    expect(sent.output_config.effort).toBe('low');
    const blocks = sent.messages[0].content;
    expect(blocks.filter((b) => b.type === 'image')).toHaveLength(2);
    expect(blocks[0].source).toStrictEqual({ type: 'base64', media_type: 'image/jpeg', data: Buffer.from(PHOTO).toString('base64') });
  });

  it('a textbook stays under the bookstore price; Claude may correct the kind', async () => {
    setup([], [{ course: 'BIO 212', store_price: 64 }]);
    setClaudeForTests(scriptedClaude([jsonReply({ ...HAT, kind: 'book', tags: ['Textbooks'], category: 'BIO 212', estimate: { low: 50, high: 90 } })]).client);
    const r = await call({ kind: 'diy', paths: ['u1/1.jpg'] });
    expect(r.body.kind).toBe('book');
    expect(r.body.draft).toMatchObject({ cat: 'BIO 212', lo: 50, hi: 63, why: 'Bookstore sells it new for $64. Loopy’s estimate keeps it under that.' });
  });

  it('a textbook posted as a Used item comes back as a Textbook: the prompt says so, and Claude’s kind wins', async () => {
    const { DRAFT_SYSTEM } = await import('@/server/ai/draft');
    expect(DRAFT_SYSTEM).toContain('Sellers pick "DIY Product" or "Used item": a textbook is posted as a used item, so when the photos show a textbook or course material, answer "book".');
    setup([], [{ course: 'BIO 210', store_price: 64 }]);
    setClaudeForTests(scriptedClaude([jsonReply({ ...HAT, kind: 'book', tags: ['Textbooks'], category: 'BIO 210', estimate: { low: 30, high: 50 } })]).client);
    const r = await call({ kind: 'used', paths: ['u1/1.jpg'] });
    expect(r.body).toMatchObject({ kind: 'book', draft: { cat: 'BIO 210' } });
  });

  it('falls back to the prototype’s sample draft on timeout, refusal, bad output or a missing photo', async () => {
    const saved = DEADLINE_MS.draft;
    DEADLINE_MS.draft = 50;
    try {
      for (const reply of [hang, jsonReply(HAT, 'refusal'), jsonReply({ ...HAT, estimate: { low: 40, high: 15 } })]) {
        setClaudeForTests(scriptedClaude([reply]).client);
        const r = await call({ kind: 'used', paths: ['u1/1.jpg'] });
        expect(r.body).toMatchObject({ source: 'fallback', kind: 'used', basis: 'sample' });
        expect(r.body.draft).toStrictEqual(DRAFTS.used);
      }
      const c = scriptedClaude([]);
      setClaudeForTests(c.client);
      expect((await call({ kind: 'book', paths: ['u1/missing.jpg'] })).body).toMatchObject({ source: 'fallback', reason: 'unavailable', draft: DRAFTS.book });
      expect(c.requests).toHaveLength(0);
    } finally {
      DEADLINE_MS.draft = saved;
    }
  });
});
