// Browser-side tests for api.ts (fetch and timers faked): the listing Safety flag, offers through
// /api/deals and the held toast, the draft fallback, and Loopy's one-request-per-offer cache.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./supabase/client', () => ({ browserSupabase: () => ({}) }));

import { dealOutcome, getDraft, HELD_TOAST, listingFlag, loopyDraft, loopyNote, requestDraft, resetPost, sendOffer, setApiListener, showLoopyDraft } from './api';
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
