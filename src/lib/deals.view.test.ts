// Tests for the real-deal screens (B2) through view(): the seller's inbox row and "Needs your OK" card,
// the seller's Accept / Counter / Decline reply with Loopy's editable draft, the buyer's real messages,
// closed deals (declined, cancelled, sold to another student, expired) and Cancel. Supabase is faked;
// the steps themselves are judged by the database (test/live/dealFlow.test.ts).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { fakeDb } from '../../test/helpers/fakeDb';
import type { Patch } from './store';
import type { State } from './state';
import { itemToCardRow } from './algo/rows';
import { ITEMS } from './mock';

const sbCtx = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./supabase/client', () => ({ browserSupabase: () => sbCtx.client }));
vi.mock('./account', () => ({ ensureSession: async () => 'u1', syncAccountWith: async () => 'me', sessionEmailWith: async () => 'sam.lee@stu.bmcc.cuny.edu' }));

type Row = Record<string, unknown>;
const SLOT = { key: '1-12', when: 'Tue, Dec 8 · 12:30 PM', where: 'Library entrance, 2nd floor' };
const myLamp = { ...itemToCardRow({ ...ITEMS[3], id: 'lamp', t: 'Desk lamp', price: 24, lo: 18, hi: 26, fair: '$18–$26', seller: 'Sam L.' }), status: 'live', seller_id: 'me' };
const anasBook = { ...itemToCardRow({ ...ITEMS[0], id: 'book', t: 'Biology textbook', price: 35, seller: 'Ana P.' }), status: 'live', seller_id: 'ana' };
const deal = (over: Row): Row => ({
  id: 'd1', listing_id: 'lamp', buyer_id: 'ana', seller_id: 'me', stage: 'sent', offer: 20, counter: null, price: null, msg: 'Hi! Would you take $20?',
  slots: [SLOT], slot: 0, counter_seen: false, rating: null, ended: null, expires_at: '2099-01-01T00:00:00Z', created_at: '2026-12-05T10:00:00Z', ...over,
});

function db(deals: Row[], messages: Row[] = [], listings: Row[] = [], codes: Row[] = []) {
  return fakeDb({
    app_settings: [{ id: 1, show_demo_sellers: false }],
    listing_cards: [myLamp, anasBook],
    profiles: [{ id: 'me', user_id: 'u1', is_demo: false, display_name: 'Sam L.' }, { id: 'ana', is_demo: false, display_name: 'Ana P.' }],
    ratings: [], follows: [], listings, deals, messages, deal_codes: codes,
  });
}

let fetchMock: ReturnType<typeof vi.fn>;

async function app(deals: Row[], start: Partial<State> = {}, messages: Row[] = [], codes: Row[] = []) {
  sbCtx.client = db(deals, messages, [], codes).client;
  vi.resetModules();
  const api = await import('./api');
  const { makeActions } = await import('./actions');
  const { view } = await import('./view');
  const { initialState } = await import('./state');
  let st: State = { ...initialState(), screen: 'loopy', signed: true, ...start };
  const get = () => st;
  const set = (p: Patch) => { st = { ...st, ...(typeof p === 'function' ? p(st) : p) }; };
  const toasts: string[] = [];
  const a = makeActions({ get, set, later: () => {}, clearTimers: () => {} });
  api.setApiListener({ get, set, rerender: () => {}, toast: (t) => { toasts.push(t); } });
  await api.syncAccount(st);
  await api.loadListings();
  const mine = await api.loadDeals();
  if (mine) set({ deals: mine });
  return { api, get, set, toasts, v: () => view(st, a) };
}

const sentBodies = () => fetchMock.mock.calls.filter((c) => c[0] === '/api/deals/action').map((c) => JSON.parse(c[1].body));

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://dev.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'pk');
  fetchMock = vi.fn(async () => new Response(JSON.stringify({ deal: {}, held: false }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); sbCtx.client = null; });

