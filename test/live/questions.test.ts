// Live checks of questions to sellers (migration 20261210000000) against the dev project (npm run
// test:live; skipped in npm test). Three anonymous students: a seller, an asker and an outsider. They
// write through postQuestion(), the function behind POST /api/questions, with their own signed-in
// clients; Safety runs on its word list only (aiOff), so no Claude call is made. RLS is checked with
// the same clients. Everything they create is deleted afterwards.

import { existsSync } from 'node:fs';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { syncAccountWith } from '@/lib/account';
import { initialState } from '@/lib/state';
import { postQuestion } from '@/server/questions';
import { assertDevTarget } from './target';

const LIVE = process.env.RUN_LIVE === '1';
if (LIVE && existsSync('.env.local')) process.loadEnvFile('.env.local');
if (LIVE) assertDevTarget(process.env.NEXT_PUBLIC_SUPABASE_URL);

const env = (k: string) => { const v = process.env[k]; if (!v) throw new Error('Missing env var ' + k); return v; };
const OPTS = { auth: { persistSession: false, autoRefreshToken: false } };

type Student = { sb: SupabaseClient; uid: string; id: string; aiOff: true };
type Body = Record<string, unknown> & { error?: string; question_id?: string; held?: boolean };

describe.skipIf(!LIVE)('live: questions reach the seller, under the deal-message rules', () => {
  let admin: SupabaseClient;
  let ye: Student, thet: Student, kai: Student;
  const uids: string[] = [];

  async function student(first: string): Promise<Student> {
    const sb = createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), OPTS);
    const uid = (await sb.auth.signInAnonymously()).data.user!.id;
    uids.push(uid);
    const id = await syncAccountWith(sb, uid, { ...initialState(), first });
    return { sb, uid, id, aiOff: true };
  }

  const ask = async (who: Student, req: { listing_id?: string; question_id?: string; message: string }) => {
    const r = await postQuestion(who, req as Parameters<typeof postQuestion>[1]);
    return { status: r.status, body: (await r.json()) as Body };
  };

  async function lamp(): Promise<string> {
    const r = await admin.from('listings').insert({
      seller_id: ye.id, kind: 'used', title: 'Desk lamp', cat: 'Dorm stuff', price: 24, lo: 18, hi: 26, tile: '#E6ECEA', ic: 'lamp', suggested_offer: 20,
    }).select('id').single();
    expect(r.error).toBeNull();
    return r.data!.id as string;
  }

  beforeAll(async () => {
    admin = createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('SUPABASE_SECRET_KEY'), OPTS);
    [ye, thet, kai] = await Promise.all([student('Ye'), student('Thet'), student('Kai')]);
  });

  afterAll(async () => {
    for (const uid of uids) await admin.auth.admin.deleteUser(uid);
  });

  it('a question and its reply: both sides read the thread, nobody else does', async () => {
    const l = await lamp();
    const q = await ask(thet, { listing_id: l, message: 'Hi Ye, is it still available?' });
    expect(q.status).toBe(200);
    const id = q.body.question_id as string;
    expect((await ye.sb.from('questions').select('id, answered_at').eq('id', id)).data).toStrictEqual([{ id, answered_at: null }]);
    expect((await kai.sb.from('questions').select('id').eq('id', id)).data).toStrictEqual([]);
    expect((await ask(kai, { question_id: id, message: 'Hello' })).status).toBe(404);

    expect((await ask(ye, { question_id: id, message: 'Yes, it is.' })).body.held).toBe(false);
    expect((await thet.sb.from('questions').select('answered_at').eq('id', id).single()).data!.answered_at).not.toBeNull();
    const read = async (who: Student) => ((await who.sb.from('question_messages').select('body').eq('question_id', id).order('created_at')).data ?? []).map((m) => m.body);
    expect(await read(thet)).toStrictEqual(['Hi Ye, is it still available?', 'Yes, it is.']);
    expect(await read(ye)).toStrictEqual(['Hi Ye, is it still available?', 'Yes, it is.']);
    expect(await read(kai)).toStrictEqual([]);

    // A second question on the same listing joins the thread.
    expect((await ask(thet, { listing_id: l, message: 'Does it come with a bulb?' })).body.question_id).toBe(id);
  });

  it('a held question reaches only its sender; the seller sees no thread until a clean message', async () => {
    const l = await lamp();
    const q = await ask(thet, { listing_id: l, message: 'Want to trade it for some weed?' });
    expect(q.body.held).toBe(true);
    const id = q.body.question_id as string;
    expect((await thet.sb.from('question_messages').select('body, held').eq('question_id', id)).data).toStrictEqual([{ body: 'Want to trade it for some weed?', held: true }]);
    expect((await ye.sb.from('questions').select('id').eq('id', id)).data).toStrictEqual([]);
    expect((await ye.sb.from('question_messages').select('id').eq('question_id', id)).data).toStrictEqual([]);
    expect((await ask(ye, { question_id: id, message: 'Hi' })).status).toBe(404);

    expect((await ask(thet, { listing_id: l, message: 'Sorry, is it still available?' })).body.held).toBe(false);
    expect((await ye.sb.from('questions').select('id').eq('id', id)).data).toStrictEqual([{ id }]);
    expect((await ye.sb.from('question_messages').select('body').eq('question_id', id)).data).toStrictEqual([{ body: 'Sorry, is it still available?' }]);
  });

  it('the browser cannot write questions or messages; no question on your own listing', async () => {
    const l = await lamp();
    expect((await thet.sb.from('questions').insert({ listing_id: l, asker_id: thet.id, seller_id: ye.id })).error?.code).toBe('42501');
    const id = (await ask(thet, { listing_id: l, message: 'Still available?' })).body.question_id as string;
    expect((await thet.sb.from('question_messages').insert({ question_id: id, sender_id: thet.id, body: 'x', verdict: 'allow', source: 'regex' })).error?.code).toBe('42501');
    expect((await ye.sb.from('questions').update({ answered_at: new Date().toISOString() }).eq('id', id)).error?.code).toBe('42501');
    expect((await ask(ye, { listing_id: l, message: 'Asking myself' })).body.error).toBe('own_listing');
  });

  it('a sample student’s listing takes no question (nobody would read it)', async () => {
    const demo = await admin.from('listings').select('id, profiles!inner(is_demo)').eq('profiles.is_demo', true).limit(1).maybeSingle();
    if (!demo.data) return; // the dev seed has the demo sellers; nothing to check without them
    const r = await ask(thet, { listing_id: demo.data.id as string, message: 'Is it still available?' });
    expect([409, 404]).toContain(r.status); // 404 when the demo sellers are switched off (RLS hides them)
  });
});
