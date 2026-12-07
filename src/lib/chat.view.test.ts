// Tests for the chat after booking (v0.5.1) through api.ts and view(): sending a message, the messages
// marked as chat, the "New message" pill, the composer on the deal screen and the ticket's link.
// Supabase is faked; the server's rules are in the route tests and test/live/dealFlow.test.ts.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../../test/helpers/fakeDb';
import type { Patch } from './store';
import type { State } from './state';
import { itemToCardRow } from './algo/rows';
import { ITEMS } from './mock';

const sbCtx = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./supabase/client', () => ({ browserSupabase: () => sbCtx.client }));
vi.mock('./account', () => ({ ensureSession: async () => 'u1', syncAccountWith: async () => 'me', sessionEmailWith: async () => 'sam.lee@stu.bmcc.cuny.edu' }));

type Row = Record<string, unknown>;
const SLOT = { key: '1-12', when: 'Tue, Dec 8 · 12:30 PM', where: 'Library entrance, 2nd floor' };
const myLamp = { ...itemToCardRow({ ...ITEMS[3], id: 'lamp', t: 'Desk lamp', price: 24, lo: 18, hi: 26, fair: '$18–$26', seller: 'Sam L.' }), status: 'live', seller_id: 'me' };
const anasBook = { ...itemToCardRow({ ...ITEMS[0], id: 'book', t: 'Biology textbook', price: 35, seller: 'Ana P.' }), status: 'live', seller_id: 'ana' };
const deal = (over: Row): Row => ({
  id: 'd1', listing_id: 'lamp', buyer_id: 'ana', seller_id: 'me', stage: 'booked', offer: 20, counter: null, price: 20, msg: 'Hi! Would you take $20?',
  slots: [SLOT], slot: 0, slot_key: '1-12', meet_on: '2099-12-08', counter_seen: false, rating: null, ended: null, expires_at: '2099-01-01T00:00:00Z', created_at: '2026-12-05T10:00:00Z', ...over,
});
// Ana sells the book to me (I'm buying), and I sell the lamp to Ana (I'm selling); both booked.
const BUYING = deal({ id: 'd2', listing_id: 'book', buyer_id: 'me', seller_id: 'ana', offer: 33, price: 33 });
const SELLING = deal({});
const msg = (over: Row): Row => ({ deal_id: 'd1', sender_id: 'ana', body: 'Hi', created_at: '2026-12-07T10:00:00Z', chat: false, held: false, ...over });

let fetchMock: ReturnType<typeof vi.fn>;

async function app(deals: Row[], messages: Row[] = [], start: Partial<State> = {}) {
  sbCtx.client = fakeDb({
    app_settings: [{ id: 1, show_demo_sellers: false }],
    listing_cards: [myLamp, anasBook],
    profiles: [{ id: 'me', user_id: 'u1', is_demo: false, display_name: 'Sam L.' }, { id: 'ana', is_demo: false, display_name: 'Ana P.' }],
    ratings: [], follows: [], listings: [], deals, messages, deal_codes: [], questions: [], question_messages: [],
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
  const mine = await api.loadDeals();
  if (mine) set({ deals: mine });
  return { api, get, set, toasts, v: () => view(st, a) };
}

const sent = () => fetchMock.mock.calls.filter((c) => c[0] === '/api/deals/action').map((c) => JSON.parse(c[1].body));
const reply = (body: Row, status = 200) => fetchMock.mockImplementation(async () => new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://dev.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'pk');
  fetchMock = vi.fn(async () => new Response(JSON.stringify({ deal: {}, held: false, category: 'none' }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('localStorage', (() => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } }; })());
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); sbCtx.client = null; });

