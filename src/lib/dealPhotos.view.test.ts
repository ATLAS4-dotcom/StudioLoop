// Tests for listing photos on deal tiles (approved exception, 2026-12-06): Loopy's deal rows and the deal
// screen's header show the listing's first photo cover-fit, like Discover and Studio cards, and keep the
// colour and icon when the listing has none. Supabase and Storage are faked.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../../test/helpers/fakeDb';
import { fakeStorage } from '../../test/helpers/photos';
import type { Patch } from './store';
import type { State } from './state';
import { itemToCardRow } from './algo/rows';
import { ICON, ITEMS } from './mock';

const sbCtx = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./supabase/client', () => ({ browserSupabase: () => sbCtx.client }));
vi.mock('./account', () => ({ ensureSession: async () => 'u1', syncAccountWith: async () => 'me', sessionEmailWith: async () => 'sam.lee@stu.bmcc.cuny.edu' }));

type Row = Record<string, unknown>;
const SLOT = { key: '1-12', when: 'Tue, Dec 8 · 12:30 PM', where: 'Library entrance, 2nd floor' };
// My live lamp (Discover loads it), and Ana's book, reserved for me, so only loadDeals() loads it.
const myLamp = { ...itemToCardRow({ ...ITEMS[3], id: 'lamp', t: 'Desk lamp', price: 24, lo: 18, hi: 26, fair: '$18–$26', seller: 'Sam L.' }), status: 'live', seller_id: 'me' };
const anasBook = { ...itemToCardRow({ ...ITEMS[0], id: 'book', t: 'Biology textbook', price: 35, seller: 'Ana P.' }), status: 'reserved', seller_id: 'ana' };
const deal = (over: Row): Row => ({
  id: 'd1', listing_id: 'lamp', buyer_id: 'ana', seller_id: 'me', stage: 'booked', offer: 20, counter: null, price: 20, msg: 'Hi! Would you take $20?',
  slots: [SLOT], slot: 0, slot_key: '1-12', meet_on: '2099-12-08', counter_seen: false, rating: null, ended: null, expires_at: '2099-01-01T00:00:00Z', created_at: '2026-12-05T10:00:00Z', ...over,
});
const BUYING = deal({ id: 'd2', listing_id: 'book', buyer_id: 'me', seller_id: 'ana', offer: 33, price: 33 });
const SELLING = deal({});
const BOOK_PHOTO = 'ana/book-0.jpg', LAMP_PHOTO = 'me/lamp-0.jpg';
const signedUrl = (path: string) => expect.stringMatching(new RegExp('^https://signed\\.test/' + path.replace(/[./]/g, '\\$&') + '\\?v=\\d+$'));

async function app(photos: Row[]) {
  const db = fakeDb({
    app_settings: [{ id: 1, show_demo_sellers: false }],
    listing_cards: [myLamp, anasBook],
    profiles: [{ id: 'me', user_id: 'u1', is_demo: false, display_name: 'Sam L.' }, { id: 'ana', is_demo: false, display_name: 'Ana P.' }],
    ratings: [], follows: [], listings: [], deals: [SELLING, BUYING], messages: [], deal_codes: [], questions: [], question_messages: [],
    listing_photos: photos,
  });
  const store = fakeStorage();
  sbCtx.client = Object.assign(db.client as object, { storage: store.storage });
  vi.resetModules();
  const api = await import('./api');
  const { makeActions } = await import('./actions');
  const { view } = await import('./view');
  const { initialState } = await import('./state');
  let st: State = { ...initialState(), screen: 'loopy', signed: true };
  const get = () => st;
  const set = (p: Patch) => { st = { ...st, ...(typeof p === 'function' ? p(st) : p) }; };
  const a = makeActions({ get, set, later: () => {}, clearTimers: () => {} });
  api.setApiListener({ get, set, rerender: () => {}, toast: () => {} });
  await api.syncAccount(st);
  await api.loadListings();
  const mine = await api.loadDeals();
  if (mine) set({ deals: mine });
  return { api, set, store, v: () => view(st, a) };
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://dev.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'pk');
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));
  vi.stubGlobal('localStorage', (() => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } }; })());
  vi.stubGlobal('Image', class { onerror: (() => void) | null = null; src = ''; });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); sbCtx.client = null; });

describe('listing photos on deal tiles (view)', () => {
  it('a deal on a listing Discover doesn’t load (reserved) still shows its photo: loadDeals signs it', async () => {
    const { v, set } = await app([{ listing_id: 'book', path: BOOK_PHOTO, position: 0 }]);
    await vi.waitFor(() => expect(v().dealRows.find((r) => r.title.startsWith('Biology textbook'))?.photo).toEqual(signedUrl(BOOK_PHOTO)));
    set({ screen: 'deal', item: 'book' });
    expect(v().dl.photo).toEqual(signedUrl(BOOK_PHOTO));
  });

  it('your own listing’s photo shows on its seller row and the seller’s deal screen', async () => {
    const { v, set } = await app([{ listing_id: 'lamp', path: LAMP_PHOTO, position: 0 }]);
    await vi.waitFor(() => expect(v().dealRows.find((r) => r.title.startsWith('Desk lamp'))?.photo).toEqual(signedUrl(LAMP_PHOTO)));
    set({ screen: 'deal', item: 'd1' });
    expect(v().dl.photo).toEqual(signedUrl(LAMP_PHOTO));
  });

  it('a listing with no photo keeps its colour and icon, with no photo', async () => {
    const { v, set } = await app([]);
    const row = v().dealRows.find((r) => r.title.startsWith('Biology textbook'));
    expect(row).toMatchObject({ photo: '', tile: anasBook.tile, icon: ICON[ITEMS[0].ic] });
    set({ screen: 'deal', item: 'book' });
    expect(v().dl).toMatchObject({ photo: '', tile: anasBook.tile, icon: ICON[ITEMS[0].ic] });
  });

  it('the deal screen and the Loopy row draw the photo cover-fit; without one, the same tile as before', async () => {
    const { v, set } = await app([{ listing_id: 'book', path: BOOK_PHOTO, position: 0 }]);
    await vi.waitFor(() => expect(v().dealRows.find((r) => r.title.startsWith('Biology textbook'))?.photo).toBeTruthy());
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { Deal } = await import('@/screens/Deal');
    const { DealRow } = await import('@/components/DealRow');
    const withPhoto = v().dealRows.find((r) => r.title.startsWith('Biology textbook'))!;
    const rowHtml = renderToStaticMarkup(createElement(DealRow, { d: withPhoto }));
    expect(rowHtml).toContain('background-image:url(&quot;https://signed.test/' + BOOK_PHOTO);
    expect(rowHtml).toContain('background-size:cover');
    set({ screen: 'deal', item: 'book' });
    const dealHtml = renderToStaticMarkup(createElement(Deal, { v: v() }));
    expect(dealHtml).toContain('background-image:url(&quot;https://signed.test/' + BOOK_PHOTO);
    const noPhoto = renderToStaticMarkup(createElement(DealRow, { d: { ...withPhoto, photo: '' } }));
    expect(noPhoto).toContain('background-size:26px');
    expect(noPhoto).not.toContain('url(&quot;');
  });
});
