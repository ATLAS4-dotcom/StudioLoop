// Studio from real data, through the real view(): a new user sees zeros, "no rating yet" and the empty
// state; a seller sees their own listings, sold count, earnings and average rating; the Manage screen
// starts from the saved row and saves to it. Supabase is a fakeDb; each test gets a fresh api.ts.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../../test/helpers/fakeDb';
import type { Patch } from './store';
import type { State } from './state';

const sbCtx = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./supabase/client', () => ({ browserSupabase: () => sbCtx.client }));
vi.mock('./account', () => ({ ensureSession: async () => 'u1', syncAccountWith: async () => 'me' }));

const listing = (id: string, title: string, status: string, price: number, seller = 'me') =>
  ({ id, seller_id: seller, kind: 'diy', title, price, tile: '#E0EAD8', ic: 'hat', status, mto: true, in_review: false });

// A fresh api.ts (its caches are module state), a state holder like store.tsx, and the real actions.
async function app(signedIn: boolean) {
  vi.resetModules();
  const api = await import('./api');
  const { makeActions } = await import('./actions');
  const { view } = await import('./view');
  const { initialState } = await import('./state');
  let st: State = { ...initialState(), signed: true, screen: 'studio', ds: 'populated' };
  const get = () => st;
  const set = (p: Patch) => { st = { ...st, ...(typeof p === 'function' ? p(st) : p) }; };
  const a = makeActions({ get, set, later: () => {}, clearTimers: () => {} });
  api.setApiListener({ get, rerender: () => {}, toast: () => {} });
  if (signedIn) { await api.syncAccount(st); await api.loadStudio(); }
  return { api, get, set, v: () => view(st, a), a };
}

