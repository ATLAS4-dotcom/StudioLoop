// Discover with a backend, through the real view() and api.ts: the seeded demo sellers' listings carry a
// "Sample" tag, the follows row shows only makers you really follow (public.follows), and an empty
// Discover (demo sellers switched off, nobody has posted) says "Nothing here yet." instead of
// "No matches". Without a backend the prototype's Discover stays exactly as it was.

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

const MAYA = demoSellers().get('Maya L.')!.id;
type Row = Record<string, unknown>;

// The seeded Discover: every ITEMS row, sold by its demo seller, plus optional real students' rows.
function seeded(extra: { cards?: Row[]; profiles?: Row[] } = {}) {
  const sellers = demoSellers();
  return fakeDb({
    listing_cards: [...ITEMS.map((it) => ({ ...itemToCardRow(it), status: 'live', seller_id: sellers.get(it.seller)!.id })), ...(extra.cards ?? [])],
    profiles: [...[...sellers.values()].map((s) => ({ id: s.id, is_demo: true })), ...(extra.profiles ?? [])],
    ratings: [],
    follows: [],
  });
}
const realCard = { ...itemToCardRow({ ...ITEMS[3], id: 'r1', t: 'Desk lamp', seller: 'Ana P.' }), status: 'live', seller_id: 'real-ana' };

async function app(start: Partial<State> = {}) {
  vi.resetModules();
  const api = await import('./api');
  const { makeActions } = await import('./actions');
  const { view } = await import('./view');
  const { initialState } = await import('./state');
  let st: State = { ...initialState(), screen: 'feed', signed: true, why: ['makers'], ...start };
  const get = () => st;
  const set = (p: Patch) => { st = { ...st, ...(typeof p === 'function' ? p(st) : p) }; };
  const a = makeActions({ get, set, later: () => {}, clearTimers: () => {} });
  api.setApiListener({ get, rerender: () => {}, toast: () => {} });
  return { api, get, set, v: () => view(st, a) };
}

describe('Discover with a backend', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://dev.example');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'pk');
  });
  afterEach(() => { vi.unstubAllEnvs(); sbCtx.client = null; });

  it('shows the loading skeleton until the first load, never the prototype’s ITEMS as if they were live', async () => {
    sbCtx.client = seeded().client;
    const { api, v } = await app();
    expect(v()).toMatchObject({ fLoad: true, fPop: false, fNone: false });
    await api.loadListings();
    expect(v()).toMatchObject({ fLoad: false, fPop: true });
  });

  it('marks demo sellers’ cards and item page “Sample”, and a real student’s not', async () => {
    sbCtx.client = seeded({ cards: [realCard], profiles: [{ id: 'real-ana', is_demo: false }] }).client;
    const { api, v, set } = await app();
    await api.loadListings();
    const cards = v().feed;
    expect(cards.find((c) => c.title === 'Beaded pearl earrings')?.sample).toBe(true);
    expect(cards.find((c) => c.title === 'Desk lamp')?.sample).toBe(false);
    set({ screen: 'item', item: 'ear' });
    expect(v().it.sample).toBe(true);
    set({ item: 'r1' });
    expect(v().it.sample).toBe(false);
    expect(v().makerSample).toBe(true);
  });

  it('says “Nothing here yet.” when there are no listings at all, and keeps “No matches” for a search', async () => {
    sbCtx.client = fakeDb({ listing_cards: [], profiles: [] }).client;
    const { api, v, set } = await app();
    await api.loadListings();
    expect(api.getListings()).toStrictEqual([]);
    expect(v()).toMatchObject({ fNone: true, fEmpty: false, fPop: false, fLoad: false });
    // The item screen still has a listing to render (the prototype's first), so nothing crashes.
    set({ screen: 'item', item: 'gone' });
    expect(v().it.title).toBe(ITEMS[0].t);
    set({ screen: 'feed', q: 'lamp' });
    expect(v()).toMatchObject({ fNone: false, fEmpty: true });
  });

  it('keeps Discover as it was when the load fails', async () => {
    sbCtx.client = fakeDb({}, { fail: ['listing_cards'] }).client;
    const { api, v } = await app();
    await api.loadListings();
    expect(api.getListings()).toStrictEqual(ITEMS);
    expect(v()).toMatchObject({ fLoad: false, fPop: true, fNone: false });
  });

  it('hides “New from makers you follow” when you follow nobody', async () => {
    sbCtx.client = seeded().client;
    const { api, v, get } = await app();
    await api.loadListings();
    expect(get().following).toStrictEqual([]);
    expect(v()).toMatchObject({ followOn: false, follows: [] });
  });

  it('Follow Maya saves her profile id, and the row shows her with her real count', async () => {
    const db = seeded();
    sbCtx.client = db.client;
    const { api, v, get, set } = await app({ screen: 'item', item: 'ear' });
    await api.syncAccount(get());
    await api.loadListings();
    expect(v().it.followLabel).toBe('+ Follow');
    v().toggleFollow();
    expect(get().following).toStrictEqual([MAYA]);
    expect(v().it.followLabel).toBe('✓ Following');
    await vi.waitFor(() => expect(db.tables.follows).toMatchObject([{ follower_id: 'me', maker_id: MAYA }]));
    set({ screen: 'feed' });
    expect(v().followOn).toBe(true);
    expect(v().follows.map((m) => m.label)).toStrictEqual(['Maya · 1 new']);
    v().follows[0].open();
    expect(get()).toMatchObject({ screen: 'maker', item: 'ear' });
    expect(await api.loadFollows()).toStrictEqual([MAYA]);
    v().toggleFollow();
    expect(get().following).toStrictEqual([]);
    await vi.waitFor(() => expect(db.tables.follows).toStrictEqual([]));
  });
});

describe('Discover without a backend (the prototype)', () => {
  afterEach(() => { sbCtx.client = null; });

  it('has no Sample tags, follows Maya, and shows the prototype’s three makers', async () => {
    const { v, get } = await app();
    expect(get().following).toStrictEqual(['maya']);
    expect(v()).toMatchObject({ fPop: true, fLoad: false, fNone: false, followOn: true, makerSample: false });
    expect(v().feed.every((c) => !c.sample)).toBe(true);
    expect(v().follows.map((m) => m.label)).toStrictEqual(['Maya · 2 new', 'Leo · 1 new', 'Nia · 3 new']);
    v().toggleFollow();
    expect(v().follows.map((m) => m.label)).toStrictEqual(['Leo · 1 new', 'Nia · 3 new']);
  });
});
