// Real-only mode (Phase 1): with a backend and app_settings.show_demo_sellers off, the app shows no sample
// people, no sample inbox and no sample stats, only real data or the prototype's own empty, loading and
// error states. With the switch on, the judges' demo stays as it was. Runs through the real view() and api.ts.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../../test/helpers/fakeDb';
import type { Patch } from './store';
import type { State } from './state';
import { itemToCardRow } from './algo/rows';
import { demoSellers } from './algo/seed';
import { ITEMS } from './mock';
import { createElement, type FunctionComponent } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// With a backend the buy sheet's meetup slots come from /api/slots (B2); one shared slot per listing.
async function shareSlots(api: { loadSlots: (id: string) => Promise<void> }, listingId: string) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).startsWith('/api/slots')
    ? new Response(JSON.stringify({ slots: [{ key: '1-12', when: 'Tue, Dec 8 · 12:30 PM', where: 'Library entrance, 2nd floor' }] }), { status: 200 })
    : new Response('{}', { status: 503 }))));
  await api.loadSlots(listingId);
}

const sbCtx = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./supabase/client', () => ({ browserSupabase: () => sbCtx.client }));
vi.mock('./account', () => ({ ensureSession: async () => 'u1', syncAccountWith: async () => 'me', sessionEmailWith: async () => 'ana.perez@stu.bmcc.cuny.edu' }));

type Row = Record<string, unknown>;
const sellers = demoSellers();
const demoCards = ITEMS.map((it) => ({ ...itemToCardRow(it), status: 'live', seller_id: sellers.get(it.seller)!.id }));
const demoProfiles = [...sellers.values()].map((s) => ({ id: s.id, is_demo: true }));
const realCard = { ...itemToCardRow({ ...ITEMS[3], id: 'r1', t: 'Desk lamp', seller: 'Ana P.' }), status: 'live', seller_id: 'real-ana' };

// What RLS returns with the switch off (no demo cards) or on (the seeded ones too).
function db(on: boolean, extra: { cards?: Row[]; deals?: Row[] } = {}, opts: { fail?: string[] } = {}) {
  return fakeDb({
    app_settings: [{ id: 1, show_demo_sellers: on }],
    listing_cards: [...(on ? demoCards : []), ...(extra.cards ?? [])],
    profiles: [...(on ? demoProfiles : []), { id: 'real-ana', is_demo: false }, { id: 'me', user_id: 'u1', is_demo: false }],
    ratings: [],
    follows: [],
    deals: extra.deals ?? [],
    listings: [],
  }, opts);
}

async function app(start: Partial<State> = {}) {
  vi.resetModules();
  const api = await import('./api');
  const { makeActions } = await import('./actions');
  const { view } = await import('./view');
  const { initialState } = await import('./state');
  let st: State = { ...initialState(), screen: 'feed', signed: true, ...start };
  const get = () => st;
  const set = (p: Patch) => { st = { ...st, ...(typeof p === 'function' ? p(st) : p) }; };
  const timers: number[] = [];
  const a = makeActions({ get, set, later: (ms: number) => { timers.push(ms); }, clearTimers: () => {} });
  api.setApiListener({ get, set, rerender: () => {}, toast: () => {} });
  return { api, a, get, set, timers, v: () => view(st, a) };
}

