// Sign-in with an emailed code, through the real view() and actions: Create and Sign in send a code,
// Verify checks it (wrong or expired code, resend timer, double taps), a BMCC student address proves the
// college while other CUNY addresses show "CUNY verified", a saved account comes back, and Sign out
// ends the session. Supabase Auth is scripted; each test gets a fresh api.ts.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Patch } from './store';
import type { State } from './state';
import { fakeStorage, stubPhotoEncoding } from '../../test/helpers/photos';

type User = { id: string; is_anonymous?: boolean; email?: string };
const ctx = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./supabase/client', () => ({ browserSupabase: () => ctx.client }));

const err = (code: string) => ({ code, message: code });
let user: User | null;
let auth: Record<string, ReturnType<typeof vi.fn>>;
let accountReply: unknown;

function scriptAuth(opts: { send?: unknown; verify?: unknown } = {}) {
  auth = {
    getSession: vi.fn(async () => ({ data: { session: user ? { user } : null } })),
    updateUser: vi.fn(async () => opts.send ?? { data: {}, error: null }),
    signInWithOtp: vi.fn(async () => opts.send ?? { data: {}, error: null }),
    signOut: vi.fn(async () => { user = null; return { error: null }; }),
    verifyOtp: vi.fn(async (p: { email: string; token: string }) => {
      if (opts.verify) return opts.verify;
      if (p.token !== '123456') return { data: { user: null, session: null }, error: err('otp_expired') };
      user = { id: user?.id || 'u-new', email: p.email };
      return { data: { user, session: {} }, error: null };
    }),
  };
  ctx.client = { auth, storage: fakeStorage().storage, from: () => ({ insert: async () => ({ error: null }) }) };
}

// The post being published has one uploaded photo, as every listing must (T1).
async function withPhoto(api: typeof import('./api'), flush: () => Promise<unknown>) {
  stubPhotoEncoding();
  api.pickPostPhoto(0, new File(['x'], 'p.jpg', { type: 'image/jpeg' }));
  await flush();
}

// A fresh api.ts, a state holder like store.tsx, the real actions, and timers we run by hand.
async function app(start: Partial<State>) {
  vi.resetModules();
  const api = await import('./api');
  const { makeActions } = await import('./actions');
  const { view } = await import('./view');
  const { initialState } = await import('./state');
  let st: State = { ...initialState(), ...start };
  const timers: { ms: number; fn: () => void }[] = [];
  const get = () => st;
  const set = (p: Patch) => { st = { ...st, ...(typeof p === 'function' ? p(st) : p) }; };
  const a = makeActions({ get, set, later: (ms, fn) => { timers.push({ ms, fn }); }, clearTimers: () => { timers.length = 0; } });
  api.setApiListener({ get, rerender: () => {}, toast: a.say });
  const flush = () => new Promise((r) => setTimeout(r, 0));
  const runTimers = (ms: number) => { for (const t of timers.splice(0).filter((x) => x.ms === ms)) t.fn(); };
  return { api, get, set, v: () => view(st, a), a, flush, runTimers, timers };
}