describe('sending a chat message (api)', () => {
  it('posts the message once, even when Send is tapped again while it is on its way', async () => {
    const { api } = await app([SELLING]);
    const first = api.sendDealMessage('d1', 'Running 10 min late, sorry!');
    expect(api.dealMessageSending('d1')).toBe(true);
    const second = await api.sendDealMessage('d1', 'Running 10 min late, sorry!');
    expect(await first).toBe('sent');
    expect(second).toBe('failed');
    expect(sent()).toStrictEqual([{ deal_id: 'd1', action: 'message', message: 'Running 10 min late, sorry!' }]);
    expect(api.dealMessageSending('d1')).toBe(false);
  });

  it('a refusal (the deal is no longer booked) shows “Couldn’t send. Try again.”', async () => {
    const { api, toasts } = await app([SELLING]);
    reply({ error: 'not_booked' }, 409);
    expect(await api.sendDealMessage('d1', 'Hello?')).toBe('failed');
    expect(toasts).toStrictEqual([api.CHAT_FAILED_TOAST]);
    expect(api.CHAT_FAILED_TOAST).toBe('Couldn’t send. Try again.');
  });

  it('a message Safety holds shows the held toast', async () => {
    const { api, toasts } = await app([SELLING]);
    reply({ deal: {}, held: true, category: 'scam' });
    expect(await api.sendDealMessage('d1', 'Venmo me first')).toBe('held');
    expect(toasts).toStrictEqual([api.HELD_TOAST]);
  });

  it('the failed-send toast is an error toast', async () => {
    const { isErrorToast } = await import('./toasts');
    const { CHAT_FAILED_TOAST } = await import('./api');
    expect(isErrorToast(CHAT_FAILED_TOAST)).toBe(true);
  });
});

describe('loading chat messages (api)', () => {
  it('marks chat messages, and keeps the newest one the other side wrote on each booked deal', async () => {
    const { api } = await app([SELLING, BUYING], [
      msg({ body: 'Deal at $20.', sender_id: 'me', created_at: '2026-12-06T09:00:00Z' }),
      msg({ body: 'Running late', chat: true, created_at: '2026-12-07T10:00:00Z' }),
      msg({ body: 'Me too', sender_id: 'me', chat: true, created_at: '2026-12-07T11:00:00Z' }),
      msg({ deal_id: 'd2', body: 'See you!', sender_id: 'me', chat: true, created_at: '2026-12-07T12:00:00Z' }),
    ]);
    await api.loadMessages('d1');
    expect(api.getDealMessages('d1')).toStrictEqual([
      { mine: true, body: 'Deal at $20.', chat: false, at: '2026-12-06T09:00:00Z' },
      { mine: false, body: 'Running late', chat: true, at: '2026-12-07T10:00:00Z' },
      { mine: true, body: 'Me too', chat: true, at: '2026-12-07T11:00:00Z' },
    ]);
    expect(api.latestChatFromOther('d1')).toBe('2026-12-07T10:00:00Z');
    expect(api.latestChatFromOther('d2')).toBeNull(); // only my own message there
  });
});