describe('the seller’s inbox', () => {
  it('an offer on your listing is a row and a “Needs your OK” card, and counts in the badge', async () => {
    const { v } = await app([deal({})]);
    expect(v().dealRows).toMatchObject([{ title: 'Desk lamp · $20 offer', who: 'Ana P. · you’re selling', status: 'Offer', cls: 'p-wait' }]);
    expect(v()).toMatchObject({ hasOk: true, okTitle: 'Ana offered $20 for your desk lamp', okBody: 'Suggested: “Hi Ana! Could you do $22?”', okBtn: 'Review reply' });
    expect(v().tabLoopy).toMatchObject({ hasBadge: true, badge: '1' });
  });

  it('answered or closed offers stop asking for your OK', async () => {
    const { v } = await app([deal({ stage: 'counter', counter: 22 }), deal({ id: 'd2', buyer_id: 'kai', stage: 'cancelled', ended: 'expired', created_at: '2026-12-05T11:00:00Z' })]);
    expect(v().hasOk).toBe(false);
    expect(v().dealRows.map((r) => r.status)).toStrictEqual(['Expired', 'Replied']);
  });
});

describe('the seller’s reply: Accept / Counter / Decline, nothing sent until Approve & send', () => {
  it('opens on Loopy’s suggested counter (halfway, rounded up) with an editable draft', async () => {
    const { v, get } = await app([deal({})]);
    v().okGo();
    expect(get()).toMatchObject({ screen: 'deal', item: 'd1', sPick: 'counter', sCounter: 22 });
    expect(v().dl).toMatchObject({
      head: 'Ana P. · Desk lamp', sub: 'You’re selling · listed $24', status: 'Offer', sellerDraft: true, sellerPick: true, sellerCounter: true,
      counterLabel: 'Your counter · offer $20 · listed $24', draftText: 'Hi Ana! Could you do $22?', draftNote: 'Fair range $18–$26. Loopy suggests $22.', draftBtn: 'Approve & send',
    });
    expect(v().dl.msgs).toStrictEqual([{ cls: 'them', text: 'Hi! Would you take $20?', note: false }]);
    expect(v().replyOpts.map((o) => [o.label, o.on])).toStrictEqual([['Accept $20', 'false'], ['Counter', 'true'], ['Decline', 'false']]);
    expect(sentBodies()).toStrictEqual([]);
  });

  it('the counter is editable within the offer and the asking price; the draft follows until edited', async () => {
    const { v, set } = await app([deal({})], { screen: 'deal', item: 'd1', sPick: 'counter', sCounter: 22 });
    v().counterUp(); v().counterUp(); v().counterUp();
    expect(v().sCounter).toBe('24');
    expect(v().dl.draftText).toBe('Hi Ana! Could you do $24?');
    v().setCounter({ target: { value: '20' } });
    expect(v().dl).toMatchObject({ counterErr: true, draftNote: 'Counter between $21 and $24.' });
    v().sellerSend();
    expect(sentBodies()).toStrictEqual([]); // an invalid counter sends nothing
    set({ sCounter: 23 });
    v().setReply({ target: { value: 'Could you do $23? It has a new bulb.' } });
    v().counterUp();
    expect(v().dl.draftText).toBe('Could you do $23? It has a new bulb.'); // edited: kept
  });

  it('Approve & send sends the counter and the message to the server, shown at once', async () => {
    const { v, get } = await app([deal({})], { screen: 'deal', item: 'd1', sPick: 'counter', sCounter: 22 });
    v().sellerSend();
    expect(sentBodies()).toStrictEqual([{ deal_id: 'd1', action: 'counter', price: 22, message: 'Hi Ana! Could you do $22?' }]);
    expect(get().toast).toBe('Sent to Ana. Approved by you.');
    expect(v().dl).toMatchObject({ status: 'Replied', sellerDraft: false, waiting: true });
  });

  it('Accept takes the offer as it is and names the meetup; Decline closes it', async () => {
    const t = await app([deal({})], { screen: 'deal', item: 'd1', sPick: 'counter', sCounter: 22 });
    t.v().replyOpts[0].pick();
    expect(t.v().dl).toMatchObject({ sellerCounter: false, draftText: 'Deal at $20. Tue 12:30 PM at the library entrance, 2nd floor works.', draftNote: 'Accepting books a meetup in your shared free time.' });
    t.v().sellerSend();
    expect(sentBodies()[0]).toStrictEqual({ deal_id: 'd1', action: 'accept', message: 'Deal at $20. Tue 12:30 PM at the library entrance, 2nd floor works.' });

    const u = await app([deal({})], { screen: 'deal', item: 'd1', sPick: 'decline' });
    expect(u.v().dl.draftText).toBe('Thanks, Ana, but I can’t take this offer.');
    u.v().sellerSend();
    expect(sentBodies().at(-1)).toMatchObject({ action: 'decline' });
  });

  it('no Counter when the offer meets the asking price; Accept is preselected', async () => {
    const { v, get } = await app([deal({ offer: 24 })]);
    v().okGo();
    expect(get().sPick).toBe('accept');
    expect(v().replyOpts.map((o) => o.label)).toStrictEqual(['Accept $24', 'Decline']);
  });

  it('the screen renders the reply controls with the prototype’s classes', async () => {
    const { v } = await app([deal({})], { screen: 'deal', item: 'd1', sPick: 'counter', sCounter: 22 });
    const { Deal } = await import('@/screens/Deal');
    const html = renderToStaticMarkup(createElement(Deal, { v: v() }));
    expect(html).toContain('class="chips" role="group" aria-label="Your reply"');
    expect(html).toContain('aria-label="Counter in dollars"');
    expect(html).toContain('<textarea class="ta">Hi Ana! Could you do $22?</textarea>');
    expect(html).toContain('Cancel this deal');
  });
});