describe('the browser follows the demo switch', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://dev.example');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'pk');
  });
  afterEach(() => { vi.unstubAllEnvs(); sbCtx.client = null; });

  it('reads the switch with Discover’s load; unknown counts as off', async () => {
    sbCtx.client = db(true).client;
    const { api } = await app();
    expect(api.demoSellersOn()).toBe(false);
    await api.loadListings();
    expect(api.demoSellersOn()).toBe(true);
    sbCtx.client = db(false).client;
    await api.loadListings();
    expect(api.demoSellersOn()).toBe(false);
  });

  it('an unreadable switch counts as off', async () => {
    sbCtx.client = db(true, {}, { fail: ['app_settings'] }).client;
    const { api } = await app();
    await api.loadListings();
    expect(api.demoSellersOn()).toBe(false);
  });

  it('a failed first load shows Discover’s error state, never the prototype’s ITEMS, and Try again reloads', async () => {
    sbCtx.client = db(false, { cards: [realCard] }, { fail: ['listing_cards'] }).client;
    const { api, v } = await app();
    await api.loadListings();
    expect(api.getListings()).toStrictEqual([]);
    expect(v()).toMatchObject({ fErr: true, fPop: false, fLoad: false });
    sbCtx.client = db(false, { cards: [realCard] }).client;
    v().retry();
    expect(v()).toMatchObject({ fLoad: true, fErr: false });
    await vi.waitFor(() => expect(v()).toMatchObject({ fPop: true, fErr: false }));
    expect(v().feed.map((c) => c.title)).toStrictEqual(['Desk lamp']);
  });

  it('a failed reload keeps the listings it already has', async () => {
    sbCtx.client = db(false, { cards: [realCard] }).client;
    const { api, v } = await app();
    await api.loadListings();
    sbCtx.client = db(false, {}, { fail: ['listing_cards'] }).client;
    await api.loadListings();
    expect(v()).toMatchObject({ fPop: true, fErr: false });
  });

  it('the stand-in for a missing listing is blank, never Andre’s book', async () => {
    sbCtx.client = db(false).client;
    const { api } = await app();
    await api.loadListings();
    const it = api.fallbackListing();
    expect(it.seller).toBe('');
    expect(it.t).toBe('');
    expect(ITEMS.map((x) => x.id)).not.toContain(it.id);
  });

  it('Manage never falls back to the sample hat', async () => {
    sbCtx.client = db(false).client;
    const { api, v, get } = await app({ screen: 'manage', mgId: 'nope' });
    await api.syncAccount(get());
    await api.loadStudio();
    expect(v().mg.title).toBe('');
  });

  it('your deals load with a status: loading, then ready, or error with Try again', async () => {
    sbCtx.client = db(false).client;
    const { api, get } = await app();
    expect(api.getDealsStatus()).toBe('loading');
    await api.syncAccount(get());
    await api.loadDeals();
    expect(api.getDealsStatus()).toBe('ready');
    sbCtx.client = db(false, {}, { fail: ['deals'] }).client;
    await api.loadDeals();
    expect(api.getDealsStatus()).toBe('error');
    sbCtx.client = db(false).client;
    await api.retryDeals();
    expect(api.getDealsStatus()).toBe('ready');
  });
});

// Names and claims from the prototype's sample data that must never reach a real-only screen.
const FAKE = ['Leo', 'Nia', 'Maya', 'Andre', 'Kiara', 'Ari P', 'Sam T', 'Devon', 'new_acct_22', 'Jasmine', 'similar sales', 'found online', 'Bucket hat', 'Lab goggles'];

