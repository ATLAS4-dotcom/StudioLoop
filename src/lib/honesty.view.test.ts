// Honesty of the "Loopy drafted" labels (v0.4.1): the app says Loopy drafted a message only when Claude
// wrote it (/api/loopy answered with source 'claude'). The app's own templates (the buy sheet's starter
// message, the seller's suggested reply, the ask sheet's question, the sample people's lines) are labelled
// as suggestions, and the sparkle next to a label marks Claude's draft only.
// Screens are rendered to HTML, so the test checks what a student would actually read.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, type FunctionComponent } from 'react';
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
const DRAFTED = /Loopy drafted/;
const SLOT = { key: '1-12', when: 'Tue, Dec 8 · 12:30 PM', where: 'Library entrance, 2nd floor' };
const myLamp = { ...itemToCardRow({ ...ITEMS[3], id: 'lamp', t: 'Desk lamp', price: 24, lo: 18, hi: 26, fair: '$18–$26', seller: 'Sam L.' }), status: 'live', seller_id: 'me' };
const anasBook = { ...itemToCardRow({ ...ITEMS[0], id: 'book', t: 'Biology textbook', price: 35, seller: 'Ana P.' }), status: 'live', seller_id: 'ana' };
const deal = (over: Row): Row => ({
  id: 'd1', listing_id: 'lamp', buyer_id: 'ana', seller_id: 'me', stage: 'sent', offer: 20, counter: null, price: null, msg: 'Hi! Would you take $20?',
  slots: [SLOT], slot: 0, counter_seen: false, rating: null, ended: null, expires_at: '2099-01-01T00:00:00Z', created_at: '2026-12-05T10:00:00Z', ...over,
});

// What /api/loopy answers: Claude's draft, or the fallback (no message: the sheet keeps its template).
const CLAUDE = { source: 'claude', message: 'Hi Ana! Would you take $30? We’re both free Tue at 12:30 PM.', note: 'Compared 2 listings · found 1 shared time', offer: 30, slot_key: null };
const FALLBACK = { source: 'fallback', reason: 'timeout', message: null, note: null, offer: 30, slot_key: null };
let loopyReply: unknown = FALLBACK;

beforeEach(() => {
  loopyReply = FALLBACK;
  vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(url === '/api/loopy' ? loopyReply : { deal: {}, held: false }), { status: 200 })));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); sbCtx.client = null; });

async function app(start: Partial<State>, deals: Row[] = []) {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://dev.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'pk');
  sbCtx.client = fakeDb({
    app_settings: [{ id: 1, show_demo_sellers: false }],
    listing_cards: [myLamp, anasBook],
    profiles: [{ id: 'me', user_id: 'u1', is_demo: false, display_name: 'Sam L.' }, { id: 'ana', is_demo: false, display_name: 'Ana P.' }],
    ratings: [], follows: [], listings: [], deals, messages: [],
  }).client;
  vi.resetModules();
  const api = await import('./api');
  const { makeActions } = await import('./actions');
  const { view } = await import('./view');
  const { initialState } = await import('./state');
  let st: State = { ...initialState(), signed: true, ...start };
  const get = () => st;
  const set = (p: Patch) => { st = { ...st, ...(typeof p === 'function' ? p(st) : p) }; };
  const a = makeActions({ get, set, later: () => {}, clearTimers: () => {} });
  api.setApiListener({ get, set, rerender: () => {}, toast: () => {} });
  await api.syncAccount(st);
  await api.loadListings();
  const mine = await api.loadDeals();
  if (mine) set({ deals: mine });
  return { api, get, set, v: () => view(st, a) };
}

// The same steps as the buy-sheet effect in App.tsx: ask Loopy, and show its draft if it came from Claude.
async function openBuySheet(t: Awaited<ReturnType<typeof app>>) {
  const draft = await t.api.loopyDraft('book', t.get().offer);
  if (draft) { t.api.showLoopyDraft('book', draft); t.set({ buyMsg: draft.message, buyEdited: true }); }
}

async function render(name: string, v: unknown): Promise<string> {
  const mod = (await import(name)) as Record<string, FunctionComponent<{ v: unknown }>>;
  const Comp = Object.values(mod)[0];
  return renderToStaticMarkup(createElement(Comp, { v }));
}

// The buy sheet's label line: the first .flabel, with or without the sparkle's <svg>.
const label = (html: string) => (/<div class="flabel">(.*?)<\/div>/.exec(html) as RegExpExecArray)[1];

