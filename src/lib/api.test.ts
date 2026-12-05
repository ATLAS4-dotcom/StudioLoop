// Browser-side tests for api.ts (fetch, timers and Supabase faked): the listing Safety flag, publishing
// through /api/listings and the review hold, offers through /api/deals and the held toast, loading
// Discover and your deals, saving changes, the draft fallback, and Loopy's per-offer cache.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../../test/helpers/fakeDb';

// The browser Supabase client: truthy by default (signed-in browser); a fakeDb where a test reads tables.
const sbCtx = vi.hoisted(() => ({ client: {} as unknown }));
vi.mock('./supabase/client', () => ({ browserSupabase: () => sbCtx.client }));
vi.mock('./account', () => ({ ensureSession: async () => 'u1', syncAccountWith: async () => 'me' }));

import {
  dealOutcome, getDraft, getListing, getListings, HELD_TOAST, listingFlag, listingHeld, loadDeals, loadListings, loopyDraft, loopyNote,
  pickPostPhoto, postPhotoUrl, publishListing, requestDraft, resetPost, RETRY_MS, REVIEW_TOAST, saveDeal, saveListing, sendOffer, setApiListener,
  showLoopyDraft, syncAccount,
} from './api';
import { itemToCardRow } from './algo/rows';
import { DRAFTS, ITEMS } from './mock';
import { initialState } from './state';

const reply = (body: unknown, ok = true) => new Response(JSON.stringify(body), { status: ok ? 200 : 500 });
let fetchMock: ReturnType<typeof vi.fn>;
let rerender: ReturnType<typeof vi.fn<() => void>>, toast: ReturnType<typeof vi.fn<(t: string) => void>>;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', {});
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  rerender = vi.fn<() => void>(); toast = vi.fn<(t: string) => void>();
  setApiListener({ get: () => ({ ...initialState(), item: 'bio' }), rerender, toast });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); setApiListener(null); });