describe('Loopy and the tabs with the demo sellers switched off', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://dev.example');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'pk');
  });
  afterEach(() => { vi.unstubAllEnvs(); sbCtx.client = null; });

  // A signed-in real student, after the app's start-up loads.
  async function signedIn(on: boolean, extra: { cards?: Row[]; deals?: Row[] } = {}, start: Partial<State> = {}) {
    sbCtx.client = db(on, extra).client;
    const t = await app({ first: 'Ana', last: 'Perez', major: 'Nursing (NUR)', why: ['buy', 'makers'], interests: ['Art'], ...start });
    await t.api.syncAccount(t.get());
    await t.api.loadListings();
    await t.api.loadStudio();
    await t.api.restoreAccount();
    const deals = await t.api.loadDeals();
    if (deals) t.set((st) => ({ deals: { ...deals, ...st.deals } }));
    return t;
  }

  it('shows Loopy’s skeleton until your deals load, then “No deals yet”, with no badge and no sample deals', async () => {
    sbCtx.client = db(false).client;
    const t = await app({ screen: 'loopy' });
    expect(t.v()).toMatchObject({ lLoad: true, lPop: false, lEmpty: false });
    await t.api.syncAccount(t.get());
    await t.api.loadListings();
    await t.api.loadDeals();
    expect(t.v()).toMatchObject({ lLoad: false, lEmpty: true, lPop: false, hasOk: false, dealRows: [] });
    expect(t.v().tabLoopy.hasBadge).toBe(false);
  });

  it('shows Loopy’s error card when your deals can’t load, and Try again reloads them', async () => {
    const t = await signedIn(false, {}, { screen: 'loopy' });
    sbCtx.client = db(false, {}, { fail: ['deals'] }).client;
    await t.api.loadDeals();
    expect(t.v()).toMatchObject({ lErr: true, lLoad: false, lPop: false });
    sbCtx.client = db(false).client;
    t.v().retry();
    await vi.waitFor(() => expect(t.v()).toMatchObject({ lEmpty: true, lErr: false }));
  });

  it('lists your real deal, counts only real deals in the badge, and skips a deal whose listing is hidden', async () => {
    const deals = [
      { listing_id: 'r1', buyer_id: 'me', stage: 'sent', offer: 38, counter: null, price: null, msg: 'Hi Ana!', slots: [], slot: 0, counter_seen: false, rating: null },
      { listing_id: 'bio', buyer_id: 'me', stage: 'counter', offer: 33, counter: 34, price: null, msg: 'Hi Andre!', slots: [], slot: 0, counter_seen: false, rating: null },
    ];
    const t = await signedIn(false, { cards: [realCard], deals }, { screen: 'loopy' });
    expect(t.v().dealRows.map((r) => r.who)).toStrictEqual(['Ana P. · you’re buying']);
    expect(t.v()).toMatchObject({ lPop: true, hasOk: false });
    expect(t.v().tabLoopy.hasBadge).toBe(false);
  });

  it('an offer on a real student’s listing gets no simulated reply', async () => {
    const t = await signedIn(false, { cards: [realCard] }, { screen: 'item', item: 'r1', offer: 38, slot: 0, buyEdited: false, sheet: 'buy', free: { '1-12': 1 } });
    await shareSlots(t.api, 'r1');
    t.timers.length = 0;
    t.v().sendBuy();
    expect(t.get().screen).toBe('loopy');
    expect(t.timers).not.toContain(2200);
    expect(t.get().deals.r1.stage).toBe('sent');
  });

  it('renders Discover, Loopy, Studio, Settings and the tab bar with no sample people or claims', async () => {
    const t = await signedIn(false, { cards: [realCard] });
    const screens: [string, string, Partial<State>][] = [
      ['@/screens/Discover', 'Discover', { screen: 'feed' }],
      ['@/screens/LoopyInbox', 'LoopyInbox', { screen: 'loopy' }],
      ['@/screens/Studio', 'Studio', { screen: 'studio' }],
      ['@/screens/Settings', 'Settings', { screen: 'settings' }],
      ['@/components/TabBar', 'TabBar', { screen: 'loopy' }],
    ];
    for (const [path, name, at] of screens) {
      t.set(at);
      const Comp = (await import(path))[name] as FunctionComponent<{ v: unknown }>;
      const html = renderToStaticMarkup(createElement(Comp, { v: t.v() }));
      for (const word of FAKE) expect(html, name + ' shows “' + word + '”').not.toContain(word);
    }
  });
});

describe('the judges’ demo with the demo sellers switched on', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://dev.example');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'pk');
  });
  afterEach(() => { vi.unstubAllEnvs(); sbCtx.client = null; });

  it('keeps Leo’s offer, the badge, and the Leo and Nia rows', async () => {
    sbCtx.client = db(true).client;
    const t = await app({ screen: 'loopy' });
    await t.api.syncAccount(t.get());
    await t.api.loadListings();
    await t.api.loadDeals();
    expect(t.v()).toMatchObject({ lPop: true, hasOk: true, okTitle: 'Leo offered $20 for your bucket hat' });
    expect(t.v().tabLoopy).toMatchObject({ hasBadge: true, badge: '1' });
    expect(t.v().dealRows.map((r) => r.who)).toStrictEqual(['Leo T. · you’re selling', 'Nia B. · you bought · Nov 20']);
  });

  it('a Sample listing still gets the simulated reply; a real one does not', async () => {
    sbCtx.client = db(true, { cards: [realCard] }).client;
    const t = await app({ screen: 'item', item: 'bio', offer: 33, slot: 0, buyEdited: false, sheet: 'buy', free: { '1-12': 1 } });
    await t.api.syncAccount(t.get());
    await t.api.loadListings();
    await t.api.restoreAccount(); // a verified email session, so Send goes straight out
    await shareSlots(t.api, 'bio');
    await shareSlots(t.api, 'r1');
    t.v().sendBuy();
    expect(t.get().screen).toBe('loopy');
    expect(t.timers).toContain(2200);
    t.timers.length = 0;
    t.set({ screen: 'item', item: 'r1', offer: 38, sheet: 'buy' });
    t.v().sendBuy();
    expect(t.timers).not.toContain(2200);
  });
});

