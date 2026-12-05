// Tests for questions to sellers (v0.5) through view(): the Ask sheet's Approve & send, the seller's
// "Needs your OK" card and rows, the asker's row, and the thread on the Deal screen where both sides
// write. Supabase is faked; RLS and Safety are checked in test/live/questions.test.ts and the route tests.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { fakeDb } from '../../test/helpers/fakeDb';
import type { Patch } from './store';
import type { State } from './state';
import { itemToCardRow } from './algo/rows';
import { ITEMS } from './mock';

const sbCtx = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./supabase/client', () => ({ browserSupabase: () => sbCtx.client }));
vi.mock('./account', () => ({ ensureSession: async () => 'u1', syncAccountWith: async () => 'me', sessionEmailWith: async () => 'sam.lee@stu.bmcc.cuny.edu' }));

type Row = Record<string, unknown>;
const myLamp = { ...itemToCardRow({ ...ITEMS[3], id: 'lamp', t: 'Desk lamp', price: 24, lo: 18, hi: 26, fair: '$18–$26', seller: 'Sam L.' }), status: 'live', seller_id: 'me' };
const anasBook = { ...itemToCardRow({ ...ITEMS[0], id: 'book', t: 'Biology textbook', price: 35, seller: 'Ana P.' }), status: 'live', seller_id: 'ana' };
const Q1 = '1b2c3d4e-0000-4000-8000-000000000001';
const Q2 = '1b2c3d4e-0000-4000-8000-000000000002';
const question = (over: Row = {}): Row => ({ id: Q1, listing_id: 'lamp', asker_id: 'ana', seller_id: 'me', held: false, answered_at: null, updated_at: '2026-12-05T10:00:00Z', ...over });

let fetchMock: ReturnType<typeof vi.fn>;

async function app(questions: Row[], messages: Row[], start: Partial<State> = {}) {
  sbCtx.client = fakeDb({
    app_settings: [{ id: 1, show_demo_sellers: false }],
    listing_cards: [myLamp, anasBook],
    profiles: [{ id: 'me', user_id: 'u1', is_demo: false, display_name: 'Sam L.' }, { id: 'ana', is_demo: false, display_name: 'Ana P.' }],
    ratings: [], follows: [], listings: [], deals: [], messages: [], questions, question_messages: messages,
  }).client;
  vi.resetModules();
  const api = await import('./api');
  const { makeActions } = await import('./actions');
  const { view } = await import('./view');
  const { initialState } = await import('./state');
  let st: State = { ...initialState(), screen: 'loopy', signed: true, ...start };
  const get = () => st;
  const set = (p: Patch) => { st = { ...st, ...(typeof p === 'function' ? p(st) : p) }; };
  const toasts: string[] = [];
  const a = makeActions({ get, set, later: () => {}, clearTimers: () => {} });
  api.setApiListener({ get, set, rerender: () => {}, toast: (t) => { toasts.push(t); } });
  await api.syncAccount(st);
  await api.loadListings();
  await api.loadDeals();
  await api.restoreAccount(); // a verified CUNY email session, as after Verify
  return { api, get, set, toasts, v: () => view(st, a) };
}

