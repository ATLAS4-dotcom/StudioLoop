// Unit tests for Loopy's four deterministic tools. They decide every fact the agent may use and
// validate its final draft, so these tests are where Loopy's safety guarantees are pinned down.

import { describe, expect, it } from 'vitest';
import { checkDraft, cheapestPathTool, findMeetupSlots, searchListings, type CatalogRow, type LoopyContext } from './loopyTools';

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
};
const good = { text: 'Hi Andre! I need this for BIO 210. Would you take $33? I’m free Tue, Dec 8 at 12:30 PM.', offer: 33, slot_key: '1-12' };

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
    ['a message that is too long', { text: good.text + ' x'.repeat(260) }],
  ])('rejects %s', (_name, change) => {
    const r = checkDraft(ctx, { ...good, ...change });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems.length).toBeGreaterThan(0);
  });
});
