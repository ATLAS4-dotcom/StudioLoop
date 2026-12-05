// The review screen's price through the real view() (T3): the −/+ stepper moves past Loopy's fair
// range, the seller can type an exact price, a note appears outside the range, and Publish waits
// only for a price the server would refuse.

import { describe, expect, it, vi } from 'vitest';
import type { Patch } from './store';
import type { State } from './state';

vi.mock('./supabase/client', () => ({ browserSupabase: () => null }));

async function review(dPrice: number) {
  vi.resetModules();
  const { makeActions } = await import('./actions');
  const { view } = await import('./view');
  const { initialState } = await import('./state');
  const { DRAFTS } = await import('./mock');
  let st: State = { ...initialState(), signed: true, screen: 'post3', ptype: 'diy', photos: 1, dTitle: 'Crochet bucket hat', dDesc: 'Soft cotton.', dPrice };
  const get = () => st;
  const set = (p: Patch) => { st = { ...st, ...(typeof p === 'function' ? p(st) : p) }; };
  const a = makeActions({ get, set, later: () => {}, clearTimers: () => {} });
  return { get, v: () => view(st, a), range: DRAFTS.diy };
}

describe('review screen price (T3)', () => {
  it('the stepper goes past both ends of the fair range, with a soft note', async () => {
    const top = await review(0);
    const { lo, hi } = top.range;
    const atHi = await review(hi);
    atHi.v().priceUp();
    expect(atHi.get().dPrice).toBe(hi + 1);
    expect(atHi.v()).toMatchObject({ dPriceNote: 'Above Loopy’s fair range ($' + lo + '–$' + hi + ')', dPriceErr: false });
    const atLo = await review(lo);
    atLo.v().priceDown();
    expect(atLo.get().dPrice).toBe(lo - 1);
    expect(atLo.v().dPriceNote).toBe('Below Loopy’s fair range ($' + lo + '–$' + hi + ')');
  });

  it('the stepper stops at $1 and $500', async () => {
    const low = await review(1);
    low.v().priceDown();
    expect(low.get().dPrice).toBe(1);
    const high = await review(500);
    high.v().priceUp();
    expect(high.get().dPrice).toBe(500);
  });

  it('typing sets an exact whole-dollar price; a decimal or letters leave it as it was', async () => {
    const r = await review(19);
    r.v().setPrice({ target: { value: '24' } });
    expect(r.get().dPrice).toBe(24);
    expect(r.v().dPriceNote).toBe('');
    r.v().setPrice({ target: { value: '24.5' } });
    r.v().setPrice({ target: { value: '2x' } });
    expect(r.get().dPrice).toBe(24);
  });

  it('an empty or too-high price shows the rule and Publish waits; a valid one publishes', async () => {
    const r = await review(19);
    r.v().setPrice({ target: { value: '' } });
    expect(r.v()).toMatchObject({ dPrice: '', dPriceNote: 'Enter a whole-dollar price from $1 to $500.', dPriceErr: true });
    r.v().publish();
    expect(r.get().screen).toBe('post3');
    r.v().setPrice({ target: { value: '501' } });
    expect(r.v().dPriceErr).toBe(true);
    r.v().setPrice({ target: { value: '480' } });
    expect(r.v()).toMatchObject({ dPriceErr: false, dPriceNote: expect.stringMatching(/^Above/) });
    r.v().publish();
    expect(r.get()).toMatchObject({ screen: 'posted', dPrice: 480 });
    expect(r.get().posted[0].p).toBe(480);
  });
});