const posted = () => fetchMock.mock.calls.filter((c) => c[0] === '/api/questions').map((c) => JSON.parse(c[1].body));
const reply = (body: Row, status = 200) => fetchMock.mockImplementation(async () => new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://dev.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'pk');
  fetchMock = vi.fn(async () => new Response(JSON.stringify({ question_id: Q1, held: false, category: 'none' }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); sbCtx.client = null; });

describe('the seller’s side', () => {
  const asked = [{ id: 'm1', question_id: Q1, sender_id: 'ana', body: 'Hi Sam, is it still available?', created_at: '2026-12-05T10:00:00Z' }];

  it('a question on your listing is a “Needs your OK” card, a row, and counts in the badge', async () => {
    const { v } = await app([question()], asked);
    expect(v()).toMatchObject({ hasOk: true, okTitle: 'Ana asked about your desk lamp', okBody: '“Hi Sam, is it still available?”', okBtn: 'Reply' });
    expect(v().dealRows).toMatchObject([{ title: 'Desk lamp · question', who: 'Ana P. · asked you', status: 'Question', cls: 'p-wait' }]);
    expect(v().tabLoopy).toMatchObject({ hasBadge: true, badge: '1' });
  });

  it('an answered question asks for nothing and reads Answered', async () => {
    const { v } = await app([question({ answered_at: '2026-12-05T11:00:00Z' })], asked);
    expect(v().hasOk).toBe(false);
    expect(v().dealRows).toMatchObject([{ status: 'Answered', cls: 'p-ok' }]);
  });

  it('Reply opens the thread on the Deal screen with the message card', async () => {
    const { v, get } = await app([question()], asked);
    v().okGo();
    expect(get()).toMatchObject({ screen: 'deal', item: 'q:' + Q1, qMsg: '' });
    expect(v().dl).toMatchObject({ head: 'Ana P. · Desk lamp', sub: 'Question · listed $24', seller: 'Ana', status: 'Question', thread: true, msgs: [{ cls: 'them', text: 'Hi Sam, is it still available?', note: false }] });
    expect(v().dealPad).toBe('16px');
    expect(v().qSendDis).toBe(true);
    const { Deal } = await import('@/screens/Deal');
    const html = renderToStaticMarkup(createElement(Deal, { v: v() }));
    expect(html).toContain('<span class="flabel">Message</span><textarea class="ta"></textarea>');
    expect(html).toContain('Safety checks it before Ana sees it.');
    expect(html).toContain('disabled="">Send</button>');
    expect(html).not.toContain('Sent with Loopy');
  });

  it('Send stores the reply through /api/questions, shows it at once, then “Sent to Ana.”', async () => {
    const { v, set, get } = await app([question()], asked, { screen: 'deal', item: 'q:' + Q1 });
    set({ qMsg: '  Yes, it is!  ' });
    expect(v().qSendDis).toBe(false);
    v().sendQMsg();
    expect(get().qMsg).toBe('');
    expect(v().dl.msgs.at(-1)).toStrictEqual({ cls: 'me', text: 'Yes, it is!', note: false });
    await vi.waitFor(() => expect(get().toast).toBe('Sent to Ana.'));
    expect(posted()).toStrictEqual([{ question_id: Q1, message: 'Yes, it is!' }]);
  });

  it('a reply Safety holds shows the held toast, not “Sent”', async () => {
    const { v, set, get, toasts } = await app([question()], asked, { screen: 'deal', item: 'q:' + Q1 });
    reply({ question_id: Q1, held: true, category: 'scam' });
    set({ qMsg: 'Pay with a gift card' });
    v().sendQMsg();
    await vi.waitFor(() => expect(toasts).toStrictEqual(['Loopy held this message: it breaks the Safety rules.']));
    expect(get().toast).toBe('');
  });
});

describe('the asker’s side', () => {
  it('your question is a row naming the seller; Asked, then Answered', async () => {
    const q = question({ id: Q2, listing_id: 'book', asker_id: 'me', seller_id: 'ana' });
    let r = await app([q], [{ id: 'm1', question_id: Q2, sender_id: 'me', body: 'Hi Ana, which edition is it exactly?', created_at: '2026-12-05T10:00:00Z' }]);
    expect(r.v().hasOk).toBe(false);
    expect(r.v().dealRows).toMatchObject([{ title: 'Biology textbook · question', who: 'Ana P. · you asked', status: 'Asked', cls: 'p-wait' }]);
    r = await app([{ ...q, answered_at: '2026-12-05T11:00:00Z' }], []);
    expect(r.v().dealRows).toMatchObject([{ status: 'Answered', cls: 'p-ok' }]);
    r.v().dealRows[0].open();
    expect(r.v().dl).toMatchObject({ head: 'Ana P. · Biology textbook', seller: 'Ana', status: 'Answered' });
  });

  it('Approve & send on the Ask sheet stores the question, then the prototype’s toast', async () => {
    const { v, get } = await app([], [], { screen: 'item', item: 'book', sheet: 'ask', askQ: 1, askMsg: '' });
    v().sendAsk();
    expect(get().sheet).toBe('');
    expect(get().toast).toBe('');
    await vi.waitFor(() => expect(get().toast).toBe('Question sent to Ana. Loopy will show the reply in Loopy.'));
    expect(posted()).toStrictEqual([{ listing_id: 'book', message: 'Hi Ana, which edition is it exactly?' }]);
  });

  it('a held question shows the held toast; a failure the failure toast; neither says sent', async () => {
    let r = await app([], [], { screen: 'item', item: 'book', sheet: 'ask' });
    reply({ question_id: Q1, held: true, category: 'scam' });
    r.v().sendAsk();
    await vi.waitFor(() => expect(r.toasts).toStrictEqual(['Loopy held this message: it breaks the Safety rules.']));
    r = await app([], [], { screen: 'item', item: 'book', sheet: 'ask' });
    reply({ error: 'unavailable' }, 503);
    r.v().sendAsk();
    await vi.waitFor(() => expect(r.toasts).toStrictEqual(['Couldn’t save. Try again.']), { timeout: 5000 });
    expect(r.get().toast).toBe('');
  });
});

describe('the pure demo', () => {
  it('Approve & send keeps the prototype: the toast at once, nothing sent', async () => {
    vi.unstubAllEnvs();
    sbCtx.client = null;
    vi.resetModules();
    const { makeActions } = await import('./actions');
    const { view } = await import('./view');
    const { initialState } = await import('./state');
    let st: State = { ...initialState(), screen: 'item', item: 'bio', sheet: 'ask' };
    const a = makeActions({ get: () => st, set: (p: Patch) => { st = { ...st, ...(typeof p === 'function' ? p(st) : p) }; }, later: () => {}, clearTimers: () => {} });
    view(st, a).sendAsk();
    expect(st).toMatchObject({ sheet: '', toast: 'Question sent to Andre. Loopy will show the reply in Loopy.' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
