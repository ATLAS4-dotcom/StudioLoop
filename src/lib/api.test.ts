// Browser-side tests for api.ts (fetch and timers faked): the listing Safety flag, offers through
// /api/deals and the held toast, the draft fallback, and Loopy's one-request-per-offer cache.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./supabase/client', () => ({ browserSupabase: () => ({}) }));

import {
  dealOutcome, getDraft, HELD_TOAST, listingFlag, listingHeld, loopyDraft, loopyNote, pickPostPhoto, postPhotoUrl, publishListing,
  requestDraft, resetPost, REVIEW_TOAST, sendOffer, setApiListener, showLoopyDraft,
} from './api';
import { DRAFTS } from './mock';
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

describe('publishListing (Safety review hold)', () => {
  const post = (id: string, t: string) => ({ id, k: 'used' as const, t, cat: 'Dorm', p: 20, tile: '#fff', ic: 'lamp' as const });
  const withDraft = (dTitle: string, dDesc: string) => setApiListener({ get: () => ({ ...initialState(), dTitle, dDesc }), rerender, toast });

  it('holds a listing Safety wants reviewed out of Discover, and tells the seller', async () => {
    fetchMock.mockResolvedValue(reply({ verdict: 'review', category: 'off_campus', phrase: 'my place' }));
    withDraft('Desk', 'Pick up at my place');
    listingFlag('Desk', 'Pick up at my place');
    await vi.advanceTimersByTimeAsync(800);
    expect(listingFlag('Desk', 'Pick up at my place')).toBeNull(); // publishable: no banner
    publishListing(post('p1', 'Desk'));
    await vi.advanceTimersByTimeAsync(0);
    expect(listingHeld('p1')).toBe(true);
    expect(toast).toHaveBeenCalledWith(REVIEW_TOAST);
    expect(fetchMock).toHaveBeenCalledTimes(1); // reused the review screen's verdict
  });

  it('checks at publish when the review screen’s check has not run yet', async () => {
    fetchMock.mockResolvedValue(reply({ verdict: 'block', category: 'scam', phrase: 'deposit' }));
    withDraft('Mini fridge', 'Send a deposit to hold it');
    publishListing(post('p2', 'Mini fridge'));
    await vi.advanceTimersByTimeAsync(0);
    expect(listingHeld('p2')).toBe(true);
  });

  it('lets a clean listing straight through', async () => {
    fetchMock.mockResolvedValue(reply({ verdict: 'allow', category: 'none', phrase: '' }));
    withDraft('Floor lamp', 'Works fine');
    publishListing(post('p3', 'Floor lamp'));
    await vi.advanceTimersByTimeAsync(0);
    expect(listingHeld('p3')).toBe(false);
    expect(toast).not.toHaveBeenCalled();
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
    expect(await dealOutcome('bio')).toBe(false);
    expect(toast).not.toHaveBeenCalled();
    expect(await dealOutcome('tote')).toBe(false);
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