describe('a booked meetup and closed deals', () => {
  it('the seller sees the booked slot; nobody can cancel after booking', async () => {
    const { v } = await app([deal({ stage: 'booked', price: 22 })], { screen: 'deal', item: 'd1' });
    expect(v().dl).toMatchObject({ status: 'Meetup', booked: 'Tue, Dec 8 · 12:30 PM · Library entrance, 2nd floor', canCancel: false });
  });

  it('sold to another student, declined, expired and cancelled each show their line', async () => {
    const buy = (over: Row) => deal({ id: 'b1', listing_id: 'book', buyer_id: 'me', seller_id: 'ana', offer: 33, ...over });
    for (const [over, line, status] of [
      [{ stage: 'cancelled', ended: 'sold' }, 'Sold to another student', 'Sold'],
      [{ stage: 'declined' }, 'Ana declined your offer.', 'Declined'],
      [{ stage: 'sent', expires_at: '2026-01-01T00:00:00Z' }, 'No answer in 72 h, so this offer expired.', 'Expired'],
      [{ stage: 'cancelled', ended: 'seller' }, 'Ana cancelled this deal.', 'Cancelled'],
    ] as [Row, string, string][]) {
      const { v } = await app([buy(over)], { screen: 'deal', item: 'book' });
      expect(v().dl).toMatchObject({ closed: line, status, waiting: false, counter: false, accepted: false, canCancel: false });
    }
  });

  it('the buyer sees only real messages, and can cancel an open deal', async () => {
    const buy = deal({ id: 'b1', listing_id: 'book', buyer_id: 'me', seller_id: 'ana', offer: 33, stage: 'counter', counter: 34, msg: 'Hi Ana! Would you take $33?' });
    const msgs = [
      { deal_id: 'b1', sender_id: 'me', body: 'Hi Ana! Would you take $33?', created_at: '2026-12-05T10:00:00Z' },
      { deal_id: 'b1', sender_id: 'ana', body: 'Could you do $34?', created_at: '2026-12-05T10:05:00Z' },
    ];
    const { api, v, get } = await app([buy], { screen: 'deal', item: 'book' }, msgs);
    await api.loadMessages('b1');
    expect(v().dl.msgs).toStrictEqual([
      { cls: 'me', text: 'Hi Ana! Would you take $33?', note: true },
      { cls: 'them', text: 'Could you do $34?', note: false }, // never the prototype's “It’s in great shape.”
    ]);
    expect(v().dl).toMatchObject({ counter: true, canCancel: true });
    v().cancelThis();
    expect(get().deals.book).toMatchObject({ stage: 'cancelled', ended: 'buyer' });
    await vi.waitFor(() => expect(sentBodies()).toStrictEqual([{ deal_id: 'b1', action: 'cancel' }]));
  });

  it('the buyer’s steps name themselves: accept the counter goes to the server as accept_counter', async () => {
    const buy = deal({ id: 'b1', listing_id: 'book', buyer_id: 'me', seller_id: 'ana', offer: 33, stage: 'counter', counter: 34 });
    const { v } = await app([buy], { screen: 'deal', item: 'book' });
    v().acceptCounter();
    await vi.waitFor(() => expect(sentBodies()).toStrictEqual([{ deal_id: 'b1', action: 'accept_counter' }]));
  });
});

