// The development start URLs (?screen=, ?jump=, ?state=) open the app on a made-up state. Their account
// sync must only read: saving that state used to replace the signed-in student's real profile and free
// times. Uses the real account.ts against a fakeDb, so any profile or free-time write would show up.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../../test/helpers/fakeDb';
import { devStart } from './devStart';

const sbCtx = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./supabase/client', () => ({ browserSupabase: () => sbCtx.client }));

// A signed-in student with a saved profile and two free hours, as a fake Supabase client.
function student(session = true) {
  const db = fakeDb({
    profiles: [{ id: 'p1', user_id: 'u1', first_name: 'Ana', last_name: 'Diaz', major: 'Biology (BIO)', interests: ['Art'], why: ['makers'] }],
    free_times: [{ profile_id: 'p1', day: 1, hour: 10 }, { profile_id: 'p1', day: 3, hour: 12 }],
  });
  const signInAnonymously = vi.fn(async () => ({ data: { user: { id: 'anon' } }, error: null }));
  const auth = {
    getSession: async () => ({ data: { session: session ? { user: { id: 'u1' } } : null } }),
    getUser: async () => ({ data: { user: session ? { id: 'u1' } : null }, error: null }),
    signInAnonymously,
  };
  sbCtx.client = { ...(db.client as object), auth };
  return { db, signInAnonymously };
}

async function freshApi() {
  vi.resetModules();
  return import('./api');
}

describe('development start URLs never write the account', () => {
  beforeEach(() => { vi.stubGlobal('window', {}); });
  afterEach(() => { vi.unstubAllGlobals(); sbCtx.client = null; });

  it('builds a start state for ?screen=, ?jump= and ?state=, and none without them', () => {
    expect(devStart({ screen: 'maker' })).toBeDefined();
    expect(devStart({ jump: 'signup' })).toBeDefined();
    expect(devStart({ state: 'empty' })).toBeDefined();
    expect(devStart({})).toBeUndefined();
  });

  for (const params of [{ screen: 'maker' }, { jump: 'counter' }, { state: 'empty' }]) {
    it('a read-only sync from ' + JSON.stringify(params) + ' writes nothing and finds the real profile', async () => {
      const { db } = student();
      const api = await freshApi();
      const st = devStart(params)!;
      expect(st.first).not.toBe('Ana'); // the made-up state that used to be saved over the profile
      await api.syncAccount(st, { readOnly: true });
      expect(db.writes).toStrictEqual([]);
      expect(db.tables.profiles[0]).toMatchObject({ first_name: 'Ana', major: 'Biology (BIO)', interests: ['Art'] });
      expect(db.tables.free_times).toHaveLength(2);
      expect(api.currentProfileId()).toBe('p1');
    });
  }

  it('with no session it neither signs in anonymously nor creates a profile', async () => {
    const { db, signInAnonymously } = student(false);
    const api = await freshApi();
    await api.syncAccount(devStart({ screen: 'maker' })!, { readOnly: true });
    expect(signInAnonymously).not.toHaveBeenCalled();
    expect(db.writes).toStrictEqual([]);
    expect(api.currentProfileId()).toBeNull();
  });

  it('a normal sync of the same state does write (so the checks above would catch a write)', async () => {
    const { db } = student();
    const api = await freshApi();
    await api.syncAccount(devStart({ screen: 'maker' })!);
    expect(db.writes.some((w) => w.table === 'profiles' && w.op === 'update')).toBe(true);
  });
});
