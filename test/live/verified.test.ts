// Live checks on the dev project that publishing and offering need a verified CUNY email (T5), and that
// the public "CUNY verified" flag follows that email. The real /api/listings and /api/deals handlers run
// here with real dev sessions (only the cookie lookup is replaced by the test's client), so an anonymous
// session is turned away by the same code that serves the app. No Claude call is made and no email sent.

import { existsSync } from 'node:fs';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { syncAccountWith } from '@/lib/account';
import { verifiedCunyEmail } from '@/lib/algo/cunyEmail';
import { initialState } from '@/lib/state';
import { assertDevTarget } from './target';

const LIVE = process.env.RUN_LIVE === '1';
if (LIVE && existsSync('.env.local')) process.loadEnvFile('.env.local');
if (LIVE) assertDevTarget(process.env.NEXT_PUBLIC_SUPABASE_URL);

// The routes read the session from cookies; here it comes from the test's signed-in client instead.
const live = vi.hoisted(() => ({ session: null as unknown }));
vi.mock('@/server/supabase', async (original) => ({
  ...(await original<typeof import('@/server/supabase')>()),
  serverSupabase: async () => live.session,
}));

import { POST as postListing } from '@/app/api/listings/route';
import { POST as postDeal } from '@/app/api/deals/route';
import { guard } from '@/server/ai/guard';

const env = (k: string) => { const v = process.env[k]; if (!v) throw new Error('Missing env var ' + k); return v; };
const OPTS = { auth: { persistSession: false, autoRefreshToken: false } };
// @cuny.edu takes any local part; @login.cuny.edu only the first.last12 form, which a random tag breaks.
const EMAIL = 'claude.check' + Date.now().toString(36) + '@cuny.edu';
const LISTING = { kind: 'used', title: 'Desk lamp', descr: 'Warm light, works well.', price: 12, lo: 10, hi: 15, cat: 'Dorm', tile: '#E6ECEA', ic: 'lamp', mto: false, paths: [] };
const post = (handler: (r: Request) => Promise<Response>, body: unknown) =>
  handler(new Request('http://dev.test/api', { method: 'POST', body: JSON.stringify(body) }));

describe.skipIf(!LIVE)('live: a verified CUNY email is required to publish and offer', () => {
  let admin: SupabaseClient, anon: SupabaseClient, student: SupabaseClient;
  let anonUid = '', anonProfile = '', studentUid = '', studentProfile = '', demoListing = '';

  beforeAll(async () => {
    const url = env('NEXT_PUBLIC_SUPABASE_URL'), pub = env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
    admin = createClient(url, env('SUPABASE_SECRET_KEY'), OPTS);
    anon = createClient(url, pub, OPTS);
    student = createClient(url, pub, OPTS);

    const a = await anon.auth.signInAnonymously();
    expect(a.error).toBeNull();
    anonUid = a.data.user!.id;
    anonProfile = await syncAccountWith(anon, anonUid, { ...initialState(), first: 'Anon', last: 'Check' });

    // A student who signed up with an emailed code (admin-generated, so no email is sent).
    const s = await student.auth.signInAnonymously();
    studentUid = s.data.user!.id;
    expect((await admin.auth.admin.updateUserById(studentUid, { email: EMAIL, email_confirm: true })).error).toBeNull();
    const link = await admin.auth.admin.generateLink({ type: 'magiclink', email: EMAIL });
    expect((await student.auth.verifyOtp({ email: EMAIL, token: link.data.properties!.email_otp, type: 'email' })).error).toBeNull();
    studentProfile = await syncAccountWith(student, studentUid, { ...initialState(), first: 'Real', last: 'Student' });

    const demo = await admin.from('listings').select('id').eq('seller_id', '5eed0000-0000-4000-8000-000000000001').limit(1).single();
    demoListing = demo.data!.id;
  });

  afterAll(async () => {
    // No Storage files were uploaded; deleting the users cascades to profiles, listings, deals, usage rows.
    for (const id of [anonUid, studentUid]) if (id) await admin.auth.admin.deleteUser(id);
  });

  it('a real anonymous token carries no verified email; a code-verified one does', async () => {
    expect(verifiedCunyEmail((await anon.auth.getClaims()).data!.claims)).toBeNull();
    expect(verifiedCunyEmail((await student.auth.getClaims()).data!.claims)).toBe(EMAIL);
  });

  it('/api/listings answers 401 email_required to an anonymous session and stores nothing', async () => {
    live.session = anon;
    const r = await post(postListing, LISTING);
    expect(r.status).toBe(401);
    expect(await r.json()).toStrictEqual({ error: 'email_required' });
    expect((await admin.from('listings').select('id').eq('seller_id', anonProfile)).data).toStrictEqual([]);
  });

  it('/api/deals answers 401 email_required to an anonymous session and stores nothing', async () => {
    live.session = anon;
    const r = await post(postDeal, { listing_id: demoListing, offer: 20, message: 'Hi! Is this still available?', slot: 0 });
    expect(r.status).toBe(401);
    expect(await r.json()).toStrictEqual({ error: 'email_required' });
    expect((await admin.from('deals').select('id').eq('buyer_id', anonProfile)).data).toStrictEqual([]);
  });

  it('the anonymous session can’t go around the routes: listings and deals refuse direct inserts', async () => {
    const l = await anon.from('listings').insert({ seller_id: anonProfile, kind: 'used', title: 'Lamp', cat: 'Dorm', price: 12, lo: 10, hi: 15, tile: '#E6ECEA', ic: 'lamp', suggested_offer: 12 });
    expect(l.error?.code).toBe('42501');
    const d = await anon.from('deals').insert({ listing_id: demoListing, buyer_id: anonProfile, offer: 20 });
    expect(d.error?.code).toBe('42501');
  });

  it('the verified student passes the same check (and only the rate limit comes next)', async () => {
    live.session = student;
    const g = await guard('listings', { savesData: true });
    expect(g.ok).toBe(true);
  });

  it('the public “CUNY verified” flag follows the verified email, and nobody can set it', async () => {
    const flags = await anon.from('profiles').select('id, email_verified').in('id', [anonProfile, studentProfile]);
    expect(flags.error).toBeNull();
    const byId = Object.fromEntries((flags.data as { id: string; email_verified: boolean }[]).map((p) => [p.id, p.email_verified]));
    expect(byId).toStrictEqual({ [anonProfile]: false, [studentProfile]: true });
    const set = await anon.from('profiles').update({ email_verified: true }).eq('id', anonProfile);
    expect(set.error).not.toBeNull();
    const card = await anon.from('listing_cards').select('seller_verified').eq('id', demoListing).single();
    expect(card.data).toStrictEqual({ seller_verified: false });
  });
});