describe('Studio after a sale', () => {
  it('earned counts the price agreed in the deal, not the listed price', async () => {
    const sold = { id: 'lamp', seller_id: 'me', kind: 'used', title: 'Desk lamp', price: 24, tile: '#E6ECEA', ic: 'lamp', status: 'sold', mto: false, in_review: false };
    sbCtx.client = db([deal({ stage: 'done', price: 22, rating: 5 })], [], [sold]).client;
    vi.resetModules();
    const api = await import('./api');
    const { makeActions } = await import('./actions');
    const { view } = await import('./view');
    const { initialState } = await import('./state');
    let st: State = { ...initialState(), screen: 'studio', signed: true };
    const get = () => st;
    const set = (p: Patch) => { st = { ...st, ...(typeof p === 'function' ? p(st) : p) }; };
    const a = makeActions({ get, set, later: () => {}, clearTimers: () => {} });
    api.setApiListener({ get, set, rerender: () => {}, toast: () => {} });
    await api.syncAccount(st);
    await api.loadStudio();
    await api.loadDeals();
    expect(view(st, a)).toMatchObject({ nSold: '1', earned: '$22' });
  });

  // Found while recording the launch video: a maker with three finished sales saw "0 sold · $0 earned",
  // because a handmade piece stays live after each sale and Studio only counted listings marked sold.
  it("a handmade piece's finished sales count while it stays listed, from the Studio load alone", async () => {
    const hat = { id: 'lamp', seller_id: 'me', kind: 'diy', title: 'Crochet hat', price: 26, tile: '#E0EAD8', ic: 'hat', status: 'live', mto: true, in_review: false };
    sbCtx.client = db([deal({ id: 'd1', stage: 'done', price: 26, rating: 5 }), deal({ id: 'd2', stage: 'done', price: 24, rating: 5 }), deal({ id: 'd3', stage: 'sent' })], [], [hat]).client;
    vi.resetModules();
    const api = await import('./api');
    const { makeActions } = await import('./actions');
    const { view } = await import('./view');
    const { initialState } = await import('./state');
    let st: State = { ...initialState(), screen: 'studio', signed: true };
    const get = () => st;
    const set = (p: Patch) => { st = { ...st, ...(typeof p === 'function' ? p(st) : p) }; };
    const a = makeActions({ get, set, later: () => {}, clearTimers: () => {} });
    api.setApiListener({ get, set, rerender: () => {}, toast: () => {} });
    await api.syncAccount(st);
    await api.loadStudio();
    expect(view(st, a)).toMatchObject({ nListed: '1', nSold: '2', earned: '$50' });
    // The deals poll holds the same two sales: they still count once each.
    await api.loadDeals();
    expect(view(st, a)).toMatchObject({ nListed: '1', nSold: '2', earned: '$50' });
  });
});

