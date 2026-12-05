// Unit tests for Loopy's four deterministic tools. They decide every fact the agent may use and
// validate its final draft, so these tests are where Loopy's safety guarantees are pinned down.

import { describe, expect, it } from 'vitest';
import { bookSaving, checkDraft, cheapestPathTool, findMeetupSlots, pathOptions, realCheapestPathTool, searchListings, toolNote, type CatalogRow, type LoopyContext } from './loopyTools';

const row = (id: string, over: Partial<CatalogRow>): CatalogRow => ({
  id, kind: 'used', title: id, cat: 'Dorm', course: null, price: 10, lo: 8, hi: 12, seller_name: 'Sam T.', seller_id: 's-' + id, ...over,
});
const bio = { ...row('bio', { kind: 'book', title: 'Biology: Concepts and Connections, 6th ed.', cat: 'BIO 210', course: 'BIO 210', price: 35, lo: 30, hi: 38, seller_name: 'Andre K.', seller_id: 'andre' }), descr: 'Good condition.' };
const ctx: LoopyContext = {
  listing: bio, offer: 33, buyerId: 'me',
  slots: [{ key: '1-12', when: 'Tue, Dec 8 · 12:30 PM', where: 'Library entrance, 2nd floor' }],
  catalog: [
    bio,
    row('mine', { kind: 'book', course: 'BIO 210', title: 'My BIO 210 copy', cat: 'BIO 210', price: 5, seller_id: 'me' }),
    row('cheap', { kind: 'book', course: 'BIO 210', title: 'Biology 6th ed, worn', cat: 'BIO 210', price: 28, seller_name: 'Lee P.' }),
    ...Array.from({ length: 12 }, (_, i) => row('lamp' + i, { title: 'Desk lamp ' + i, price: 20 - i })),
  ],
  books: { 'BIO 210': { lib: false, store: 142 } },
  demoOn: true,
  sales: [],
  demoSellers: [],
};
const good = { text: 'Hi Andre! Would you take $33? That’s $109 less than the bookstore. I’m free Tue, Dec 8 at 12:30 PM.', offer: 33, slot_key: '1-12' };

describe('search_listings', () => {
  it('matches every word, filters by kind, returns at most 8 rows cheapest first, without seller ids', () => {
    const r = searchListings(ctx, { query: 'desk lamp' }) as { results: { price: number; seller?: string }[] };
    expect(r.results).toHaveLength(8);
    expect(r.results.map((x) => x.price)).toStrictEqual([...r.results.map((x) => x.price)].sort((a, b) => a - b));
    expect(JSON.stringify(r)).not.toContain('seller_id');
    expect((searchListings(ctx, { query: 'bio 210', kind: 'used' }) as { results: unknown[] }).results).toHaveLength(0);
  });
});

describe('cheapest_path', () => {
  it('never counts the buyer’s own copy as a classmate’s', () => {
    expect(cheapestPathTool(ctx, { course: 'bio210' })).toMatchObject({ course: 'BIO 210', classmate: { id: 'cheap', price: 28 }, best: 'classmate', savingsVsStore: 114 });
  });
  it('says so for an unknown course', () => {
    expect(cheapestPathTool(ctx, { course: 'ART 101' })).toStrictEqual({ error: 'No bookstore data for that course.' });
  });
  it('counts the real ways to get the book: reserve (if any), a classmate copy (if any), the bookstore', () => {
    expect(pathOptions(cheapestPathTool(ctx, { course: 'BIO 210' }))).toBe(2);
    const onReserve = { ...ctx, books: { 'BIO 210': { lib: true, store: 142 } } };
    expect(pathOptions(cheapestPathTool(onReserve, { course: 'BIO 210' }))).toBe(3);
    expect(pathOptions(cheapestPathTool(ctx, { course: 'ART 101' }))).toBeNull();
  });
});