beforeEach(() => {
  vi.stubGlobal('window', {});
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://dev.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'pk');
  user = null;
  accountReply = { profile: null, free: [] };
  vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(String(url).startsWith('/api/slots')
    ? { slots: [{ key: '1-12', when: 'Tue, Dec 8 · 12:30 PM', where: 'Library entrance, 2nd floor' }] } // B2: the buy sheet's slots come from the server
    : accountReply), { status: 200 })));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  scriptAuth();
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('Create → Verify with a real emailed code', () => {
  it('starts with no email (never the sample address), and no password is asked for', async () => {
    const { v } = await app({ screen: 'create' });
    expect(v().email).toBe('');
    expect(v()).not.toHaveProperty('pwRules');
  });

  it('Next sends a code and opens Verify; the fixed code button is gone', async () => {
    const { v, get, flush } = await app({ screen: 'create', email: 'jrivera@cuny.edu' });
    expect(v().createDis).toBe(false);
    v().createNext();
    await flush();
    expect(get().screen).toBe('verify');
    expect(auth.signInWithOtp).toHaveBeenCalledWith({ email: 'jrivera@cuny.edu', options: { shouldCreateUser: true } });
    expect(v().demoCode).toBe(false);
  });

  it('an anonymous user (made before signing up) is converted, not replaced', async () => {
    user = { id: 'anon-1', is_anonymous: true };
    const { v, flush } = await app({ screen: 'create', email: 'jrivera@cuny.edu' });
    v().createNext();
    await flush();
    expect(auth.updateUser).toHaveBeenCalledWith({ email: 'jrivera@cuny.edu' });
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it('a send that fails says so in a toast', async () => {
    scriptAuth({ send: { data: {}, error: err('over_email_send_rate_limit') } });
    const { v, get, flush } = await app({ screen: 'create', email: 'jrivera@cuny.edu' });
    v().createNext();
    await flush();
    expect(get().toast).toBe('We couldn’t send the code. Try again in a minute.');
  });

  it('a wrong or expired code shows the prototype’s error and stays on Verify', async () => {
    const { v, get, set, flush } = await app({ screen: 'create', email: 'jrivera@cuny.edu' });
    v().createNext();
    set({ code: '000000' });
    v().verify();
    await flush(); await flush();
    expect(get()).toMatchObject({ screen: 'verify', codeErr: true, codeOk: false });
  });

  it('a double tap checks the code once', async () => {
    const { v, set, flush } = await app({ screen: 'create', email: 'jrivera@cuny.edu' });
    v().createNext();
    set({ code: '123456' });
    v().verify(); v().verify();
    await flush(); await flush();
    expect(auth.verifyOtp).toHaveBeenCalledTimes(1);
  });

  it('a @login.cuny.edu code: About you, college self-selected, “CUNY verified”, enrollment step left pending', async () => {
    const { v, get, set, flush, runTimers } = await app({ screen: 'create', email: 'ana.lopez1@login.cuny.edu', college: 'Hunter' });
    v().createNext();
    set({ code: '123456' });
    v().verify();
    await flush(); await flush(); await flush();
    expect(get().codeOk).toBe(true);
    expect(v().vsteps.map((x) => x.mark)).toStrictEqual(['✓', '✓', '✓', '…']);
    runTimers(700);
    expect(get()).toMatchObject({ screen: 'about', college: 'Hunter' });
    expect(v().collegePill).toBe('CUNY verified');
  });

  it('a BMCC student address proves BMCC: the college becomes BMCC and shows “Verified”', async () => {
    const { v, get, set, flush, runTimers } = await app({ screen: 'create', email: 'jrivera031@stu.bmcc.cuny.edu', college: 'Hunter' });
    v().createNext();
    set({ code: '123456' });
    v().verify();
    await flush(); await flush(); await flush();
    expect(get().college).toBe('BMCC');
    expect(v().vsteps.map((x) => x.mark)).toStrictEqual(['✓', '✓', '✓', '✓']);
    runTimers(700);
    expect(get().screen).toBe('about');
    expect(v().collegePill).toBe('Verified');
  });

  it('Resend waits a minute, then sends and shows “✓ New code sent” for a minute', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const { v, get, flush, runTimers } = await app({ screen: 'create', email: 'jrivera@cuny.edu' });
    v().createNext();
    await flush();
    expect(v().resendLabel).toBe('Resend code (in 1 min)');
    v().resend();
    await flush();
    expect(auth.signInWithOtp).toHaveBeenCalledTimes(1);
    now.mockReturnValue(1_060_000);
    v().resend();
    await flush(); await flush();
    expect(auth.signInWithOtp).toHaveBeenCalledTimes(2);
    expect(get().resent).toBe(true);
    expect(v().resendLabel).toBe('✓ New code sent');
    runTimers(60_000);
    expect(v().resendLabel).toBe('Resend code (in 1 min)');
  });
});

describe('Sign in with an emailed code', () => {
  it('Sign in sends a code and opens Verify; Back returns to Sign in', async () => {
    const { v, get, flush } = await app({ screen: 'login', email: 'jrivera@cuny.edu' });
    v().login();
    await flush();
    expect(get().screen).toBe('verify');
    expect(auth.signInWithOtp).toHaveBeenCalled();
    v().goCreate();
    expect(get().screen).toBe('login');
  });

  it('a saved account comes back and lands home', async () => {
    accountReply = {
      profile: { first_name: 'Ana', last_name: 'López', major: 'Nursing (NUR)', college: 'Hunter', why: ['sell'], interests: ['Art'], notif: { deals: true, books: false, makers: true } },
      free: [{ day: 4, hour: 15 }],
    };
    const { v, get, set, flush, runTimers } = await app({ screen: 'login', email: 'ana.lopez1@login.cuny.edu' });
    v().login();
    set({ code: '123456' });
    v().verify();
    for (let i = 0; i < 5; i++) await flush();
    runTimers(700);
    expect(get()).toMatchObject({ signed: true, screen: 'feed', first: 'Ana', college: 'Hunter', interests: ['Art'], free: { '4-15': 1 } });
  });

  it('an invalid email keeps the prototype’s message and sends nothing', async () => {
    const { v, get } = await app({ screen: 'login', email: 'ana@gmail.com' });
    v().login();
    expect(get().loginErr).toBe('Use your CUNY Login email, like firstname.lastname12@login.cuny.edu.');
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });
});

describe('Sign out and reload', () => {
  it('Sign out ends the session and starts Sign in empty', async () => {
    user = { id: 'u1', email: 'jrivera@cuny.edu' };
    const { v, get, flush } = await app({ screen: 'settings', signed: true, email: 'jrivera@cuny.edu', first: 'J' });
    v().signOut();
    await flush();
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(get()).toMatchObject({ screen: 'login', signed: false, email: '' });
  });

  it('a reload with an email session restores the account; an anonymous session stays on Welcome', async () => {
    accountReply = { profile: { first_name: 'Ana', last_name: '', major: 'Undecided', college: 'BMCC', why: [], interests: [], notif: { deals: true, books: true, makers: false } }, free: [] };
    user = { id: 'u1', email: 'jrivera@cuny.edu' };
    const one = await app({ screen: 'welcome' });
    one.a.resumeSession();
    for (let i = 0; i < 4; i++) await one.flush();
    expect(one.get()).toMatchObject({ signed: true, screen: 'feed', first: 'Ana' });
    user = { id: 'a1', is_anonymous: true };
    const two = await app({ screen: 'welcome' });
    two.a.resumeSession();
    for (let i = 0; i < 4; i++) await two.flush();
    expect(two.get()).toMatchObject({ signed: false, screen: 'welcome' });
  });
});

describe('without a backend (the pure prototype demo)', () => {
  it('keeps the fixed code and the sample address, with no email sent', async () => {
    vi.unstubAllEnvs();
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    const { v, get, set, runTimers } = await app({ screen: 'create' });
    expect(get().email).toBe('jasmine.rivera31@login.cuny.edu');
    v().createNext();
    expect(v().demoCode).toBe(true);
    v().fillCode();
    v().verify();
    runTimers(700);
    expect(get().screen).toBe('about');
    expect(v().collegePill).toBe('Verified');
    set({ screen: 'login' });
    v().login();
    expect(get().screen).toBe('feed');
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });
});

describe('verified email first: publishing and offering (T5)', () => {
  const review: Partial<State> = { signed: true, screen: 'post3', ptype: 'diy', photos: 2, dTitle: 'Crochet bucket hat', dDesc: 'Soft cotton, one size.', dPrice: 24 };

  it('an anonymous session goes to Create with the draft kept, and Publish finishes after Verify', async () => {
    user = { id: 'anon-1', is_anonymous: true };
    const { api, v, get, set, flush, runTimers } = await app(review);
    await withPhoto(api, flush);
    expect(v().detourNote).toBe('');
    v().publish();
    expect(get()).toMatchObject({ screen: 'create', dTitle: 'Crochet bucket hat', dPrice: 24, posted: [] });
    expect(v().detourNote).toBe('Verify your CUNY email to continue. Your draft is saved.');
    set({ email: 'ana.perez@login.cuny.edu' });
    v().createNext();
    expect(get().screen).toBe('verify');
    // The anonymous user is converted in place, so what they made stays theirs.
    await vi.waitFor(() => expect(auth.updateUser).toHaveBeenCalledWith({ email: 'ana.perez@login.cuny.edu' }));
    set({ code: '123456' });
    v().verify();
    await vi.waitFor(() => expect(get().codeOk).toBe(true));
    await flush();
    runTimers(700);
    expect(get().screen).toBe('posted');
    expect(get().posted.map((p) => p.t)).toStrictEqual(['Crochet bucket hat']);
    await vi.waitFor(() => expect(vi.mocked(fetch).mock.calls.some((c) => c[0] === '/api/listings')).toBe(true));
  });

  it('Send on the buy sheet waits for Verify too, then sends the same offer', async () => {
    user = { id: 'anon-2', is_anonymous: true };
    const { v, get, set, flush, runTimers } = await app({ signed: true, screen: 'item', item: 'bio', sheet: 'buy', offer: 31, slot: 0 });
    await (await import('./api')).loadSlots('bio');
    v().sendBuy();
    expect(get()).toMatchObject({ screen: 'create', sheet: '', offer: 31 });
    expect(v().detourNote).toBe('Verify your CUNY email to continue. Your offer is saved.');
    expect(get().deals.bio).toBeUndefined();
    set({ email: 'ana.perez@login.cuny.edu' });
    v().createNext();
    set({ code: '123456' });
    v().verify();
    await vi.waitFor(() => expect(get().codeOk).toBe(true));
    await flush();
    runTimers(700);
    expect(get().screen).toBe('loopy');
    expect(get().deals.bio).toMatchObject({ stage: 'sent', offer: 31 });
    expect(v().detourNote).toBe('');
  });

  it('Approve & send on the Ask sheet waits for Verify too, then sends the same question (v0.5)', async () => {
    user = { id: 'anon-4', is_anonymous: true };
    // A real student's listing (before Discover loads, the prototype's own items count as samples).
    const { v, get, set, flush, runTimers } = await app({ signed: true, screen: 'item', item: 'lamp-x', sheet: 'ask', askQ: 1, askMsg: 'Hi, is it still available?' });
    v().sendAsk();
    expect(get()).toMatchObject({ screen: 'create', sheet: '', askQ: 1 });
    expect(v().detourNote).toBe('Verify your CUNY email to continue. Your question is saved.');
    expect(vi.mocked(fetch).mock.calls.some((c) => c[0] === '/api/questions')).toBe(false);
    set({ email: 'ana.perez@login.cuny.edu' });
    v().createNext();
    set({ code: '123456' });
    v().verify();
    await vi.waitFor(() => expect(get().codeOk).toBe(true));
    await flush();
    runTimers(700);
    await vi.waitFor(() => expect(vi.mocked(fetch).mock.calls.some((c) => c[0] === '/api/questions')).toBe(true));
    const sent = vi.mocked(fetch).mock.calls.find((c) => c[0] === '/api/questions')!;
    // The same question as before the detour (this harness loads no listings, so the id is the blank stand-in's).
    expect(JSON.parse(String((sent[1] as RequestInit).body))).toMatchObject({ message: 'Hi, is it still available?' });
    expect(v().detourNote).toBe('');
  });

  it('a wrong code keeps the action waiting; a verified session publishes at once', async () => {
    user = { id: 'anon-3', is_anonymous: true };
    const first = await app(review);
    await withPhoto(first.api, first.flush);
    first.v().publish();
    first.set({ email: 'ana.perez@login.cuny.edu' });
    first.v().createNext();
    first.set({ code: '000000' });
    first.v().verify();
    await vi.waitFor(() => expect(first.get().codeErr).toBe(true));
    expect(first.get().posted).toStrictEqual([]);

    user = { id: 'u-5', email: 'ana.perez@login.cuny.edu' };
    const second = await app(review);
    await withPhoto(second.api, second.flush);
    await second.api.restoreAccount();
    second.v().publish();
    expect(second.get().screen).toBe('posted');
  });
});