let db: ReturnType<typeof fakeDb>;
beforeEach(() => {
  vi.stubGlobal('window', {});
  db = fakeDb({ listings: [], deals: [], ratings: [] });
  sbCtx.client = db.client;
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('Studio for a new user', () => {
  it('shows 0 sold, $0 earned, no rating yet, and the empty state; no prototype works', async () => {
    const { v } = await app(true);
    expect(v()).toMatchObject({ stEmpty: true, stPop: false, stLoad: false, stErr: false, nListed: '0', nSold: '0', earned: '$0', rating: '–', ratingLabel: 'no\u00a0rating\u00a0yet' });
    expect(v().works).toStrictEqual([]);
  });

  it('builds the specialty line from the interests chosen in onboarding', async () => {
    const { v, set } = await app(true);
    expect(v().specialty).toBe(' · Crochet & Textbooks');
    set({ interests: ['Jewelry', 'Art', 'Tech'] });
    expect(v().specialty).toBe(' · Jewelry & Art');
    set({ interests: [] });
    expect(v().specialty).toBe('');
  });

  it('shows the loading skeleton until the account has synced, and the error state if it never does', async () => {
    const { v, api } = await app(false);
    expect(v()).toMatchObject({ stLoad: true, stPop: false, stEmpty: false });
    await api.loadStudio(); // no profile: the account sync failed
    expect(v()).toMatchObject({ stErr: true, stLoad: false, stPop: false });
    await api.retryStudio(); // Try again: syncs, then loads
    expect(v()).toMatchObject({ stEmpty: true, stErr: false });
  });
});

describe('Studio for a seller', () => {
  beforeEach(() => {
    db.tables.listings.push(
      listing('l1', 'Beaded bracelet', 'live', 12), listing('l2', 'Granny-square cardigan', 'sold', 45),
      listing('l3', 'Polymer clay earrings', 'paused', 9), listing('x1', 'Someone else’s lamp', 'live', 20, 'other'),
    );
    db.tables.deals.push({ listing_id: 'l1', seller_id: 'me' }, { listing_id: 'l1', seller_id: 'me' }, { listing_id: 'x1', seller_id: 'other' });
    db.tables.ratings.push({ ratee_id: 'me', stars: 5 }, { ratee_id: 'me', stars: 4 }, { ratee_id: 'other', stars: 1 });
  });

  it('lists only your own listings, with real sold, earned and rating', async () => {
    const { v, set } = await app(true);
    expect(v()).toMatchObject({ stPop: true, stEmpty: false, nListed: '2', nSold: '1', earned: '$45', rating: '4.5', ratingLabel: '★ rating' });
    expect(v().works.map((w) => w.title + ' · ' + w.meta)).toStrictEqual(['Beaded bracelet · Made to order', 'Polymer clay earrings · Paused']);
    set({ stTab: 'sold' });
    expect(v().works.map((w) => w.title)).toStrictEqual(['Granny-square cardigan']);
  });

  it('a listing Safety holds shows the “In review” tag (pill p-wait) in place of its stock line', async () => {
    db.tables.listings.push({ ...listing('l4', 'Vintage lamp', 'live', 30), mto: false, in_review: true });
    const { v } = await app(true);
    const cards = v().works.map((w) => [w.title, w.meta, w.metaCls]);
    expect(cards).toContainEqual(['Vintage lamp', 'In review', 'pill p-wait']);
    expect(cards).toContainEqual(['Beaded bracelet', 'Made to order', 'meta']);
  });

  it('Manage starts from the saved row and saves changes to it', async () => {
    const { v, get } = await app(true);
    v().works[0].open();
    expect(get().mgId).toBe('l1');
    expect(v().mg).toMatchObject({ title: 'Beaded bracelet', price: '12', deals: '2', views: '0', status: 'Live' });
    v().mgUp();
    expect(v().mg.price).toBe('13');
    await new Promise((resolve) => setTimeout(resolve, 0)); // saveListing waits for any publish first
    expect(db.tables.listings[0]).toMatchObject({ id: 'l1', price: 13, mto: true, status: 'live' });
    v().mgSold();
    expect(v()).toMatchObject({ nSold: '2', earned: '$58' });
  });
});

describe('Studio without a backend', () => {
  it('stays the prototype (sample works and stats), like Discover’s ITEMS', async () => {
    sbCtx.client = null;
    const { v } = await app(false);
    expect(v()).toMatchObject({ stPop: true, nSold: '8', earned: '$212', rating: '4.8', ratingLabel: '★ rating', specialty: ' · Crochet & textiles' });
    expect(v().works[0].title).toBe('Crochet bucket hat');
  });
});

// Your own listings in Discover: the prototype shows your posts there (seller "You"; tapping opens
// Manage). With a backend they come from your saved listings, so they survive a reload or a new device.
describe('your own listings in Discover', () => {
  it('shows your saved live listings as yours, and leaves out paused, sold and held ones', async () => {
    db.tables.listings.push(
      { ...listing('l1', 'Beaded bracelet', 'live', 12), cat: 'Jewelry', course: null },
      { ...listing('l2', 'Calc textbook', 'live', 30), kind: 'book', cat: 'MAT 206', course: 'MAT 206' },
      { ...listing('l3', 'Paused lamp', 'paused', 10), cat: 'Dorm', course: null },
      { ...listing('l4', 'Sold hat', 'sold', 15), cat: 'Hats', course: null },
      { ...listing('l5', 'Held one', 'live', 9), cat: 'Hats', course: null, in_review: true },
    );
    db.tables.listing_cards = []; // nobody else sells anything
    const { v, set, get, api } = await app(true);
    await api.loadListings();
    set({ screen: 'feed', chip: 'all', q: '' });
    const feed = v().feed as { title: string; meta: string; open: () => void }[];
    expect(feed.map((x) => x.title).sort()).toStrictEqual(['Beaded bracelet', 'Calc textbook']);
    expect(feed.every((x) => x.meta.startsWith('You · '))).toBe(true);
    // Discover's chips are All, DIY and Used: a textbook is a used item, so it shows under Used.
    expect((v().chips as { label: string }[]).map((c) => c.label)).toStrictEqual(['All', 'DIY', 'Used']);
    set({ chip: 'used' });
    expect((v().feed as { title: string }[]).map((x) => x.title)).toStrictEqual(['Calc textbook']);
    expect(v().feedTitle).toBe('1 result');
    set({ chip: 'diy' });
    expect((v().feed as { title: string }[]).map((x) => x.title)).toStrictEqual(['Beaded bracelet']);
    set({ chip: 'all' });
    (v().feed as { title: string; open: () => void }[]).filter((x) => x.title === 'Beaded bracelet')[0].open();
    expect(get()).toMatchObject({ screen: 'manage', mgId: 'l1' });
  });
});

describe('refreshing without a reload (v0.4.1)', () => {
  it('a Studio refresh that fails keeps the Studio on screen', async () => {
    db.tables.listings.push(listing('l1', 'Beaded bracelet', 'live', 12));
    const { v, api } = await app(true);
    expect(v()).toMatchObject({ stPop: true, nListed: '1' });
    sbCtx.client = fakeDb(db.tables, { fail: ['listings'] }).client; // the network drops during a refresh
    await api.loadStudio();
    expect(v()).toMatchObject({ stPop: true, stErr: false, nListed: '1' });
  });

  it('an item you posted this session shows as Sold at the agreed price once Studio and your deals refresh', async () => {
    const { fakeStorage, stubPhotoEncoding } = await import('../../test/helpers/photos');
    stubPhotoEncoding();
    sbCtx.client = { ...(db.client as object), storage: fakeStorage().storage };
    db.tables.profiles = [{ id: 'me', user_id: 'u1', is_demo: false, display_name: 'Sam L.' }, { id: 'ana', is_demo: false, display_name: 'Ana P.' }];
    db.tables.messages = [];
    // A fresh Response per call: Studio's load also asks /api/portfolio (v0.5), and a body reads only once.
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response(JSON.stringify({ id: 'db1', in_review: false }))));
    const { v, api, set } = await app(true);
    // Publish "Desk lamp" at $24, as the review screen's Publish does.
    const posted = { id: 'p1', k: 'used' as const, t: 'Desk lamp', cat: 'Dorm', p: 24, tile: '#F1F1F4', ic: 'bag' as const };
    api.pickPostPhoto(0, new File(['x'], 'p.jpg', { type: 'image/jpeg' }));
    await new Promise((r) => setTimeout(r, 0));
    api.publishListing(posted);
    await new Promise((r) => setTimeout(r, 0));
    set({ posted: [posted], mg: { p1: { price: 24, mto: false, paused: false, sold: false } } });
    expect(v()).toMatchObject({ nListed: '1', nSold: '0', earned: '$0' });
    // Ana buys it for $20: the database marks it sold and stores the finished deal and her rating.
    db.tables.listings.push({ ...listing('db1', 'Desk lamp', 'sold', 24), kind: 'used', cat: 'Dorm', course: null });
    db.tables.deals.push({ id: 'd1', listing_id: 'db1', buyer_id: 'ana', seller_id: 'me', stage: 'done', offer: 18, counter: 20, price: 20, msg: null, slots: [], slot: 0, counter_seen: true, rating: 5, ended: null, expires_at: null, created_at: '2026-12-05T10:00:00Z' });
    db.tables.ratings.push({ ratee_id: 'me', stars: 5 });
    await api.loadDeals();
    await api.loadStudio();
    expect(v()).toMatchObject({ nListed: '0', nSold: '1', earned: '$20', rating: '5.0' });
    set({ stTab: 'sold' });
    expect(v().works.map((w) => w.title + ' · ' + w.meta)).toStrictEqual(['Desk lamp · Sold']);
  });
});

describe('Discover picks up a classmate’s new listing on its next load', () => {
  it('without a reload', async () => {
    const { itemToCardRow } = await import('./algo/rows');
    const { ITEMS } = await import('./mock');
    db.tables.listing_cards = [];
    db.tables.profiles = [{ id: 'me', user_id: 'u1', is_demo: false }, { id: 'ye', is_demo: false }];
    db.tables.app_settings = [{ id: 1, show_demo_sellers: false }];
    const { v, api, set } = await app(true);
    await api.loadListings();
    set({ screen: 'feed', chip: 'all', q: '' });
    expect(v()).toMatchObject({ fLoad: false, fErr: false });
    expect(v().feed).toStrictEqual([]);
    db.tables.listing_cards.push({ ...itemToCardRow({ ...ITEMS[3], id: 'chair', t: 'Desk chair', price: 30, seller: 'Ye A.' }), status: 'live', seller_id: 'ye' });
    await api.loadListings(); // what Discover's poll or the window's focus does
    expect((v().feed as { title: string }[]).map((x) => x.title)).toStrictEqual(['Desk chair']);
  });
});
