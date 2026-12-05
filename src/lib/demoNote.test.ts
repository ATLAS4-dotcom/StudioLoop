// Unit tests for "About this demo" (T4): the card opens by itself once per account after onboarding,
// never again after it was closed, and Settings can always open it.

import { describe, expect, it } from 'vitest';
import { closeDemoNote, demoNoteItems, demoNoteRequested, demoNoteSeen, openDemoNote, rememberDemoNoteSeen, shouldShowDemoNote, subscribeDemoNote } from './demoNote';

// A Map-backed stand-in for localStorage.
function memoryStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } };
}
const base = { signed: true, screen: 'feed' as const, sheet: '', accountId: 'p1', seen: false };

describe('shouldShowDemoNote', () => {
  it('shows once a signed-in account reaches a tab after onboarding', () => {
    expect(shouldShowDemoNote(base)).toBe(true);
    expect(shouldShowDemoNote({ ...base, screen: 'studio' })).toBe(true);
    expect(shouldShowDemoNote({ ...base, screen: 'loopy' })).toBe(true);
  });

  it('not before onboarding ends, not mid-flow, not over a sheet, not before the account is known', () => {
    expect(shouldShowDemoNote({ ...base, signed: false })).toBe(false);
    expect(shouldShowDemoNote({ ...base, screen: 'post3' })).toBe(false);
    expect(shouldShowDemoNote({ ...base, sheet: 'buy' })).toBe(false);
    expect(shouldShowDemoNote({ ...base, accountId: null })).toBe(false);
  });

  it('never after the account closed it', () => {
    expect(shouldShowDemoNote({ ...base, seen: true })).toBe(false);
  });
});

describe('the dismissal is remembered per account', () => {
  it('shows once, then not after Close; another account on the same device still sees it once', () => {
    const storage = memoryStorage();
    const showFor = (accountId: string) => shouldShowDemoNote({ ...base, accountId, seen: demoNoteSeen(accountId, storage) });
    expect(showFor('p1')).toBe(true);
    rememberDemoNoteSeen('p1', storage);
    expect(showFor('p1')).toBe(false);
    expect(showFor('p2')).toBe(true);
  });

  it('without storage it counts as not seen and remembering does nothing (no crash)', () => {
    expect(demoNoteSeen('p1', null)).toBe(false);
    expect(() => rememberDemoNoteSeen('p1', null)).not.toThrow();
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(demoNoteSeen('p1', broken)).toBe(false);
    expect(() => rememberDemoNoteSeen('p1', broken)).not.toThrow();
  });
});

describe('Settings → About this demo', () => {
  it('opens the list on request and tells the shell; Close clears the request', () => {
    let calls = 0;
    const off = subscribeDemoNote(() => { calls += 1; });
    expect(demoNoteRequested()).toBe(false);
    openDemoNote();
    expect(demoNoteRequested()).toBe(true);
    closeDemoNote();
    expect(demoNoteRequested()).toBe(false);
    expect(calls).toBe(2);
    off();
  });
});

describe('demoNoteItems (real-only mode)', () => {
  it('with the demo sellers on, lists the sample students, Leo’s and Maya’s messages, as before', () => {
    const items = demoNoteItems(true);
    expect(items.some((t) => t.includes('Leo’s and Maya’s messages'))).toBe(true);
    expect(items.some((t) => t.startsWith('The sample students on Discover'))).toBe(true);
    expect(items).toContain('The “photos found online” check.');
    // v0.5: the seller enters the buyer's real handoff code, so neither list calls it simulated.
    expect(items.join(' ')).not.toContain('Handoff code');
    expect(items).toContain('Questions to the sample students: nobody answers them.');
  });

  it('with them off, names no sample person and says what a real student will meet instead', () => {
    const items = demoNoteItems(false);
    for (const word of ['Leo', 'Maya', 'sample students', 'found online', 'Custom orders']) {
      expect(items.join(' ')).not.toContain(word);
    }
    // B2: sellers answer real offers and meetup times are real; v0.5: the handoff code is real too.
    expect(items.join(' ')).not.toMatch(/Seller replies|Meetup times|Handoff code/);
    // v0.5: questions reach real sellers; only reports and blocks still go nowhere.
    expect(items).toContain('Reports and blocks: nobody receives them yet.');
    expect(items.join(' ')).not.toContain('Questions');
  });
});
