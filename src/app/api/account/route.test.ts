// Route tests for GET /api/account against an in-memory Supabase: the session decides whose account
// comes back, and only the onboarding fields leave the server.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../../../../test/helpers/fakeDb';

const ctx = vi.hoisted(() => ({ db: null as unknown, uid: 'u1' as string | null, email: 'ana.perez@login.cuny.edu' as string | null }));
vi.mock('@/server/supabase', () => ({
  serverSupabase: async () => ctx.db,
  adminSupabase: () => ctx.db,
  currentUserId: async () => ctx.uid,
  currentUser: async () => (ctx.uid ? { uid: ctx.uid, email: ctx.email } : null),
}));

import { GET } from './route';

const NOTIF = { deals: true, books: false, makers: true };
beforeEach(() => {
  ctx.uid = 'u1';
  ctx.db = fakeDb({
    profiles: [
      { id: 'me', user_id: 'u1', first_name: 'Ana', last_name: 'López', major: 'Nursing (NUR)', college: 'Hunter', why: ['sell'], interests: ['Art'], notif: NOTIF, cuny_email: 'ana.lopez1@login.cuny.edu', rating: 4.2, is_demo: false },
      { id: 'them', user_id: 'u2', first_name: 'Bo', last_name: 'Chen', major: 'Undecided', college: 'BMCC', why: [], interests: [], notif: NOTIF, cuny_email: 'bo.chen2@login.cuny.edu' },
    ],
    free_times: [{ profile_id: 'me', day: 1, hour: 12 }, { profile_id: 'them', day: 2, hour: 13 }],
  }).client;
});

const call = async () => { const r = await GET(); return { status: r.status, body: await r.json(), cache: r.headers.get('cache-control') }; };

describe('GET /api/account', () => {
  it('401 without a session', async () => {
    ctx.uid = null;
    expect((await call()).status).toBe(401);
  });

  it('returns only your own onboarding fields and free hours, never your email, ids or rating', async () => {
    const r = await call();
    expect(r.status).toBe(200);
    expect(r.cache).toBe('no-store');
    expect(r.body).toStrictEqual({
      profile: { first_name: 'Ana', last_name: 'López', major: 'Nursing (NUR)', college: 'Hunter', why: ['sell'], interests: ['Art'], notif: NOTIF },
      free: [{ day: 1, hour: 12 }],
    });
  });

  it('a signed-in user with no profile yet gets profile null', async () => {
    ctx.uid = 'u3';
    expect((await call()).body).toStrictEqual({ profile: null, free: [] });
  });

  it('503 when the read fails', async () => {
    ctx.db = fakeDb({}, { fail: ['profiles'] }).client;
    expect((await call()).status).toBe(503);
  });
});
