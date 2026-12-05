// Unit tests for "About this demo" (T4): the card opens by itself once per account after onboarding,
// never again after it was closed, and Settings can always open it.

import { describe, expect, it } from 'vitest';
import { closeDemoNote, demoNoteRequested, demoNoteSeen, openDemoNote, rememberDemoNoteSeen, shouldShowDemoNote, subscribeDemoNote } from './demoNote';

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
