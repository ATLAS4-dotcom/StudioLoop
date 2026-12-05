// Tests for GET /api/slots with a fake Supabase: the session check, RLS deciding which listings you can
// ask about, and the overlap of both private calendars with real dates (the clock is fixed).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../../../../test/helpers/fakeDb';

const ctx = vi.hoisted(() => ({ db: null as unknown, uid: 'u1' as string | null }));
vi.mock('@/server/supabase', () => ({
  serverSupabase: async () => ctx.db,
  adminSupabase: () => ctx.db,
  currentUserId: async () => ctx.uid,
}));

import { GET } from './route';

const call = async (q: string) => {
  const r = await GET(new Request('http://test/api/slots' + q));
  return { status: r.status, body: await r.json() };
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-09T15:00:00Z')); // a Wednesday in New York
  ctx.uid = 'u1';
  ctx.db = fakeDb({
    profiles: [{ id: 'buyer', user_id: 'u1' }, { id: 'sam', user_id: 'u2' }],
    listings: [{ id: 'lamp', seller_id: 'sam' }, { id: 'mine', seller_id: 'buyer' }],
    free_times: [
      { profile_id: 'buyer', day: 0, hour: 12 }, { profile_id: 'buyer', day: 2, hour: 13 }, { profile_id: 'buyer', day: 3, hour: 10 },
      { profile_id: 'sam', day: 0, hour: 12 }, { profile_id: 'sam', day: 2, hour: 13 }, { profile_id: 'sam', day: 3, hour: 10 }, { profile_id: 'sam', day: 4, hour: 14 },
    ],
    campus_spots: [{ name: 'Library entrance, 2nd floor' }, { name: 'Fiterman Hall lobby' }],
  }).client;
});
afterEach(() => { vi.useRealTimers(); });

describe('GET /api/slots', () => {
  it('401 without a session, 400 without a listing', async () => {
    ctx.uid = null;
    expect((await call('?listing_id=lamp')).status).toBe(401);
    ctx.uid = 'u1';
    expect((await call('')).status).toBe(400);
  });

  it('the two soonest shared hours, with the real dates from tomorrow on', async () => {
    const r = await call('?listing_id=lamp');
    expect(r.status).toBe(200);
    // Wednesday Dec 9: Thursday comes first, then Monday; today's Wednesday is next week's.
    expect(r.body.slots).toStrictEqual([
      { key: '3-10', when: 'Thu, Dec 10 · 10:30 AM', where: 'Library entrance, 2nd floor' },
      { key: '0-12', when: 'Mon, Dec 14 · 12:30 PM', where: 'Fiterman Hall lobby' },
    ]);
  });

  it('404 for a listing you can’t see, 409 for your own', async () => {
    expect((await call('?listing_id=nope')).status).toBe(404);
    expect((await call('?listing_id=mine')).body.error).toBe('own_listing');
  });
});