// Found in the two-student browser check on dev: Studio didn't follow a finished deal, and an offer
// the server refused stayed on screen as "Waiting" for good.
describe('after the database answers', () => {
  const lampRow = (status: string) => ({ id: 'lamp', seller_id: 'me', kind: 'used', title: 'Desk lamp', price: 24, tile: '#E6ECEA', ic: 'lamp', status, mto: false, in_review: false, cat: 'Dorm', course: null });
  const tick = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)); };

  it('a deal that moves on reloads Studio, so a sale shows there without a reload', async () => {
    const { api } = await app([deal({})]);
    sbCtx.client = db([deal({})], [], [lampRow('live')]).client;
    await api.loadStudio();
    await api.refreshDeals(); // the first refresh only notes the stages
    expect(api.getStudio().works[0].mg.sold).toBe(false);
    sbCtx.client = db([deal({ stage: 'done', counter: 22, price: 22, rating: 5 })], [], [lampRow('sold')]).client;
    await api.refreshDeals();
    await tick();
    expect(api.getStudio().works[0].mg.sold).toBe(true);
  });

  it('the ticket keeps the real seller after the booking takes the listing out of Discover', async () => {
    const booked = deal({ id: 'd2', listing_id: 'book', buyer_id: 'me', seller_id: 'ana', stage: 'booked', counter: 33, price: 33 });
    const { api, v } = await app([booked], { screen: 'ticket', item: 'book' });
    expect(v().tk.seller).toBe('Ana');
    // The listing is now reserved: Discover's next load leaves it out, and no deal poll has run since.
    const reserved = db([booked]);
    reserved.tables.listing_cards = [myLamp];
    sbCtx.client = reserved.client;
    await api.loadListings();
    expect(api.getListings().some((x) => x.id === 'book')).toBe(false);
    expect(v().tk).toMatchObject({ seller: 'Ana', where: 'Library entrance, 2nd floor', price: '$33' });
  });

  it('an offer the server refuses leaves the screen with the failure toast, instead of waiting forever', async () => {
    const { api, get, set, toasts } = await app([], { screen: 'deal', item: 'book' });
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ error: 'sold' }), { status: 409 }));
    const d = { stage: 'sent' as const, offer: 30, msg: 'Hi Ana! Would you take $30?', slots: [SLOT], slot: 0 };
    set({ deals: { book: api.sendOffer(d) } });
    expect(await api.dealOutcome('book')).toBe(true); // no simulated reply either
    expect(toasts).toContain('Couldn’t save. Try again.');
    expect(get().deals.book).toBeUndefined();
    expect(get().screen).toBe('item');
  });

  it('on a demo seller’s Sample listing a lost offer keeps the prototype’s simulated reply (the demo never breaks)', async () => {
    const { api, get, set, toasts } = await app([], { screen: 'deal', item: 'book' });
    const demoDb = db([]);
    demoDb.tables.profiles.push({ id: 'andre', is_demo: true, display_name: 'Andre K.' });
    demoDb.tables.app_settings = [{ id: 1, show_demo_sellers: true }];
    demoDb.tables.listing_cards = [{ ...anasBook, seller_id: 'andre', seller_name: 'Andre K.' }];
    sbCtx.client = demoDb.client;
    await api.loadListings();
    expect(api.isSampleListing('book')).toBe(true);
    fetchMock.mockImplementation(async () => { throw new Error('offline'); });
    set({ deals: { book: api.sendOffer({ stage: 'sent', offer: 30, msg: 'Hi! Would you take $30?', slots: [SLOT], slot: 0 }) } });
    expect(await api.dealOutcome('book')).toBe(false);
    expect(toasts).toStrictEqual([]);
    expect(get().deals.book).toBeDefined();
  }, 10_000);
});