describe('the post flow with the demo sellers switched off', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://dev.example');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'pk');
  });
  afterEach(() => { vi.unstubAllEnvs(); sbCtx.client = null; });

  async function reviewing(on: boolean) {
    sbCtx.client = db(on).client;
    const t = await app({ screen: 'post2', ptype: 'diy', photos: 1 });
    await t.api.loadListings();
    // No Claude draft (no uploaded photo here): the review screen opens with the fallback.
    const d = t.api.getDraft('diy');
    t.set({ screen: 'post3', dTitle: d.t, dDesc: d.d, dPrice: d.p });
    return t;
  }

  it('a failed draft is blank with an honest line, and Publish waits for a title', async () => {
    const t = await reviewing(false);
    expect(t.v()).toMatchObject({ dTitle: '', dDesc: '', dWhy: 'Loopy couldn’t draft this one. Write the title and description yourself.', titleMissing: true });
    t.v().publish();
    expect(t.get().screen).toBe('post3');
    t.set({ dTitle: 'Clay mug' });
    expect(t.v().titleMissing).toBe(false);
  });

  it('claims no photo check: the Safety line and the drafting step say only what runs', async () => {
    const t = await reviewing(false);
    expect(t.v().safetyLine).toBe('✓ Allowed item · ✓ Meetups at BMCC spots only');
    expect(t.v().draftSteps[1].text).toBe('Checking the rules (Safety)');
    for (const [path, name, at] of [['@/screens/PostReview', 'PostReview', { screen: 'post3' }], ['@/screens/PostDrafting', 'PostDrafting', { screen: 'post2' }]] as [string, string, Partial<State>][]) {
      t.set(at);
      const Comp = (await import(path))[name] as FunctionComponent<{ v: unknown }>;
      const html = renderToStaticMarkup(createElement(Comp, { v: t.v() }));
      for (const word of FAKE) expect(html, name + ' shows “' + word + '”').not.toContain(word);
    }
  });

  it('switched on, the review screen is the prototype’s', async () => {
    const t = await reviewing(true);
    expect(t.v()).toMatchObject({ dTitle: 'Crochet bucket hat, sage green', titleMissing: false, safetyLine: '✓ Photos not found online · ✓ Allowed item · ✓ Meetups at BMCC spots only' });
    expect(t.v().draftSteps[1].text).toBe('Checking photos online (Safety)');
  });
});

// The bookstore prices and library reserves (LADDER, public.books) are unverified prototype numbers, so
// they are demo data: with the demo sellers off, no ladder, no bookstore price and no saving against it.
describe('bookstore and library data with the demo sellers switched off', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://dev.example');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'pk');
  });
  afterEach(() => { vi.unstubAllEnvs(); sbCtx.client = null; });

  const bookCard = { ...itemToCardRow({ ...ITEMS[0], id: 'rb', seller: 'Ana P.' }), status: 'live', seller_id: 'real-ana' };
  const BOOKSTORE = /bookstore|reserve|\$142|\$109|under the/i;

  async function searching(on: boolean) {
    sbCtx.client = db(on, { cards: [bookCard] }).client;
    const t = await app({ q: 'BIO 210' });
    await t.api.loadListings();
    return t;
  }

  it('a course search lists real copies but shows no library or bookstore ladder', async () => {
    const t = await searching(false);
    expect(t.v()).toMatchObject({ ladOn: false, ladder: [], feedTitle: '1 listing for BIO 210' });
    expect(JSON.stringify(t.v())).not.toMatch(BOOKSTORE);
    const { Discover } = await import('@/screens/Discover');
    expect(renderToStaticMarkup(createElement(Discover as FunctionComponent<{ v: unknown }>, { v: t.v() }))).not.toMatch(BOOKSTORE);
  });

  it('a counter-offer on a textbook says nothing about the bookstore', async () => {
    const t = await searching(false);
    t.set({ screen: 'deal', item: 'rb', deals: { rb: { stage: 'counter', offer: 33, counter: 34, msg: 'Hi Ana!' } } });
    expect(t.v().dl.storeNote).toBe('');
    expect(JSON.stringify(t.v())).not.toMatch(BOOKSTORE);
  });

  it('“About this demo” has no bookstore line, since nothing shows one', async () => {
    const { demoNoteItems } = await import('./demoNote');
    expect(demoNoteItems(false).join(' ')).not.toMatch(BOOKSTORE);
  });

  it('switched on, the ladder and the bookstore saving are the prototype’s', async () => {
    const t = await searching(true);
    expect(t.v().ladOn).toBe(true);
    expect(t.v().ladder.map((r) => r.title)).toStrictEqual(['Library reserve copy', 'Andre K.’s used copy', 'BMCC bookstore, new']);
    t.set({ screen: 'deal', item: 'bio', deals: { bio: { stage: 'counter', offer: 33, counter: 34, msg: 'Hi Andre!' } } });
    expect(t.v().dl.storeNote).toBe(' and $108 under the bookstore');
  });
});