describe('listingFlag (view.ts bannedHit)', () => {
  it('matches the BANNED list at once, like the prototype', () => {
    expect(listingFlag('Crochet bucket hat + vape pen case', '')?.[0]).toBe('vape');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('asks /api/safety once the typing stops, then shows Claude’s words in the banner', async () => {
    fetchMock.mockResolvedValue(reply({ verdict: 'block', category: 'prohibited_item', phrase: 'brass knuckles' }));
    expect(listingFlag('Vintage brass', 'x')).toBeNull();
    expect(listingFlag('Vintage brass knuck', 'x')).toBeNull();
    expect(listingFlag('Vintage brass knuckles', 'x')).toBeNull();
    await vi.advanceTimersByTimeAsync(800);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toStrictEqual({ kind: 'listing', text: 'Vintage brass knuckles x' });
    expect(rerender).toHaveBeenCalledTimes(1);
    expect(listingFlag('Vintage brass knuckles', 'x')?.[0]).toBe('brass knuckles');
  });

  it('does not raise the “can’t be sold” banner for other categories, or when the check fails', async () => {
    fetchMock.mockResolvedValueOnce(reply({ verdict: 'block', category: 'scam', phrase: 'deposit' })).mockResolvedValueOnce(reply({}, false));
    listingFlag('Tote, deposit first', '');
    await vi.advanceTimersByTimeAsync(800);
    listingFlag('Lamp', 'clean');
    await vi.advanceTimersByTimeAsync(800);
    expect(listingFlag('Tote, deposit first', '')).toBeNull();
    expect(listingFlag('Lamp', 'clean')).toBeNull();
    await vi.advanceTimersByTimeAsync(2000);
    expect(fetchMock).toHaveBeenCalledTimes(2); // cached: no retry loop
    expect(rerender).not.toHaveBeenCalled();
  });
});

describe('a block with no quotable phrase', () => {
  it('still raises the banner, quoting the title', async () => {
    fetchMock.mockResolvedValue(reply({ verdict: 'block', category: 'prohibited_item', phrase: '' }));
    listingFlag('Leftover pills from my prescription', 'ask me');
    await vi.advanceTimersByTimeAsync(800);
    expect(listingFlag('Leftover pills from my prescription', 'ask me')?.[0]).toBe('Leftover pills from my prescription');
  });
});

describe('publishListing (/api/listings and the review hold)', () => {
  const post = (id: string, t: string) => ({ id, k: 'used' as const, t, cat: 'Dorm', p: 20, tile: '#E6ECEA', ic: 'lamp' as const });
  const withDraft = (dTitle: string, dDesc: string) => setApiListener({ get: () => ({ ...initialState(), dTitle, dDesc }), rerender, toast });
  const byUrl = (routes: Record<string, () => Promise<Response>>) => fetchMock.mockImplementation((url: string) => routes[url]());

  it('sends the review screen’s listing and holds it out of Discover when the server puts it in review', async () => {
    byUrl({ '/api/listings': async () => reply({ id: 'l1', in_review: true }) });
    withDraft('Desk', 'Pick up at my place');
    const listing = post('p1', 'Desk');
    expect(publishListing(listing)).toBe(listing);
    await vi.advanceTimersByTimeAsync(0);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toStrictEqual({
      kind: 'used', title: 'Desk', descr: 'Pick up at my place', price: 20, lo: DRAFTS.used.lo, hi: DRAFTS.used.hi, cat: 'Dorm',
      tile: '#E6ECEA', ic: 'lamp', mto: false, paths: [],
    });
    expect(listingHeld('p1')).toBe(true);
    expect(toast).toHaveBeenCalledWith(REVIEW_TOAST);
    expect(REVIEW_TOAST).toBe('Safety is reviewing this listing. It goes live once approved.');
  });

  it('keeps a refused listing (422) out of Discover without the review toast; a clean one goes straight through', async () => {
    byUrl({ '/api/listings': async () => new Response(JSON.stringify({ error: 'blocked' }), { status: 422 }) });
    withDraft('Keychain', 'Novelty, decorative');
    publishListing(post('p2', 'Keychain'));
    await vi.advanceTimersByTimeAsync(0);
    expect(listingHeld('p2')).toBe(true);
    byUrl({ '/api/listings': async () => reply({ id: 'l3', in_review: false }) });
    withDraft('Floor lamp', 'Works fine');
    publishListing(post('p3', 'Floor lamp'));
    await vi.advanceTimersByTimeAsync(0);
    expect(listingHeld('p3')).toBe(false);
    expect(toast).not.toHaveBeenCalled();
  });

  it('holds at once when the review screen already has a non-allow verdict, toasts once, and lets the server reverse it', async () => {
    byUrl({
      '/api/safety': async () => reply({ verdict: 'review', category: 'off_campus', phrase: 'my dorm' }),
      '/api/listings': async () => reply({ id: 'l5', in_review: true }),
    });
    withDraft('Shelf', 'Grab it from my dorm');
    listingFlag('Shelf', 'Grab it from my dorm');
    await vi.advanceTimersByTimeAsync(800);
    publishListing(post('p5', 'Shelf'));
    expect(listingHeld('p5')).toBe(true); // before the route answers
    await vi.advanceTimersByTimeAsync(0);
    expect(toast).toHaveBeenCalledTimes(1);
    byUrl({ '/api/listings': async () => reply({ id: 'l6', in_review: false }) });
    publishListing(post('p6', 'Shelf'));
    expect(listingHeld('p6')).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(listingHeld('p6')).toBe(false); // the server's verdict wins
  });

  it('falls back to the review screen’s own Safety verdict when the route can’t be reached', async () => {
    byUrl({
      '/api/safety': async () => reply({ verdict: 'block', category: 'scam', phrase: 'deposit' }),
      '/api/listings': async () => { throw new Error('offline'); },
    });
    withDraft('Mini fridge', 'Send a deposit to hold it');
    publishListing(post('p4', 'Mini fridge'));
    await vi.advanceTimersByTimeAsync(RETRY_MS);
    expect(listingHeld('p4')).toBe(true);
    expect(toast).toHaveBeenCalledWith(REVIEW_TOAST);
  });

  it('retries once after a rate limit or server error, so a passing failure does not lose the listing', async () => {
    let tries = 0;
    byUrl({ '/api/listings': async () => (++tries === 1 ? new Response('{}', { status: 429 }) : reply({ id: 'db-p5', in_review: false })) });
    withDraft('Desk lamp', 'Works fine.');
    publishListing(post('p5', 'Desk lamp'));
    await vi.advanceTimersByTimeAsync(RETRY_MS);
    expect(tries).toBe(2);
    expect(listingHeld('p5')).toBe(false);
  });

  it('does not retry a final answer (422: it can’t be sold)', async () => {
    byUrl({ '/api/listings': async () => new Response('{"error":"blocked"}', { status: 422 }) });
    withDraft('Hunting knife', 'Sharp.');
    publishListing(post('p6', 'Hunting knife'));
    await vi.advanceTimersByTimeAsync(RETRY_MS * 2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(listingHeld('p6')).toBe(true);
  });
});

describe('loadListings / loadDeals / saveDeal / saveListing (Supabase)', () => {
  let db: ReturnType<typeof fakeDb>;
  beforeEach(() => {
    db = fakeDb({
      listing_cards: [
        ...ITEMS.map((it) => ({ ...itemToCardRow(it), status: 'live', seller_id: 'seller-' + it.id })),
        { ...itemToCardRow({ ...ITEMS[0], id: 'mine', t: 'My own copy' }), status: 'live', seller_id: 'me' },
      ],
      deals: [
        { listing_id: 'bio', buyer_id: 'me', stage: 'counter', offer: 33, counter: 34, price: null, msg: 'Hi Andre!', slots: [], slot: 0, counter_seen: false, rating: null },
        { listing_id: 'tote', buyer_id: 'someone', stage: 'sent', offer: 27, counter: null, price: null, msg: null, slots: [], slot: 0, counter_seen: false, rating: null },
      ],
      listings: [{ id: 'l9', price: 20, mto: false, status: 'live' }],
      profiles: ITEMS.map((it) => ({ id: 'seller-' + it.id, is_demo: true })),
    });
    sbCtx.client = db.client;
  });
  afterEach(() => { sbCtx.client = {}; });

  it('a real seller shows “New seller” until rated, then their real average; demo sellers keep the seed', async () => {
    const fresh = { ...itemToCardRow({ ...ITEMS[3], id: 'new1', t: 'Desk lamp' }), seller_rating: 5, seller_sold: 0, status: 'live', seller_id: 'real-1' };
    const rated = { ...itemToCardRow({ ...ITEMS[3], id: 'new2', t: 'Floor lamp' }), seller_rating: 5, seller_sold: 0, status: 'live', seller_id: 'real-2' };
    db.tables.listing_cards.push(fresh, rated);
    db.tables.profiles.push({ id: 'real-1', is_demo: false }, { id: 'real-2', is_demo: false });
    db.tables.ratings = [{ ratee_id: 'real-2', stars: 5 }, { ratee_id: 'real-2', stars: 4 }, { ratee_id: 'seller-bio', stars: 1 }];
    await loadListings();
    expect(getListing('new1')?.smeta).toBe('BMCC · New seller');
    expect(getListing('new2')?.smeta).toBe('BMCC · ★ 4.5 · 2 items sold');
    expect(getListing('bio')).toStrictEqual(ITEMS[0]);
  });

  it('never shows the stored 5.0: a seller the lookup can’t confirm as demo counts as real; a failed lookup keeps Discover as it was', async () => {
    db.tables.profiles = [];
    await loadListings();
    expect(getListing('bio')?.smeta).toBe('BMCC · New seller');
    sbCtx.client = fakeDb({ listing_cards: db.tables.listing_cards }, { fail: ['profiles'] }).client;
    db.tables.profiles = ITEMS.map((it) => ({ id: 'seller-' + it.id, is_demo: true }));
    await loadListings();
    expect(getListing('bio')?.smeta).toBe('BMCC · New seller');
  });

  it('swaps Discover to the live rows (which map back to ITEMS) and leaves out your own once signed in', async () => {
    await loadListings();
    expect(getListings().map((x) => x.id)).toStrictEqual([...ITEMS.map((x) => x.id), 'mine']);
    expect(rerender).toHaveBeenCalled();
    await syncAccount(initialState());
    await loadListings();
    expect(getListings()).toStrictEqual(ITEMS);
    expect(getListing('mine')).toBeUndefined();
  });

  it('keeps what Discover has when the load fails', async () => {
    sbCtx.client = fakeDb({}, { fail: ['listing_cards'] }).client;
    await loadListings();
    expect(getListings()).toStrictEqual(ITEMS);
  });

  it('loads only your deals, in the prototype’s shape', async () => {
    await syncAccount(initialState());
    expect(await loadDeals()).toStrictEqual({ bio: { stage: 'counter', offer: 33, counter: 34, msg: 'Hi Andre!', slots: [], slot: 0, counterSeen: false } });
  });

  it('saves the columns the browser may write, once the deal’s request has finished', async () => {
    await syncAccount(initialState());
    saveDeal('bio', { stage: 'accepted', price: 34, counterSeen: true, msg: 'ignored', offer: 99 });
    await vi.advanceTimersByTimeAsync(0);
    const update = db.writes.filter((w) => w.table === 'deals')[0].row;
    expect(update).toMatchObject({ stage: 'accepted', price: 34, counter_seen: true, offer: 33, msg: 'Hi Andre!' });
    saveDeal('bio', { msg: 'only a message' });
    await vi.advanceTimersByTimeAsync(0);
    expect(db.writes.filter((w) => w.table === 'deals')).toHaveLength(1);
  });

  it('on a real student’s listing, never saves a simulated reply (stage, counter, price, rating)', async () => {
    db.tables.listing_cards.push({ ...itemToCardRow({ ...ITEMS[3], id: 'real-l', t: 'Desk lamp' }), status: 'live', seller_id: 'real-s' });
    db.tables.profiles.push({ id: 'real-s', is_demo: false });
    db.tables.deals.push({ listing_id: 'real-l', buyer_id: 'me', stage: 'sent', offer: 18, counter: null, price: null, msg: 'Hi!', slots: [], slot: 0, counter_seen: false, rating: null });
    await syncAccount(initialState());
    await loadListings();
    saveDeal('real-l', { stage: 'counter', counter: 19 }); // sim.ts: the seller "countered"
    saveDeal('real-l', { stage: 'accepted', price: 19, counterSeen: true, slot: 1, rating: 5 });
    await vi.advanceTimersByTimeAsync(0);
    const writes = db.writes.filter((w) => w.table === 'deals').map((w) => w.row);
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ stage: 'sent', price: null, counter: null, rating: null, counter_seen: true, slot: 1 });
  });

  it('a Manage change made before /api/listings answers waits for the row instead of being dropped', async () => {
    fetchMock.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(reply({ id: 'l9', in_review: false })), 3000)));
    setApiListener({ get: () => ({ ...initialState(), dTitle: 'Floor lamp', dDesc: 'Works fine' }), rerender, toast });
    publishListing({ id: 'p10', k: 'used', t: 'Floor lamp', cat: 'Dorm', p: 20, tile: '#E6ECEA', ic: 'lamp' });
    saveListing('p10', { price: 20, mto: false, paused: false, sold: true }); // marked sold a second after publishing
    await vi.advanceTimersByTimeAsync(0);
    expect(db.writes.filter((w) => w.table === 'listings')).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(3000);
    expect(db.tables.listings[0]).toStrictEqual({ id: 'l9', price: 20, mto: false, status: 'sold' });
  });

  it('saves Manage changes only for listings published this session', async () => {
    saveListing('p404', { price: 18, mto: false, paused: true, sold: false });
    await vi.advanceTimersByTimeAsync(0);
    expect(db.writes).toHaveLength(0);
    fetchMock.mockResolvedValue(reply({ id: 'l9', in_review: false }));
    setApiListener({ get: () => ({ ...initialState(), dTitle: 'Floor lamp', dDesc: 'Works fine' }), rerender, toast });
    publishListing({ id: 'p9', k: 'used', t: 'Floor lamp', cat: 'Dorm', p: 20, tile: '#E6ECEA', ic: 'lamp' });
    await vi.advanceTimersByTimeAsync(0);
    saveListing('p9', { price: 18, mto: false, paused: true, sold: false });
    await vi.advanceTimersByTimeAsync(0);
    expect(db.tables.listings[0]).toStrictEqual({ id: 'l9', price: 18, mto: false, status: 'paused' });
  });
});