describe('the buy sheet’s label', () => {
  const buying: Partial<State> = { screen: 'item', item: 'book', sheet: 'buy', offer: 30, buyEdited: false };

  it('the template is a starter message, with no sparkle (Loopy fell back)', async () => {
    const t = await app(buying);
    await openBuySheet(t);
    const html = await render('@/sheets/BuySheet', t.v());
    expect(label(html)).toBe('Starter message — edit it');
    expect(html).not.toMatch(DRAFTED);
  });

  it('Claude’s untouched draft is “Loopy drafted this”, with the sparkle', async () => {
    loopyReply = CLAUDE;
    const t = await app(buying);
    await openBuySheet(t);
    const html = await render('@/sheets/BuySheet', t.v());
    expect(label(html)).toMatch(/^<svg[^]*<\/svg> Loopy drafted this$/);
    expect(html).toContain('Compared 2 listings · found 1 shared time');
  });

  it('Claude’s draft the buyer edited is “Loopy drafted · you edited”', async () => {
    loopyReply = CLAUDE;
    const t = await app(buying);
    await openBuySheet(t);
    t.v().setBuyMsg({ target: { value: CLAUDE.message + ' Thanks!' } });
    expect(label(await render('@/sheets/BuySheet', t.v()))).toMatch(/^<svg[^]*<\/svg> Loopy drafted · you edited$/);
  });

  it('an edited template stays a starter message', async () => {
    const t = await app(buying);
    t.v().setBuyMsg({ target: { value: 'Hi Ana, is it still available?' } });
    expect(label(await render('@/sheets/BuySheet', t.v()))).toBe('Starter message — edit it');
  });
});

describe('no “Loopy drafted” anywhere Claude didn’t write the text', () => {
  it('the seller’s inbox card and reply are suggestions', async () => {
    const t = await app({ screen: 'loopy' }, [deal({})]);
    expect(t.v().okBody).toBe('Suggested: “Hi Ana! Could you do $22?”');
    expect(await render('@/screens/LoopyInbox', t.v())).not.toMatch(DRAFTED);
    t.v().okGo();
    const html = await render('@/screens/Deal', t.v());
    expect(html).toContain('<span class="pill p-info" style="align-self:flex-start">Suggested reply</span>');
    expect(html).not.toMatch(DRAFTED);
  });

  it('your sent messages say “Sent with Loopy · approved by you”', async () => {
    const t = await app({ screen: 'deal', item: 'book' }, [deal({ id: 'd2', listing_id: 'book', buyer_id: 'me', seller_id: 'ana', msg: 'Hi Ana! Would you take $30?' })]);
    const html = await render('@/screens/Deal', t.v());
    expect(html).toContain('Sent with Loopy · approved by you');
    expect(html).not.toMatch(DRAFTED);
  });

  it('the ask sheet’s question is a suggestion, with no sparkle', async () => {
    const t = await app({ screen: 'item', item: 'book', sheet: 'ask' });
    const html = await render('@/sheets/AskSheet', t.v());
    expect(label(html)).toBe('Suggested question');
    expect(html).not.toMatch(DRAFTED);
  });
});

describe('the pure demo (no backend: Claude never runs)', () => {
  async function demo(start: Partial<State>) {
    vi.resetModules();
    const { makeActions } = await import('./actions');
    const { view } = await import('./view');
    const { initialState } = await import('./state');
    let st: State = { ...initialState(), signed: true, ...start };
    const a = makeActions({ get: () => st, set: (p: Patch) => { st = { ...st, ...(typeof p === 'function' ? p(st) : p) }; }, later: () => {}, clearTimers: () => {} });
    return { v: () => view(st, a), a };
  }

  it('Leo’s offer, his reply card, the off-campus card and the buy sheet never say “Loopy drafted”', async () => {
    const inbox = await demo({ screen: 'loopy' });
    expect(inbox.v().okBody).toBe('Suggested: “Yes, navy works! I can do $22 since navy yarn costs more.”');
    expect(await render('@/screens/LoopyInbox', inbox.v())).not.toMatch(DRAFTED);
    expect(await render('@/screens/Deal', (await demo({ screen: 'deal', item: 'leo', leo: 'offer' })).v())).not.toMatch(DRAFTED);
    const bio = await demo({ screen: 'deal', item: 'bio' });
    bio.a.setDeal('bio', { stage: 'accepted', offer: 33, price: 34, counter: 34, counterSeen: true, msg: 'Hi Andre!', slots: bio.a.slotsFor({ '1-12': 1, '2-12': 1 }), slot: 0 });
    const offCampus = await render('@/screens/Deal', bio.v());
    expect(offCampus).toContain('Suggested: “I can only meet on campus. The booked spot works for me.”');
    expect(offCampus).not.toMatch(DRAFTED);
    const sheet = await render('@/sheets/BuySheet', (await demo({ screen: 'item', item: 'bio', sheet: 'buy', offer: 33 })).v());
    expect(label(sheet)).toBe('Starter message — edit it');
  });
});
