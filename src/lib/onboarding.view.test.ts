// Onboarding with a backend, through the real view(): nothing is pre-filled (no sample name, major, goals,
// interests or free hours that could be saved as a real student's), and Next waits for a first name, a
// major and one goal. Interests and free times keep "Skip for now". Without a backend the prototype's
// sample answers stay.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Patch } from './store';
import type { State } from './state';

vi.mock('./supabase/client', () => ({ browserSupabase: () => null }));

async function app(start: Partial<State>) {
  vi.resetModules();
  const { makeActions } = await import('./actions');
  const { view } = await import('./view');
  const { initialState } = await import('./state');
  let st: State = { ...initialState(), ...start };
  const get = () => st;
  const set = (p: Patch) => { st = { ...st, ...(typeof p === 'function' ? p(st) : p) }; };
  const a = makeActions({ get, set, later: () => {}, clearTimers: () => {} });
  return { get, set, v: () => view(st, a) };
}

describe('onboarding with a backend', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://dev.example');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'pk');
  });
  afterEach(() => { vi.unstubAllEnvs(); });

  it('starts with no sample answers', async () => {
    const { get } = await app({});
    expect(get()).toMatchObject({ first: '', last: '', major: '', why: [], interests: [], free: {}, email: '' });
  });

  it('About you: Next waits for a first name and a major; the major starts on “Choose your major”', async () => {
    const { v, get, set } = await app({ screen: 'about' });
    expect(v()).toMatchObject({ aboutDis: true, majorPlaceholder: true });
    v().aboutNext();
    expect(get()).toMatchObject({ screen: 'about', nameErr: true });
    set({ first: 'Ana', nameErr: false });
    expect(v().aboutDis).toBe(true);
    expect(v().shownName).toBe('Ana · BMCC');
    set({ major: 'Nursing (NUR)' });
    expect(v()).toMatchObject({ aboutDis: false, majorPlaceholder: false, shownName: 'Ana · BMCC · Nursing' });
    v().aboutNext();
    expect(get().screen).toBe('why');
  });

  it('What brings you: Next waits for at least one goal', async () => {
    const { v, get } = await app({ screen: 'why' });
    expect(v().whyDis).toBe(true);
    v().whyNext();
    expect(get().screen).toBe('why');
    v().whyOpts[1].pick();
    expect(v().whyDis).toBe(false);
    v().whyNext();
    expect(get().screen).toBe('interests');
  });

  it('Interests and free times: Next needs a pick, but “Skip for now” still moves on', async () => {
    const { v, get, set } = await app({ screen: 'interests' });
    expect(v().interestsDis).toBe(true);
    v().interestChips[0].pick();
    expect(v().interestsDis).toBe(false);
    set({ interests: [] });
    v().goFree();
    expect(get()).toMatchObject({ screen: 'free', freeMode: 'onb' });
    expect(v().freeDis).toBe(true);
    v().freeNext();
    expect(get().screen).toBe('notify');
  });

  it('“For you” follows the real interests, and says “everything” when there are none', async () => {
    const { v, set } = await app({ screen: 'feed', signed: true });
    expect(v().feedTitle).toBe('For you · everything first');
    set({ interests: ['Tech'] });
    expect(v().feedTitle).toBe('For you · tech first');
  });

  it('editing free times from Settings can still save an empty week', async () => {
    const { v } = await app({ screen: 'free', freeMode: 'edit' });
    expect(v().freeDis).toBe(false);
  });
});

describe('onboarding without a backend (the pure prototype demo)', () => {
  it('keeps the prototype’s sample answers, and Next never waits', async () => {
    const { v, get } = await app({ screen: 'about' });
    expect(get()).toMatchObject({ first: 'Jasmine', major: 'Biology (BIO)', interests: ['Crochet', 'Textbooks'] });
    expect(v()).toMatchObject({ aboutDis: false, whyDis: false, interestsDis: false, freeDis: false, majorPlaceholder: false });
  });
});