describe('sendOffer (/api/deals)', () => {
  it('returns the deal at once and toasts when Safety holds the message', async () => {
    fetchMock.mockResolvedValue(reply({ held: true }));
    const deal = { stage: 'sent' as const, offer: 33, msg: 'gift card first', slot: 0 };
    expect(sendOffer(deal)).toBe(deal);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toStrictEqual({ listing_id: 'bio', offer: 33, message: 'gift card first', slot: 0 });
    expect(await dealOutcome('bio')).toBe(true);
    expect(toast).toHaveBeenCalledWith(HELD_TOAST);
    expect(HELD_TOAST).toBe('Loopy held this message: it breaks the Safety rules.');
  });

  it('a failed request is not a hold: the prototype’s simulated reply goes ahead', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    sendOffer({ stage: 'sent', offer: 33, msg: 'hi', slot: 0 });
    await vi.advanceTimersByTimeAsync(RETRY_MS);
    expect(await dealOutcome('bio')).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(toast).not.toHaveBeenCalled();
    expect(await dealOutcome('tote')).toBe(false);
  });

  it('retries once after a 503, then uses the server’s answer', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 503 })).mockResolvedValueOnce(reply({ held: true }));
    sendOffer({ stage: 'sent', offer: 33, msg: 'gift card first', slot: 0 });
    await vi.advanceTimersByTimeAsync(RETRY_MS);
    expect(await dealOutcome('bio')).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('getDraft / requestDraft (view.ts dType)', () => {
  it('is the prototype’s sample draft until Claude’s arrives', () => {
    resetPost();
    expect(getDraft('book')).toBe(DRAFTS.book);
    expect(getDraft('used')).toBe(DRAFTS.used);
  });

  it('with no uploaded photos it asks nothing and the sample draft stays', async () => {
    resetPost();
    expect(await requestDraft('diy')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(getDraft('diy')).toBe(DRAFTS.diy);
  });
});

describe('loopyDraft (buy sheet)', () => {
  it('asks once per listing and offer, and returns Claude’s message', async () => {
    fetchMock.mockResolvedValue(reply({ source: 'claude', message: 'Hi Kiara! Would you take $27?', note: 'Found 2 shared times', offer: 27, slot_key: '1-12' }));
    const a = loopyDraft('tote', 27), b = loopyDraft('tote', 27);
    expect(await a).toStrictEqual({ message: 'Hi Kiara! Would you take $27?', note: 'Found 2 shared times', offer: 27, slot_key: '1-12' });
    expect(await b).toStrictEqual(await a);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('a fallback or a failure leaves the prototype’s message (null)', async () => {
    fetchMock.mockResolvedValueOnce(reply({ source: 'fallback', message: null, offer: 14, slot_key: null })).mockRejectedValueOnce(new Error('offline'));
    expect(await loopyDraft('eng', 14)).toBeNull();
    expect(await loopyDraft('ear', 15)).toBeNull();
  });
});

describe('pickPostPhoto / postPhotoUrl (photo slots)', () => {
  let n = 0;
  const photo = (type = 'image/jpeg') => new File(['x'], 'p.jpg', { type });
  const withPhotos = (photos: number) => setApiListener({ get: () => ({ ...initialState(), photos }), rerender, toast });
  beforeEach(() => {
    n = 0;
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:test/' + ++n);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {}); // the upload itself fails here: no Supabase client
  });
  afterEach(() => { resetPost(); vi.restoreAllMocks(); });

  it('shows the chosen file in the slot it filled, and rerenders', () => {
    withPhotos(1);
    pickPostPhoto(0, photo());
    expect(postPhotoUrl(0)).toBe('blob:test/1');
    expect(rerender).toHaveBeenCalled();
  });

  it('puts a file picked from a later empty slot in the slot that just filled (slots fill in order)', () => {
    withPhotos(1);
    pickPostPhoto(2, photo());
    expect(postPhotoUrl(0)).toBe('blob:test/1');
    expect(postPhotoUrl(2)).toBe('');
  });

  it('replaces a slot’s photo, ignores non-images, and forgets everything on resetPost', () => {
    withPhotos(2);
    pickPostPhoto(1, photo());
    pickPostPhoto(1, photo());
    expect(postPhotoUrl(1)).toBe('blob:test/2');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test/1');
    pickPostPhoto(0, photo('application/pdf'));
    expect(postPhotoUrl(0)).toBe('');
    resetPost();
    expect(postPhotoUrl(1)).toBe('');
  });
});

describe('loopyNote (the line under “Loopy drafted this”)', () => {
  const draft = { message: 'Hi Andre! Would you take $33?', note: 'Checked 3 options · found 2 shared times', offer: 33, slot_key: '1-12' };
  afterEach(() => showLoopyDraft('bio', null));

  it('shows only while Claude’s draft for this listing and offer is in the box', () => {
    expect(loopyNote('bio', 33)).toBe('');
    showLoopyDraft('bio', draft);
    expect(loopyNote('bio', 33)).toBe('Checked 3 options · found 2 shared times');
    expect(loopyNote('bio', 32)).toBe('');
    expect(loopyNote('tote', 33)).toBe('');
    showLoopyDraft('bio', null);
    expect(loopyNote('bio', 33)).toBe('');
  });

  it('is empty when the tools reported nothing', () => {
    showLoopyDraft('bio', { ...draft, note: null });
    expect(loopyNote('bio', 33)).toBe('');
  });
});