describe('the chat on the deal screen (view)', () => {
  const loaded = [
    msg({ body: 'Deal at $20. Tue 12:30 PM at the library entrance, 2nd floor works.', sender_id: 'me', created_at: '2026-12-06T09:00:00Z' }),
    msg({ body: 'Running 10 min late, sorry!', chat: true, created_at: '2026-12-07T10:00:00Z' }),
  ];

  it('the seller’s booked deal shows the composer; chat messages have no “Sent with Loopy” note', async () => {
    const { api, v, set } = await app([SELLING], loaded);
    set({ screen: 'deal', item: 'd1' });
    await api.loadMessages('d1');
    expect(v().dl).toMatchObject({ chat: true, seller: 'Ana', msgs: [{ cls: 'me', note: true }], chatMsgs: [{ cls: 'them', text: 'Running 10 min late, sorry!', note: false }] });
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { Deal } = await import('@/screens/Deal');
    const html = renderToStaticMarkup(createElement(Deal, { v: v() }));
    expect(html).toContain('<span class="flabel">Message</span><textarea class="ta"></textarea>');
    expect(html).toContain('Safety checks it before Ana sees it.');
    expect(html).toContain('>Send</button>');
  });

  it('chat messages come after the booked line, the deal’s step messages before it', async () => {
    const { api, v, set } = await app([SELLING], [
      msg({ body: 'Hi! Would you take $20?', created_at: '2026-12-06T10:00:00Z' }),
      msg({ body: 'Deal at $20.', sender_id: 'me', created_at: '2026-12-06T11:00:00Z' }),
      msg({ body: 'Running 10 min late, sorry!', chat: true, created_at: '2026-12-07T10:00:00Z' }),
    ]);
    set({ screen: 'deal', item: 'd1' });
    await api.loadMessages('d1');
    expect(v().dl.msgs.map((m) => m.text)).toStrictEqual(['Hi! Would you take $20?', 'Deal at $20.']);
    expect(v().dl.chatMsgs).toStrictEqual([{ cls: 'them', text: 'Running 10 min late, sorry!', note: false }]);
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { Deal } = await import('@/screens/Deal');
    const html = renderToStaticMarkup(createElement(Deal, { v: v() }));
    const booked = html.indexOf('Tue, Dec 8 · 12:30 PM · Library entrance, 2nd floor');
    expect(booked).toBeGreaterThan(html.indexOf('Deal at $20.'));
    expect(html.indexOf('<div class="bubble them">Running 10 min late, sorry!</div>')).toBeGreaterThan(booked);
  });

  it('the buyer’s booked deal shows the composer too; a deal before booking does not', async () => {
    const { v, set } = await app([BUYING, deal({ id: 'd3', listing_id: 'lamp', stage: 'sent', price: null })]);
    set({ screen: 'deal', item: 'book' });
    expect(v().dl).toMatchObject({ chat: true, seller: 'Ana' });
    set({ screen: 'deal', item: 'd3' });
    expect(v().dl.chat).toBeFalsy();
  });

  it('Send is disabled for blank text, and sends the trimmed text once', async () => {
    const { v, set, get } = await app([SELLING]);
    set({ screen: 'deal', item: 'd1', chatMsg: '   ' });
    expect(v().chatSendDis).toBe(true);
    set({ chatMsg: '  See you at 12:30!  ' });
    expect(v().chatSendDis).toBe(false);
    v().sendChat();
    expect(get().chatMsg).toBe('');
    await vi.waitFor(() => expect(sent()).toStrictEqual([{ deal_id: 'd1', action: 'message', message: 'See you at 12:30!' }]));
  });

  it('a send that fails puts the text back in an empty box, so Try again needs no retyping', async () => {
    const { v, set, get } = await app([SELLING]);
    reply({ error: 'not_booked' }, 409);
    set({ screen: 'deal', item: 'd1', chatMsg: 'See you at 12:30!' });
    v().sendChat();
    expect(get().chatMsg).toBe('');
    await vi.waitFor(() => expect(get().chatMsg).toBe('See you at 12:30!'));
  });

  it('a failed send never overwrites what you typed since', async () => {
    const { v, set, get, toasts } = await app([SELLING]);
    reply({ error: 'not_booked' }, 409);
    set({ screen: 'deal', item: 'd1', chatMsg: 'First' });
    v().sendChat();
    set({ chatMsg: 'Second' });
    await vi.waitFor(() => expect(toasts.length).toBe(1));
    expect(get().chatMsg).toBe('Second');
  });

  it('the ticket’s link reads “Can’t make it? Message Ana” and opens the deal', async () => {
    const { v, set, get } = await app([BUYING]);
    set({ screen: 'ticket', item: 'book' });
    expect(v().reschedLabel).toBe('Can’t make it? Message Ana');
    v().resched();
    expect(get()).toMatchObject({ screen: 'deal', item: 'book' });
  });
});

describe('“New message” in Loopy (view)', () => {
  const fromAna = [msg({ body: 'Running 10 min late, sorry!', chat: true, created_at: '2026-12-07T10:00:00Z' })];

  it('a booked deal where the other student wrote shows “New message” and counts in the badge, until you open it', async () => {
    const { api, v, set } = await app([SELLING], fromAna);
    expect(v().dealRows).toMatchObject([{ title: 'Desk lamp · $20', status: 'New message', cls: 'p-info' }]);
    expect(v().tabLoopy).toMatchObject({ hasBadge: true, badge: '1' });
    v().dealRows[0].open();
    set({ screen: 'deal', item: 'd1' });
    await api.loadMessages('d1');
    expect(v().dealRows).toMatchObject([{ status: 'Meetup', cls: 'p-ok' }]);
    expect(v().tabLoopy.hasBadge).toBe(false);
  });

  it('your own latest message never shows it', async () => {
    const { v } = await app([SELLING], [msg({ body: 'On my way', sender_id: 'me', chat: true })]);
    expect(v().dealRows).toMatchObject([{ status: 'Meetup' }]);
  });
});
