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

const sbCtx = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./supabase/client', () => ({ browserSupabase: () => sbCtx.client }));
vi.mock('./account', () => ({ ensureSession: async () => 'u1', syncAccountWith: async () => 'me' }));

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
