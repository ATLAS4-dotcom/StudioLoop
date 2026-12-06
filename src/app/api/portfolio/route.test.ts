// Route tests for /api/portfolio (v0.5) with an in-memory Supabase: who may read, make and clear a
// portfolio link, and that the slug is the server's, random and stable. The page's content is tested in
// src/server/portfolio.test.ts; RLS on the column is checked live (test/live/portfolio.test.ts).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../../../../test/helpers/fakeDb';

const ctx = vi.hoisted(() => ({ db: null as unknown, uid: 'u-amara' as string | null, email: 'amara.okafor@login.cuny.edu' as string | null }));
vi.mock('@/server/supabase', () => ({
  serverSupabase: async () => ctx.db,
  adminSupabase: () => ctx.db,
  currentUserId: async () => ctx.uid,
  currentUser: async () => (ctx.uid ? { uid: ctx.uid, email: ctx.email } : null),
}));

import { DELETE, GET, POST } from './route';

let db: ReturnType<typeof fakeDb>;

beforeEach(() => {
  db = fakeDb({
    profiles: [
      { id: 'amara', user_id: 'u-amara', is_demo: false, first_name: 'Amara', display_name: 'Amara O.', portfolio_slug: null },
      { id: 'ye', user_id: 'u-ye', is_demo: false, first_name: 'Ye', display_name: 'Ye T.', portfolio_slug: 'ye-ab12' },
    ],
  });
  ctx.db = db.client;
  ctx.uid = 'u-amara';
  ctx.email = 'amara.okafor@login.cuny.edu';
});
afterEach(() => vi.restoreAllMocks());

const body = async (r: Response) => ({ status: r.status, body: await r.json() });

describe('/api/portfolio', () => {
  it('401 without a session for every method, and nothing written', async () => {
    ctx.uid = null;
    expect((await GET()).status).toBe(401);
    expect((await POST()).status).toBe(401);
    expect((await DELETE()).status).toBe(401);
    expect(db.writes).toStrictEqual([]);
  });

  it('making a public page needs a verified CUNY email (POST 401 email_required); reading and clearing do not', async () => {
    ctx.email = null;
    expect(await body(await POST())).toStrictEqual({ status: 401, body: { error: 'email_required' } });
    expect(db.writes).toStrictEqual([]);
    expect(await body(await GET())).toStrictEqual({ status: 200, body: { slug: null } });
  });

  it('Share makes a random slug from the first name once; a second Share returns the same one', async () => {
    const first = await body(await POST());
    expect(first.status).toBe(200);
    expect(first.body.slug).toMatch(/^amara-[a-z0-9]{4}$/);
    expect((await body(await POST())).body.slug).toBe(first.body.slug);
    expect(db.writes.filter((w) => w.op === 'update')).toHaveLength(1);
    expect(await body(await GET())).toStrictEqual({ status: 200, body: { slug: first.body.slug } });
  });

  it('Stop sharing clears only your own slug', async () => {
    await POST();
    expect(await body(await DELETE())).toStrictEqual({ status: 200, body: { ok: true } });
    expect(db.tables.profiles.find((p) => p.id === 'amara')!.portfolio_slug).toBeNull();
    expect(db.tables.profiles.find((p) => p.id === 'ye')!.portfolio_slug).toBe('ye-ab12');
    expect(await body(await GET())).toStrictEqual({ status: 200, body: { slug: null } });
  });

  it('409 before your profile exists; 503 when the database fails', async () => {
    ctx.uid = 'u-new';
    expect((await POST()).status).toBe(409);
    ctx.uid = 'u-amara';
    ctx.db = fakeDb(db.tables, { fail: ['profiles'] }).client;
    expect((await POST()).status).toBe(503);
  });
});
