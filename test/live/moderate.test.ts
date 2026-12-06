// Live checks of the moderation log and script (migration 20261212000000, scripts/moderate.mts) against
// the dev project (npm run test:live; skipped in npm test). The script is run for real, through the
// Supabase CLI, so the CLI must be logged in (as for npx supabase db push). Two anonymous students: a
// seller with held listings and another student who browses. Everything is deleted afterwards.

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { syncAccountWith } from '@/lib/account';
import { initialState } from '@/lib/state';
import { assertDevTarget } from './target';

const LIVE = process.env.RUN_LIVE === '1';
if (LIVE && existsSync('.env.local')) process.loadEnvFile('.env.local');
if (LIVE) assertDevTarget(process.env.NEXT_PUBLIC_SUPABASE_URL);

const env = (k: string) => { const v = process.env[k]; if (!v) throw new Error('Missing env var ' + k); return v; };
const OPTS = { auth: { persistSession: false, autoRefreshToken: false } };

// Runs the script as the moderator would, on dev (the default). CONFIRM_PROD is removed on purpose.
function moderate(...args: string[]): { out: string; code: number } {
  const envNoProd = { ...process.env };
  delete envNoProd.CONFIRM_PROD;
  try {
    return { out: execFileSync('node', ['scripts/moderate.mts', ...args], { encoding: 'utf8', env: envNoProd, stdio: ['ignore', 'pipe', 'pipe'] }), code: 0 };
  } catch (e) {
    const err = e as { stdout?: string; stderr?: string; status?: number };
    return { out: (err.stdout ?? '') + (err.stderr ?? ''), code: err.status ?? 1 };
  }
}

// Each script run starts the Supabase CLI (1–2 s), so these tests get more than vitest's 5 s default.
describe.skipIf(!LIVE)('live: the moderator approves or removes held listings; nobody else sees the log', { timeout: 30_000 }, () => {
  let admin: SupabaseClient;
  let seller: { sb: SupabaseClient; id: string }, buyer: { sb: SupabaseClient; id: string };
  const uids: string[] = [];

  async function student(first: string) {
    const sb = createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), OPTS);
    const uid = (await sb.auth.signInAnonymously()).data.user!.id;
    uids.push(uid);
    return { sb, id: await syncAccountWith(sb, uid, { ...initialState(), first }) };
  }

  // A listing Publish held, with its log row, as src/server/listings.ts writes them.
  async function held(title: string): Promise<string> {
    const r = await admin.from('listings').insert({
      seller_id: seller.id, kind: 'diy', title, cat: 'Crochet', price: 22, lo: 18, hi: 26, tile: '#EADCF2', ic: 'gem', suggested_offer: 20, in_review: true,
      descr: 'Pick it up at my apartment.',
    }).select('id').single();
    expect(r.error).toBeNull();
    const id = r.data!.id as string;
    expect((await admin.from('listing_reviews').insert({ listing_id: id, seller_id: seller.id, title, verdict: 'review', category: 'off_campus', source: 'claude' })).error).toBeNull();
    return id;
  }
  const seen = async (id: string) => ((await buyer.sb.from('listings').select('id').eq('id', id)).data ?? []).length === 1;

  beforeAll(async () => {
    admin = createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('SUPABASE_SECRET_KEY'), OPTS);
    [seller, buyer] = await Promise.all([student('Amara'), student('Thet')]);
  });

  // Deleting the accounts removes their log rows too (migration 20261212000100).
  afterAll(async () => {
    for (const uid of uids) await admin.auth.admin.deleteUser(uid);
  });

  it('no API role can read or write the log', async () => {
    const id = await held('Log check hat');
    const anon = createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), OPTS);
    expect((await anon.from('listing_reviews').select('listing_id').eq('listing_id', id)).error?.code).toBe('42501');
    expect((await seller.sb.from('listing_reviews').select('listing_id').eq('listing_id', id)).error?.code).toBe('42501');
    expect((await seller.sb.from('listing_reviews').update({ decision: 'approved', decided_at: new Date().toISOString() }).eq('listing_id', id)).error?.code).toBe('42501');
    expect((await seller.sb.from('listing_reviews').insert({ listing_id: 'lx', seller_id: seller.id, title: 'x', verdict: 'allow', category: 'none', source: 'claude' })).error?.code).toBe('42501');
  });

  it('list shows a held listing with why; approve puts it in Discover and logs it', async () => {
    const id = await held('Approve me bucket hat');
    const list = moderate('list');
    expect(list.code).toBe(0);
    expect(list.out).toContain(id + ' · held ');
    expect(list.out).toContain('Approve me bucket hat');
    expect(list.out).toContain('Safety: review · off_campus (claude)');
    expect(await seen(id)).toBe(false);

    const ok = moderate('approve', id);
    expect(ok).toMatchObject({ code: 0, out: expect.stringContaining('Approved: Approve me bucket hat') });
    expect(await seen(id)).toBe(true);
    expect((await admin.from('listing_reviews').select('decision, decided_at').eq('listing_id', id).single()).data).toMatchObject({ decision: 'approved', decided_at: expect.any(String) });
    // A second approve finds nothing held and changes nothing.
    expect(moderate('approve', id)).toMatchObject({ code: 1, out: expect.stringContaining('nothing changed') });
  });

  it('reject deletes the listing (the seller can’t resume it) and keeps the log row', async () => {
    const id = await held('Reject me tote');
    expect(moderate('reject', id)).toMatchObject({ code: 0, out: expect.stringContaining('Removed: Reject me tote') });
    expect((await admin.from('listings').select('id').eq('id', id)).data).toStrictEqual([]);
    expect((await seller.sb.from('listings').update({ status: 'live' }).eq('id', id).select('id')).data).toStrictEqual([]);
    expect((await admin.from('listing_reviews').select('title, decision').eq('listing_id', id).single()).data).toStrictEqual({ title: 'Reject me tote', decision: 'rejected' });
  });

  it('a live listing can’t be removed this way, and a malformed id never reaches the database', async () => {
    const r = await admin.from('listings').insert({ seller_id: seller.id, kind: 'diy', title: 'Live scarf', cat: 'Crochet', price: 15, lo: 12, hi: 18, tile: '#EADCF2', ic: 'gem', suggested_offer: 14 }).select('id').single();
    const live = r.data!.id as string;
    expect(moderate('reject', live)).toMatchObject({ code: 1, out: expect.stringContaining('nothing changed') });
    expect(await seen(live)).toBe(true);
    expect(moderate('reject', "x' or '1'='1")).toMatchObject({ code: 2, out: expect.stringContaining('Not a listing id') });
    expect(moderate('list', '--prod')).toMatchObject({ code: 2, out: expect.stringContaining('Refusing production') });
  });

  it('deleting the seller’s account removes their log rows (the titles they wrote)', async () => {
    const sb = createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), OPTS);
    const uid = (await sb.auth.signInAnonymously()).data.user!.id;
    const id = await syncAccountWith(sb, uid, { ...initialState(), first: 'Kai' });
    expect((await admin.from('listing_reviews').insert({ listing_id: 'lgone', seller_id: id, title: 'Kai’s hat', verdict: 'review', category: 'scam', source: 'claude' })).error).toBeNull();
    await admin.auth.admin.deleteUser(uid);
    expect((await admin.from('listing_reviews').select('listing_id').eq('listing_id', 'lgone')).data).toStrictEqual([]);
  });
});
