// Browser-side tests for api.ts (fetch, timers and Supabase faked): the listing Safety flag, publishing
// through /api/listings and the review hold, offers through /api/deals and the held toast, loading
// Discover and your deals, saving changes, the draft fallback, and Loopy's per-offer cache.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../../test/helpers/fakeDb';
import { fakeStorage, stubPhotoEncoding } from '../../test/helpers/photos';

// The browser Supabase client: truthy by default (signed-in browser); a fakeDb where a test reads tables.
const sbCtx = vi.hoisted(() => ({ client: {} as unknown }));
vi.mock('./supabase/client', () => ({ browserSupabase: () => sbCtx.client }));
vi.mock('./account', () => ({ ensureSession: async () => 'u1', syncAccountWith: async () => 'me' }));

import {
  dealOutcome, FOLLOW_FAILED_TOAST, getDraft, getListing, getSellerDeals, getListings, HELD_TOAST, listingFlag, listingHeld, loadDeals, loadListings, loopyDraft, loopyNote, NO_PHOTO_TOAST, photoFor,
  hasPostPhoto, pickPostPhoto, postPhotoUrl, publishListing, removePostPhoto, requestDraft, resetPost, RETRY_MS, REVIEW_TOAST, saveDeal, saveListing, sendOffer, setApiListener,
  showLoopyDraft, syncAccount,
} from './api';
import { itemToCardRow } from './algo/rows';
import { DRAFTS, ITEMS } from './mock';
import { initialState, type State } from './state';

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
  // Every listing needs a photo (T1): each test starts with one uploaded.
  beforeEach(async () => {
    stubPhotoEncoding();
    sbCtx.client = { storage: fakeStorage().storage, from: () => ({ insert: async () => ({ error: null }) }) };
    pickPostPhoto(0, new File(['x'], 'p.jpg', { type: 'image/jpeg' }));
    await vi.advanceTimersByTimeAsync(0);
  });
  afterEach(() => { resetPost(); sbCtx.client = {}; });

  it('sends the review screen’s listing and holds it out of Discover when the server puts it in review', async () => {
    byUrl({ '/api/listings': async () => reply({ id: 'l1', in_review: true }) });
    withDraft('Desk', 'Pick up at my place');
    const listing = post('p1', 'Desk');
    expect(publishListing(listing)).toBe(listing);
    await vi.advanceTimersByTimeAsync(0);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toStrictEqual({
      kind: 'used', title: 'Desk', descr: 'Pick up at my place', price: 20, lo: DRAFTS.used.lo, hi: DRAFTS.used.hi, cat: 'Dorm',
      tile: '#E6ECEA', ic: 'lamp', mto: false, paths: [expect.stringMatching(/^u1\/.+\.jpg$/)],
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

  it('never sends a post whose photo did not upload: kept out of Discover, and the seller is asked to add it again', async () => {
    resetPost();
    withDraft('Desk', 'Solid wood');
    publishListing(post('p7', 'Desk'));
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(listingHeld('p7')).toBe(true);
    expect(toast).toHaveBeenCalledWith(NO_PHOTO_TOAST);
    expect(NO_PHOTO_TOAST).toBe('Your photo didn’t upload. Add it again.');
  });

  it('treats the server’s 422 no_photo the same way, without the review toast', async () => {
    byUrl({ '/api/listings': async () => new Response('{"error":"no_photo"}', { status: 422 }) });
    withDraft('Desk', 'Solid wood');
    publishListing(post('p8', 'Desk'));
    await vi.advanceTimersByTimeAsync(0);
    expect(listingHeld('p8')).toBe(true);
    expect(toast).toHaveBeenCalledWith(NO_PHOTO_TOAST);
    expect(toast).not.toHaveBeenCalledWith(REVIEW_TOAST);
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
        { id: 'd-bio', listing_id: 'bio', buyer_id: 'me', seller_id: 'seller-bio', stage: 'counter', offer: 33, counter: 34, price: null, msg: 'Hi Andre!', slots: [], slot: 0, counter_seen: false, rating: null, created_at: '2026-12-05T10:00:00Z' },
        { id: 'd-tote', listing_id: 'tote', buyer_id: 'someone', seller_id: 'seller-tote', stage: 'sent', offer: 27, counter: null, price: null, msg: null, slots: [], slot: 0, counter_seen: false, rating: null, created_at: '2026-12-05T10:00:00Z' },
        { id: 'd-mine', listing_id: 'mine', buyer_id: 'ana', seller_id: 'me', stage: 'sent', offer: 30, counter: null, price: null, msg: 'Hi! Would you take $30?', slots: [], slot: 0, counter_seen: false, rating: null, created_at: '2026-12-05T11:00:00Z' },
      ],
      listings: [{ id: 'l9', price: 20, mto: false, status: 'live' }],
      profiles: [...ITEMS.map((it) => ({ id: 'seller-' + it.id, is_demo: true })), { id: 'ana', is_demo: false, display_name: 'Ana P.' }],
    });
    sbCtx.client = db.client;
  });
  afterEach(() => { resetPost(); sbCtx.client = {}; });
  // A post with one uploaded photo, recorded in this test's listing_photos table.
  const withUploadedPhoto = async () => {
    stubPhotoEncoding();
    Object.assign(db.client as object, { storage: fakeStorage().storage });
    pickPostPhoto(0, new File(['x'], 'p.jpg', { type: 'image/jpeg' }));
    await vi.advanceTimersByTimeAsync(0);
  };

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

  it('loads your buying deals in the prototype’s shape, and your selling deals with the buyer’s name', async () => {
    await syncAccount(initialState());
    expect(await loadDeals()).toStrictEqual({ bio: { stage: 'counter', offer: 33, counter: 34, msg: 'Hi Andre!', slots: [], slot: 0, counterSeen: false, id: 'd-bio' } });
    expect(getSellerDeals()).toMatchObject([{ id: 'd-mine', listingId: 'mine', buyerName: 'Ana P.', listing: { id: 'mine', t: 'My own copy' }, deal: { stage: 'sent', offer: 30 } }]);
  });

  it('an offer past its 72 hours shows as expired on read', async () => {
    db.tables.deals[0].stage = 'sent';
    db.tables.deals[0].expires_at = '2026-12-01T00:00:00Z';
    await syncAccount(initialState());
    expect((await loadDeals())!.bio).toMatchObject({ stage: 'cancelled', ended: 'expired' });
  });

  it('a deal step goes to /api/deals/action (never a table write), then the database’s word comes back', async () => {
    let st: State = { ...initialState(), deals: { bio: { stage: 'counter', offer: 33, counter: 34, id: 'd-bio' } } };
    setApiListener({ get: () => st, set: (p) => { st = { ...st, ...p }; }, rerender, toast });
    await syncAccount(initialState());
    fetchMock.mockResolvedValue(reply({ deal: { id: 'd-bio' }, held: false }));
    saveDeal('bio', { stage: 'accepted', price: 34, counterSeen: true }, 'accept_counter');
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/deals/action');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toStrictEqual({ deal_id: 'd-bio', action: 'accept_counter' });
    expect(db.writes.filter((w) => w.table === 'deals')).toStrictEqual([]);
    saveDeal('bio', { msg: 'no step: stays on screen' });
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('a refused step shows “Couldn’t save. Try again.” and puts the stored stage back on screen', async () => {
    let st: State = { ...initialState(), deals: { bio: { stage: 'accepted', offer: 33, counter: 34, price: 34, id: 'd-bio' } } };
    setApiListener({ get: () => st, set: (p) => { st = { ...st, ...p }; }, rerender, toast });
    await syncAccount(initialState());
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: 'bad_transition' }), { status: 409 }));
    saveDeal('bio', { stage: 'accepted', price: 34 }, 'accept_counter');
    await vi.advanceTimersByTimeAsync(0);
    expect(toast).toHaveBeenCalledWith(FOLLOW_FAILED_TOAST);
    expect(st.deals.bio.stage).toBe('counter');
  });

  it('a Manage change made before /api/listings answers waits for the row instead of being dropped', async () => {
    fetchMock.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(reply({ id: 'l9', in_review: false })), 3000)));
    setApiListener({ get: () => ({ ...initialState(), dTitle: 'Floor lamp', dDesc: 'Works fine' }), rerender, toast });
    await withUploadedPhoto();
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
    await withUploadedPhoto();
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
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toStrictEqual({ listing_id: 'bio', offer: 33, message: 'gift card first', slot: 0, slot_key: null });
    expect(await dealOutcome('bio')).toBe(true);
    expect(toast).toHaveBeenCalledWith(HELD_TOAST);
    expect(HELD_TOAST).toBe('Loopy held this message: it breaks the Safety rules.');
  });

  // 'bio' is a demo seller's Sample listing here (loaded above). A real student's listing instead gets
  // the failure toast and leaves the deal screen (deals.view.test.ts).
  it('a failed request on a Sample listing is not a hold: the prototype’s simulated reply goes ahead', async () => {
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

describe('photoFor (listing photos on cards, T1)', () => {
  let db: ReturnType<typeof fakeDb>, store: ReturnType<typeof fakeStorage>;
  let images: { onerror: (() => void) | null; src: string }[];
  // api.ts keeps its photo cache for the whole file, so each test uses its own listings and paths.
  let k = 0, r1 = '', r2 = '', path = '';
  const card = (id: string) => ({ ...itemToCardRow({ ...ITEMS[3], id, t: 'Planter ' + id }), status: 'live', seller_id: 'real-1' });
  beforeEach(() => {
    k += 1; r1 = 'r1-' + k; r2 = 'r2-' + k; path = 'u9/first-' + k + '.jpg';
    images = [];
    vi.stubGlobal('Image', class { onerror: (() => void) | null = null; set src(u: string) { images.push({ onerror: this.onerror, src: u }); } });
    db = fakeDb({
      listing_cards: [card(r1), card(r2), { ...itemToCardRow(ITEMS[0]), status: 'live', seller_id: 'seller-bio' }],
      profiles: [{ id: 'real-1', is_demo: false }, { id: 'seller-bio', is_demo: true }],
      ratings: [],
      listing_photos: [
        { listing_id: r1, path: 'u9/second-' + k + '.jpg', position: 1 },
        { listing_id: r1, path, position: 0 },
      ],
    });
    store = fakeStorage();
    sbCtx.client = Object.assign(db.client as object, { storage: store.storage });
  });
  afterEach(() => { sbCtx.client = {}; });

  it('signs the first photo of every loaded listing in one call; a listing without one (a sample) keeps its tile', async () => {
    await loadListings();
    await vi.advanceTimersByTimeAsync(0);
    expect(store.signed).toStrictEqual([[path]]);
    expect(photoFor(r1)).toBe(store.signed.length ? 'https://signed.test/' + path + '?v=1' : '');
    expect(photoFor(r2)).toBe('');
    expect(photoFor('bio')).toBe('');
  });

  it('signs again after 8 minutes, batched, and keeps showing the old URL meanwhile', async () => {
    await loadListings();
    await vi.advanceTimersByTimeAsync(0);
    const first = photoFor(r1);
    vi.setSystemTime(Date.now() + 8 * 60 * 1000);
    expect(photoFor(r1)).toBe(first);
    expect(photoFor(r1)).toBe(first);
    await vi.advanceTimersByTimeAsync(0);
    expect(store.signed).toStrictEqual([[path], [path]]);
    expect(photoFor(r1)).not.toBe(first);
  });

  it('when a photo fails to load it is signed again once; if that fails too the tile comes back (no loop)', async () => {
    await loadListings();
    await vi.advanceTimersByTimeAsync(0);
    expect(images).toHaveLength(1);
    images[0].onerror!();
    await vi.advanceTimersByTimeAsync(0);
    expect(store.signed).toHaveLength(2);
    expect(images).toHaveLength(2);
    images[1].onerror!();
    await vi.advanceTimersByTimeAsync(0);
    expect(store.signed).toHaveLength(2);
    expect(photoFor(r1)).toBe('');
  });
});

describe('removePostPhoto (the ✕ on Add photos, T2)', () => {
  let db: ReturnType<typeof fakeDb>, store: ReturnType<typeof fakeStorage>;
  let photos = 0;
  const set = vi.fn((p: { photos?: number }) => { if (p.photos !== undefined) photos = p.photos; });
  const pick = async (slot: number) => { pickPostPhoto(slot, new File(['x'], 'p.jpg', { type: 'image/jpeg' })); await vi.advanceTimersByTimeAsync(0); };
  const rows = () => db.tables.listing_photos.map((r) => [r.path, r.position]);
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://dev.example');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'pk');
    stubPhotoEncoding();
    photos = 0; set.mockClear();
    db = fakeDb({ listing_photos: [] });
    store = fakeStorage();
    // At the moment a file is removed, its row must already be gone.
    store.bucket.remove.mockImplementation(async (paths: string[]) => {
      for (const p of paths) expect(db.tables.listing_photos.some((r) => r.path === p)).toBe(false);
      store.removed.push(...paths);
      return { data: [], error: null };
    });
    sbCtx.client = Object.assign(db.client as object, { storage: store.storage });
    setApiListener({ get: () => ({ ...initialState(), photos }), set, rerender, toast });
  });
  afterEach(() => { resetPost(); sbCtx.client = {}; vi.unstubAllEnvs(); });

  it('removes the middle photo: its row, then its file; the others move up and renumber 0, 1', async () => {
    await pick(0); await pick(1); await pick(2);
    expect(photos).toBe(3);
    const [a, b, c] = store.uploaded;
    expect(rows()).toStrictEqual([[a, 0], [b, 1], [c, 2]]);
    const third = postPhotoUrl(2);
    removePostPhoto(1);
    expect(photos).toBe(2);
    expect(postPhotoUrl(1)).toBe(third);
    expect(postPhotoUrl(2)).toBe('');
    await vi.advanceTimersByTimeAsync(0);
    expect(store.removed).toStrictEqual([b]);
    expect(rows()).toStrictEqual([[a, 0], [c, 1]]);
  });

  it('removing the first photo makes the next one position 0; removing the last leaves nothing to publish', async () => {
    await pick(0); await pick(1);
    const [, b] = store.uploaded;
    removePostPhoto(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(rows()).toStrictEqual([[b, 0]]);
    expect(hasPostPhoto()).toBe(true);
    removePostPhoto(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(rows()).toStrictEqual([]);
    expect(photos).toBe(0);
    expect(hasPostPhoto()).toBe(false);
  });

  it('a file chosen for a filled slot replaces it, and the replaced upload is deleted', async () => {
    await pick(0);
    const [first] = store.uploaded;
    await pick(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(store.removed).toStrictEqual([first]);
    expect(rows()).toStrictEqual([[store.uploaded[1], 0]]);
    expect(photos).toBe(1);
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
