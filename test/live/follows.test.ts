// Live checks of follows and the demo-seller switch against the dev Supabase project (npm run test:live),
// both straight through the API and through the app's own follow write path (follows.ts, followQueue.ts).
// The switch is flipped off and back on inside this file; test:live runs files one at a time, so no
// other suite sees Discover without its demo sellers.

import { existsSync } from 'node:fs';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { syncAccountWith } from '@/lib/account';
import { demoSellers } from '@/lib/algo/seed';
import { createFollowQueue, type FollowProfile } from '@/lib/followQueue';
import { resolveProfileId, writeFollow } from '@/lib/follows';
import { initialState } from '@/lib/state';
import { assertDevTarget } from './target';

const LIVE = process.env.RUN_LIVE === '1';
if (LIVE && existsSync('.env.local')) process.loadEnvFile('.env.local');
if (LIVE) assertDevTarget(process.env.NEXT_PUBLIC_SUPABASE_URL);

const env = (k: string) => { const v = process.env[k]; if (!v) throw new Error('Missing env var ' + k); return v; };
const OPTS = { auth: { persistSession: false, autoRefreshToken: false } };

describe.skipIf(!LIVE)('live: follows and the demo switch on dev', () => {
  let admin: SupabaseClient, anon: SupabaseClient, me: SupabaseClient, other: SupabaseClient;
  let myUid = '', otherUid = '', myId = '', otherId = '', realListing = '';
  const maya = () => demoSellers().get('Maya L.')!.id;
  const setSwitch = async (on: boolean) => {
    const r = await admin.from('app_settings').update({ show_demo_sellers: on }).eq('id', 1);
    expect(r.error).toBeNull();
  };

  beforeAll(async () => {
    const url = env('NEXT_PUBLIC_SUPABASE_URL'), pub = env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
    admin = createClient(url, env('SUPABASE_SECRET_KEY'), OPTS);
    anon = createClient(url, pub, OPTS);
    me = createClient(url, pub, OPTS);
    other = createClient(url, pub, OPTS);
    myUid = (await me.auth.signInAnonymously()).data.user!.id;
    otherUid = (await other.auth.signInAnonymously()).data.user!.id;
    myId = await syncAccountWith(me, myUid, { ...initialState(), first: 'Follow' });
    otherId = await syncAccountWith(other, otherUid, { ...initialState(), first: 'Other' });
    const l = await admin.from('listings').insert({
      seller_id: otherId, kind: 'diy', title: 'Clay mug', cat: 'Art', price: 14, lo: 10, hi: 16, tile: '#E6ECEA', ic: 'gem', suggested_offer: 14,
    }).select('id').single();
    expect(l.error).toBeNull();
    realListing = l.data!.id;
  });

  afterAll(async () => {
    await setSwitch(true); // never leave dev without its demo sellers, even after a failure
    for (const id of [myUid, otherUid]) if (id) await admin.auth.admin.deleteUser(id);
  });

  it('you can follow a maker, see only your own follows, and unfollow', async () => {
    expect((await me.from('follows').insert({ follower_id: myId, maker_id: maya() })).error).toBeNull();
    expect((await me.from('follows').select('maker_id')).data).toStrictEqual([{ maker_id: maya() }]);
    expect((await other.from('follows').select('maker_id')).data).toStrictEqual([]);
    expect((await anon.from('follows').select('maker_id')).error?.code).toBe('42501');
    expect((await me.from('follows').delete().eq('maker_id', maya()).select('maker_id')).data).toStrictEqual([{ maker_id: maya() }]);
    expect((await me.from('follows').select('maker_id')).data).toStrictEqual([]);
  });

  it('you cannot follow as someone else, or follow yourself', async () => {
    expect((await other.from('follows').insert({ follower_id: myId, maker_id: maya() })).error?.code).toBe('42501');
    expect((await me.from('follows').insert({ follower_id: myId, maker_id: myId })).error?.code).toBe('23514');
  });

  // The app's own write path (follows.ts and followQueue.ts), the one the Follow buttons use.
  it('the app finds your profile from the session, and its Follow and Unfollow write and delete the row', async () => {
    expect(await resolveProfileId(me)).toBe(myId);
    expect(await writeFollow(me, myId, maya(), true)).toBeNull();
    expect((await me.from('follows').select('maker_id')).data).toStrictEqual([{ maker_id: maya() }]);
    expect(await writeFollow(me, myId, maya(), true)).toBeNull(); // already following (23505) counts as saved
    expect(await writeFollow(me, myId, maya(), false)).toBeNull();
    expect((await me.from('follows').select('maker_id')).data).toStrictEqual([]);
  });

  it('a tap made before the profile is known is written once it is, and Unfollow removes it', async () => {
    let profile: FollowProfile = 'wait';
    const failed: string[] = [];
    const q = createFollowQueue({
      resolveProfile: async () => profile,
      write: (pid, maker, on) => writeFollow(me, pid, maker, on),
      onFail: (maker) => { failed.push(maker); },
      wait: async () => {},
    });
    await q.save(maya(), true);
    expect((await me.from('follows').select('maker_id')).data).toStrictEqual([]);
    profile = { id: (await resolveProfileId(me))! };
    await q.run();
    expect((await me.from('follows').select('maker_id')).data).toStrictEqual([{ maker_id: maya() }]);
    await q.save(maya(), false);
    expect((await me.from('follows').select('maker_id')).data).toStrictEqual([]);
    expect(failed).toStrictEqual([]);
  });

  it('RLS refuses the app’s write on someone else’s behalf, and the queue reports it instead of dropping it', async () => {
    expect(await writeFollow(other, myId, maya(), true)).toBe('42501');
    const failed: string[] = [];
    const q = createFollowQueue({
      resolveProfile: async () => ({ id: myId }), // someone else's profile id
      write: (pid, maker, on) => writeFollow(other, pid, maker, on),
      onFail: (maker) => { failed.push(maker); },
      wait: async () => {},
    });
    await q.save(maya(), true);
    expect(failed).toStrictEqual([maya()]);
    expect((await admin.from('follows').select('maker_id').eq('follower_id', myId)).data).toStrictEqual([]);
  });

  it('nobody can change the switch through the API', async () => {
    expect((await me.from('app_settings').update({ show_demo_sellers: false }).eq('id', 1)).error?.code).toBe('42501');
    expect((await anon.from('app_settings').select('show_demo_sellers')).data).toStrictEqual([{ show_demo_sellers: true }]);
  });

  it('switched off, demo listings disappear for everyone while real ones stay; switched on, they return', async () => {
    const demoIds = (await anon.from('listing_cards').select('id').eq('seller_id', maya())).data!.map((r) => r.id);
    expect(demoIds.length).toBeGreaterThan(0);
    await setSwitch(false);
    for (const client of [anon, me]) {
      expect((await client.from('listing_cards').select('id').eq('seller_id', maya())).data).toStrictEqual([]);
      expect((await client.from('listings').select('id').in('id', demoIds)).data).toStrictEqual([]);
      expect((await client.from('listing_cards').select('id').eq('id', realListing)).data).toStrictEqual([{ id: realListing }]);
    }
    await setSwitch(true);
    expect((await anon.from('listing_cards').select('id').eq('seller_id', maya())).data!.map((r) => r.id).sort()).toStrictEqual(demoIds.sort());
  });
});