describe('the handoff code (v0.5)', () => {
  const myBooking = (over: Row = {}) => deal({ id: 'b1', listing_id: 'book', buyer_id: 'me', seller_id: 'ana', stage: 'booked', offer: 33, price: 33, ...over });
  const answer = (body: Row) => fetchMock.mockImplementation(async () => new Response(JSON.stringify(body), { status: 200 }));

  it('the buyer’s ticket shows the real code from the database, digit by digit', async () => {
    const { v } = await app([myBooking()], { screen: 'ticket', item: 'book' }, [], [{ deal_id: 'b1', code: '0592' }]);
    expect(v().tk).toMatchObject({ digits: ['0', '5', '9', '2'], codeLabel: 'Handoff code 0 5 9 2' });
    const { MeetupTicket } = await import('@/screens/MeetupTicket');
    const html = renderToStaticMarkup(createElement(MeetupTicket, { v: v() }));
    expect(html).toContain('<div class="code" aria-label="Handoff code 0 5 9 2"><span>0</span><span>5</span><span>9</span><span>2</span></div>');
    expect(html).not.toContain('4827');
  });

  it('“We handed it off” waits for the seller to enter the code, then opens the rating', async () => {
    const row = myBooking();
    const { v, get } = await app([row], { screen: 'ticket', item: 'book' }, [], [{ deal_id: 'b1', code: '0592' }]);
    v().openRate();
    expect(get().toast).toBe('Waiting for Ana to enter your code.');
    expect(get().sheet).toBe('');
    Object.assign(row, { handoff_at: '2026-12-08T17:35:00Z' }); // Ana entered it; the next refresh brings it
    const api = await import('./api');
    await api.refreshDeals();
    v().openRate();
    expect(get().sheet).toBe('rate');
  });

  it('the seller enters the buyer’s code on the deal screen; Confirm handoff waits for 4 digits', async () => {
    const { v, set, get } = await app([deal({ stage: 'booked', price: 20 })], { screen: 'deal', item: 'd1' });
    expect(v().dl).toMatchObject({ handoff: true, handoffErr: '', handoffDis: true, handoffDone: '' });
    expect(v().dealPad).toBe('16px');
    v().setHCode({ target: { value: '12a345' } });
    expect(get().hCode).toBe('1234');
    expect(v().dl.handoffDis).toBe(false);
    expect(v().handoffBoxes.map((b) => b.d)).toStrictEqual(['1', '2', '3', '4']);
    set({ hCode: '12' });
    const { Deal } = await import('@/screens/Deal');
    const html = renderToStaticMarkup(createElement(Deal, { v: v() }));
    expect(html).toContain('<b>Enter Ana’s handoff code</b>');
    expect(v().handoffBoxes.map((b) => b.bw)).toStrictEqual(['1px', '1px', '2px', '1px']); // the next box to fill
    expect(html).toContain('<span class="codebox" style="border:1px solid');
    expect(html.match(/class="codebox"/g)).toHaveLength(4);
    expect(html).toContain('Ana shows it on their ticket when you meet. Safety logs the handoff.');
    expect(html).toContain('disabled="">Confirm handoff</button>');
  });

  it('a wrong code says how many tries are left; the database counts them', async () => {
    const row = deal({ stage: 'booked', price: 20 });
    const { v, set, get, toasts } = await app([row], { screen: 'deal', item: 'd1' });
    fetchMock.mockImplementation(async () => { Object.assign(row, { handoff_tries: 1 }); return new Response(JSON.stringify({ deal: {}, held: false, wrong_code: true }), { status: 200 }); });
    set({ hCode: '1234' });
    v().confirmHandoff();
    await vi.waitFor(() => expect(v().dl.handoffErr).toBe('That code doesn’t match. 4 tries left.'));
    expect(sentBodies()).toStrictEqual([{ deal_id: 'd1', action: 'handoff', code: '1234' }]);
    expect(get().hCode).toBe('');
    expect(toasts).toStrictEqual([]);
  });

  it('the right code confirms the handoff: a toast, then one line until the buyer rates', async () => {
    const row = deal({ stage: 'booked', price: 20 });
    const { v, set, get } = await app([row], { screen: 'deal', item: 'd1' });
    fetchMock.mockImplementation(async () => { Object.assign(row, { handoff_at: '2026-12-08T17:35:00Z' }); return new Response(JSON.stringify({ deal: {}, held: false }), { status: 200 }); });
    set({ hCode: '0592' });
    v().confirmHandoff();
    await vi.waitFor(() => expect(get().toast).toBe('Handoff confirmed. Ana can rate it now.'));
    expect(v().dl).toMatchObject({ handoff: false, handoffDone: 'Handoff confirmed. Waiting for Ana’s rating.' });
    expect(v().dealPad).toBe('120px');
  });

  it('one try left, then locked after 5 wrong codes', async () => {
    let r = await app([deal({ stage: 'booked', price: 20, handoff_tries: 4 })], { screen: 'deal', item: 'd1' });
    expect(r.v().dl.handoffErr).toBe('That code doesn’t match. 1 try left.');
    r = await app([deal({ stage: 'booked', price: 20, handoff_tries: 5 })], { screen: 'deal', item: 'd1', hCode: '1234' });
    expect(r.v().dl).toMatchObject({ handoffErr: 'Too many wrong codes. Safety locked this handoff.', handoffLocked: true, handoffDis: true });
  });

  it('a failed request shows the failure toast and uses up no try', async () => {
    const { v, set, toasts } = await app([deal({ stage: 'booked', price: 20 })], { screen: 'deal', item: 'd1' });
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ error: 'unavailable' }), { status: 503 }));
    set({ hCode: '1234' });
    v().confirmHandoff();
    await vi.waitFor(() => expect(toasts).toStrictEqual(['Couldn’t save. Try again.']), { timeout: 5000 }); // after one retry
    expect(v().dl.handoffErr).toBe('');
    answer({});
  });

  it('the pure demo keeps the prototype’s 4827 and rates at once', async () => {
    vi.unstubAllEnvs();
    sbCtx.client = null;
    vi.resetModules();
    const { makeActions } = await import('./actions');
    const { view } = await import('./view');
    const { initialState } = await import('./state');
    let st: State = { ...initialState(), screen: 'ticket', item: 'bio', deals: { bio: { stage: 'booked', offer: 33, price: 33 } } };
    const a = makeActions({ get: () => st, set: (p: Patch) => { st = { ...st, ...(typeof p === 'function' ? p(st) : p) }; }, later: () => {}, clearTimers: () => {} });
    expect(view(st, a).tk).toMatchObject({ digits: ['4', '8', '2', '7'], codeLabel: 'Handoff code 4 8 2 7' });
    view(st, a).openRate();
    expect(st.sheet).toBe('rate');
  });
});