// Real-only mode (the demo sellers off): no books data; cheapest_path matches the opened book among
// real students' live copies and takes its fair range from past StudioLoop sales.
describe('cheapest_path with the demo sellers off', () => {
  const sameBook = (id: string, price: number, seller_id: string) => row(id, { kind: 'book', course: 'BIO 210', title: 'Biology: Concepts and Connections 6th ed', cat: 'BIO 210', price, lo: 30, hi: 38, seller_name: 'Lee P.', seller_id });
  const real: LoopyContext = {
    ...ctx, demoOn: false, books: {},
    catalog: [bio, sameBook('cheap', 31, 'lee'), sameBook('demo', 20, 'andre-demo'), sameBook('mine', 5, 'me'), row('other', { kind: 'book', course: 'BIO 210', title: 'Human Anatomy', price: 10 })],
    demoSellers: ['andre-demo'],
    sales: [
      { id: 's1', kind: 'book', course: 'BIO 210', title: 'Biology Concepts & Connections, 6th edition', price: 29 },
      { id: 's2', kind: 'book', course: 'BIO 210', title: 'Biology: Concepts and Connections 6e', price: 33 },
    ],
  };
  it('lists real copies of the same book, cheapest first; never yours, a demo seller’s or another book', () => {
    expect(realCheapestPathTool(real, { course: 'BIO 210' })).toStrictEqual({
      course: 'BIO 210',
      copies: [{ id: 'cheap', seller: 'Lee P.', price: 31, fair: '$30–$38' }, { id: 'bio', seller: 'Andre K.', price: 35, fair: '$30–$38', thisListing: true }],
      cheapest: { id: 'cheap', price: 31 },
      fair: '$29–$33', fairFrom: '2 past StudioLoop sales',
    });
    expect(pathOptions(realCheapestPathTool(real, { course: 'BIO 210' }))).toBe(2);
  });
  it('nobody sells it: the note, no prices, and no option count', () => {
    const none = realCheapestPathTool(real, { course: 'ART 101' });
    expect(none).toMatchObject({ copies: [], note: expect.stringContaining('No CUNY student is selling this yet') });
    expect(JSON.stringify(none)).not.toMatch(/\$/);
    expect(pathOptions(none)).toBeNull();
  });
  it('a draft may cite the tool’s prices, but not claim the cheapest copy when another is cheaper', () => {
    const slot = ' We’re both free Tue, Dec 8 at 12:30 PM.';
    expect(checkDraft(real, { ...good, text: 'Hi Andre! Would you take $33? Others sold for $29.' + slot })).toMatchObject({ ok: true });
    expect(checkDraft(real, { ...good, text: 'Hi Andre! Would you take $33? It’s the cheapest copy on StudioLoop.' })).toMatchObject({
      ok: false, problems: ['This listing is not the cheapest copy on StudioLoop: leave that out.'],
    });
    const cheapest = { ...real, catalog: [bio, sameBook('dear', 37, 'lee')] };
    expect(checkDraft(cheapest, { ...good, text: 'Hi Andre! Would you take $33? It’s the cheapest copy on StudioLoop.' })).toMatchObject({ ok: true });
    expect(checkDraft(real, { ...good, text: 'Hi Andre! Would you take $33? That’s $109 less than the bookstore.' })).toMatchObject({ ok: false });
  });
});

describe('bookSaving', () => {
  it('is the bookstore price minus the offer, for a textbook only', () => {
    expect(bookSaving(ctx)).toBe(109);
    expect(bookSaving({ ...ctx, listing: { ...bio, kind: 'used', course: null } })).toBeNull();
    expect(bookSaving({ ...ctx, books: { 'BIO 210': { lib: false, store: 30 } } })).toBeNull();
  });
});

describe('toolNote', () => {
  it('summarises what the tools found, in one line', () => {
    expect(toolNote({ options: 3, listings: null, slots: 2 })).toBe('Checked 3 options · found 2 shared times');
    expect(toolNote({ options: null, listings: 1, slots: 1 })).toBe('Compared 1 listing · found 1 shared time');
    expect(toolNote({ options: null, listings: null, slots: 0 })).toBe('No shared free time yet');
    expect(toolNote({ options: null, listings: null, slots: null })).toBeNull();
  });
});

describe('find_meetup_slots', () => {
  it('returns only the overlap the server computed', () => {
    expect(findMeetupSlots(ctx)).toStrictEqual({ slots: [{ key: '1-12', when: 'Tue, Dec 8 · 12:30 PM', where: 'Library entrance, 2nd floor' }] });
  });
});

describe('draft_message', () => {
  it('accepts a draft that follows every rule', () => {
    expect(checkDraft(ctx, good)).toStrictEqual({ ok: true, draft: { text: good.text, offer: 33, slot_key: '1-12' } });
  });

  it.each([
    ['a different offer than the buyer chose', { offer: 31, text: good.text.replace('$33', '$31') }],
    ['an offer outside the buy sheet’s range', { offer: 50, text: good.text.replace('$33', '$50') }],
    ['text that does not state the offer', { text: 'Hi Andre! Would you take less? I’m free Tue, Dec 8 at 12:30 PM.' }],
    ['an invented slot key', { slot_key: '4-15' }],
    ['no slot when there are slots', { slot_key: null }],
    ['a BANNED word', { text: good.text + ' Can you throw in a vape?' }],
    ['a payment link', { text: good.text + ' Pay at https://pay.example.com' }],
    ['a phone number', { text: good.text + ' Text me at 212-555-0187.' }],
    ['a message that is too long for the message box', { text: good.text + ' Could we meet by the lobby doors? I can bring exact cash and check the pages first.' }],
    ['a textbook message without the bookstore saving', { text: 'Hi Andre! Would you take $33? I’m free Tue, Dec 8 at 12:30 PM.' }],
    ['a dollar amount no tool returned', { text: good.text.replace('$109', '$120') }],
  ])('rejects %s', (_name, change) => {
    const r = checkDraft(ctx, { ...good, ...change });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems.length).toBeGreaterThan(0);
  });
});
