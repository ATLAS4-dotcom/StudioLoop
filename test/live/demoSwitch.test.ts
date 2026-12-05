// Live checks of real-only mode (migration 20261207000000) against the dev Supabase project
// (npm run test:live): with app_settings.show_demo_sellers off, the API hides the demo sellers' profiles
// as well as their listings, while real students and their listings stay; switched back on, all return.
// The switch is flipped inside this file only; test:live runs files one at a time, and afterAll turns it
// back on even after a failure, so dev never stays without its demo sellers.

import { existsSync } from 'node:fs';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { syncAccountWith } from '@/lib/account';
import { demoSellers } from '@/lib/algo/seed';
import { initialState } from '@/lib/state';
import { assertDevTarget } from './target';

const LIVE = process.env.RUN_LIVE === '1';
if (LIVE && existsSync('.env.local')) process.loadEnvFile('.env.local');
if (LIVE) assertDevTarget(process.env.NEXT_PUBLIC_SUPABASE_URL);

const env = (k: string) => { const v = process.env[k]; if (!v) throw new Error('Missing env var ' + k); return v; };
const OPTS = { auth: { persistSession: false, autoRefreshToken: false } };

describe.skipIf(!LIVE)('live: real-only mode (the demo switch hides demo profiles too)', () => {
  let admin: SupabaseClient, anon: SupabaseClient, me: SupabaseClient;
  let myUid = '', myId = '', myListing = '';
  const demoIds = () => [...demoSellers().values()].map((s) => s.id);
  const setSwitch = async (on: boolean) => {
    const r = await admin.from('app_settings').update({ show_demo_sellers: on }).eq('id', 1);
    expect(r.error).toBeNull();
  };
  const visibleProfiles = async (client: SupabaseClient, ids: string[]) =>
    ((await client.from('profiles').select('id').in('id', ids)).data ?? []).map((r) => r.id).sort();

  beforeAll(async () => {
    const url = env('NEXT_PUBLIC_SUPABASE_URL'), pub = env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
    admin = createClient(url, env('SUPABASE_SECRET_KEY'), OPTS);
    anon = createClient(url, pub, OPTS);
    me = createClient(url, pub, OPTS);
    myUid = (await me.auth.signInAnonymously()).data.user!.id;
    myId = await syncAccountWith(me, myUid, { ...initialState(), first: 'Realonly' });
    const l = await admin.from('listings').insert({
      seller_id: myId, kind: 'used', title: 'Desk chair', cat: 'Dorm stuff', price: 20, lo: 15, hi: 25, tile: '#E6ECEA', ic: 'lamp', suggested_offer: 20,
    }).select('id').single();
    expect(l.error).toBeNull();
    myListing = l.data!.id;
  });

  afterAll(async () => {
    await setSwitch(true); // never leave dev without its demo sellers, even after a failure
    if (myUid) await admin.auth.admin.deleteUser(myUid);
  });

  it('switched on (the default), everyone sees the six demo profiles and their listings', async () => {
    await setSwitch(true);
    expect(await visibleProfiles(anon, demoIds())).toStrictEqual(demoIds().sort());
    expect(((await anon.from('listing_cards').select('id').in('seller_id', demoIds())).data ?? []).length).toBeGreaterThan(0);
  });

  it('switched off, nobody sees a demo profile or listing, while real ones stay', async () => {
    await setSwitch(false);
    for (const client of [anon, me]) {
      expect(await visibleProfiles(client, demoIds())).toStrictEqual([]);
      expect((await client.from('listing_cards').select('id').in('seller_id', demoIds())).data).toStrictEqual([]);
      expect((await client.from('listings').select('id').in('seller_id', demoIds())).data).toStrictEqual([]);
      expect(await visibleProfiles(client, [myId])).toStrictEqual([myId]);
      expect((await client.from('listing_cards').select('id').eq('id', myListing)).data).toStrictEqual([{ id: myListing }]);
    }
    // The browser reads the switch to hide its own sample data (Leo, Nia, Maya's quote).
    expect((await anon.from('app_settings').select('show_demo_sellers')).data).toStrictEqual([{ show_demo_sellers: false }]);
    // The admin client (server code) still sees them: hidden is not deleted.
    expect(((await admin.from('profiles').select('id').in('id', demoIds())).data ?? []).length).toBe(demoIds().length);
  });

  it('switched back on, the demo profiles and listings return', async () => {
    await setSwitch(true);
    expect(await visibleProfiles(me, demoIds())).toStrictEqual(demoIds().sort());
    expect(((await me.from('listing_cards').select('id').in('seller_id', demoIds())).data ?? []).length).toBeGreaterThan(0);
  });

  it('the helper behind the policies is not reachable as an RPC', async () => {
    expect((await anon.rpc('hidden_demo_ids')).error).not.toBeNull();
    expect((await me.rpc('hidden_demo_ids')).error).not.toBeNull();
  });
});
