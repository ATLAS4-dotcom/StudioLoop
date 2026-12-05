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
