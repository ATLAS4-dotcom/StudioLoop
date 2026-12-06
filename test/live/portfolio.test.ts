// Live checks of the portfolio link (migration 20261211000000) against the dev project (npm run
// test:live; skipped in npm test). Two anonymous students. The slug is made and cleared through
// portfolioLink() and stopPortfolio(), the functions behind /api/portfolio, and the page's content
// through loadPortfolio(). The browser's own clients must not read or write the column. Everything
// they create is deleted afterwards.

import { existsSync } from 'node:fs';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { syncAccountWith } from '@/lib/account';
import { initialState } from '@/lib/state';
import { loadPortfolio, portfolioLink, stopPortfolio } from '@/server/portfolio';
import { assertDevTarget } from './target';

const LIVE = process.env.RUN_LIVE === '1';
if (LIVE && existsSync('.env.local')) process.loadEnvFile('.env.local');
if (LIVE) assertDevTarget(process.env.NEXT_PUBLIC_SUPABASE_URL);

const env = (k: string) => { const v = process.env[k]; if (!v) throw new Error('Missing env var ' + k); return v; };
const OPTS = { auth: { persistSession: false, autoRefreshToken: false } };

type Student = { sb: SupabaseClient; uid: string; id: string };

describe.skipIf(!LIVE)('live: the portfolio link is the server’s, and the page shows public work only', () => {
  let admin: SupabaseClient;
  let amara: Student, ye: Student;
  const uids: string[] = [];

  async function student(first: string, interests: string[]): Promise<Student> {
    const sb = createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), OPTS);
    const uid = (await sb.auth.signInAnonymously()).data.user!.id;
    uids.push(uid);
    const id = await syncAccountWith(sb, uid, { ...initialState(), first, last: 'Test', major: 'Fine Arts (ART)', interests });
    return { sb, uid, id };
  }

  const work = async (seller: string, title: string, extra: Record<string, unknown> = {}) => {
    const r = await admin.from('listings').insert({
      seller_id: seller, kind: 'diy', title, cat: 'Crochet', price: 18, lo: 14, hi: 22, tile: '#EADCF2', ic: 'gem', suggested_offer: 16, ...extra,
    }).select('id').single();
    expect(r.error).toBeNull();
    return r.data!.id as string;
  };

  beforeAll(async () => {
    admin = createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('SUPABASE_SECRET_KEY'), OPTS);
    [amara, ye] = await Promise.all([student('Amara', ['Crochet', 'Jewelry']), student('Ye', [])]);
  });

  afterAll(async () => {
    for (const uid of uids) await admin.auth.admin.deleteUser(uid);
  });

  it('Share makes one random slug; nobody reads or writes it through the API', async () => {
    const first = await portfolioLink(amara, true);
    expect(first.status).toBe(200);
    expect(first.slug).toMatch(/^amara-[a-z0-9]{4}$/);
    expect((await portfolioLink(amara, true)).slug).toBe(first.slug);

    const anon = createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), OPTS);
    expect((await anon.from('profiles').select('portfolio_slug').eq('id', amara.id)).error?.code).toBe('42501');
    expect((await ye.sb.from('profiles').select('portfolio_slug').eq('id', amara.id)).error?.code).toBe('42501');
    expect((await amara.sb.from('profiles').select('portfolio_slug').eq('id', amara.id)).error?.code).toBe('42501');
    expect((await amara.sb.from('profiles').update({ portfolio_slug: 'amara-0000' }).eq('id', amara.id)).error?.code).toBe('42501');
    // The database refuses a slug that isn't one, even from the server.
    expect((await admin.from('profiles').update({ portfolio_slug: 'Amara O' }).eq('id', amara.id)).error?.code).toBe('23514');
  });

  it('the page shows live and sold works only, never a paused or held one or another student’s', async () => {
    await work(amara.id, 'Crochet bucket hat', { mto: true });
    await work(amara.id, 'Market tote', { status: 'sold' });
    await work(amara.id, 'Paused ring', { status: 'paused' });
    await work(amara.id, 'Held bracelet', { in_review: true });
    await work(ye.id, 'Desk lamp');
    const slug = (await portfolioLink(amara, true)).slug!;
    const page = await loadPortfolio(slug);
    expect(page).toMatchObject({ name: 'Amara T.', meta: 'BMCC · Crochet & Jewelry · Fine\u00a0Arts\u00a0major', pieces: '2', sold: '1', rating: '–' });
    expect(page!.works.map((w) => w.t + ' · ' + w.meta).sort()).toStrictEqual(['Crochet bucket hat · Made to order', 'Market tote · Sold out']);
  });

  it('Stop sharing turns the old link off; a new Share makes a different one', async () => {
    const old = (await portfolioLink(amara, true)).slug!;
    expect(await stopPortfolio(amara)).toBe(200);
    expect(await loadPortfolio(old)).toBeNull();
    expect((await portfolioLink(amara, false)).slug).toBeNull();
    const again = (await portfolioLink(amara, true)).slug!;
    expect(again).not.toBe(old);
    expect(await loadPortfolio(again)).not.toBeNull();
  });
});
