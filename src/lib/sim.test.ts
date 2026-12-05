// Tests for the simulated seller reply, and the backend rules in sim.ts: no reply after Safety held your
// message, and none at all on a real student's listing (only demo sellers' Sample listings get one).

import { afterEach, describe, expect, it, vi } from 'vitest';

const outcome = vi.hoisted(() => ({ held: false, sample: true }));
vi.mock('./api', () => ({ dealOutcome: async () => outcome.held, isSampleListing: () => outcome.sample }));

import { simKeepOffer, simOfferReply } from './sim';
import { ITEMS } from './mock';
import type { Actions } from './actions';

function fakeActions() {
  const timers: (() => void)[] = [];
  const said: string[] = [];
  const deals: Record<string, { stage: string }> = { bio: { stage: 'sent' } };
  const a = {
    later: (_ms: number, fn: () => void) => { timers.push(fn); },
    get: () => ({ deals }),
    setDeal: (id: string, p: { stage: string }) => { deals[id] = { ...deals[id], ...p }; },
    say: (t: string) => { said.push(t); },
  } as unknown as Actions;
  return { a, timers, said, deals };
}

afterEach(() => { outcome.held = false; outcome.sample = true; });

describe('simOfferReply', () => {
  it('the seller counters as in the prototype when the message went through', async () => {
    const f = fakeActions();
    simOfferReply(f.a, ITEMS[0], 33);
    f.timers.forEach((t) => t());
    await Promise.resolve(); await Promise.resolve();
    expect(f.deals.bio.stage).toBe('counter');
    expect(f.said).toStrictEqual(['Andre countered $34.']);
  });

  it('no reply comes when Safety held the message', async () => {
    outcome.held = true;
    const f = fakeActions();
    simOfferReply(f.a, ITEMS[0], 33);
    f.timers.forEach((t) => t());
    await Promise.resolve(); await Promise.resolve();
    expect(f.deals.bio.stage).toBe('sent');
    expect(f.said).toStrictEqual([]);
  });

  it('a real student’s listing never gets a simulated reply', async () => {
    outcome.sample = false;
    const f = fakeActions();
    simOfferReply(f.a, ITEMS[0], 33);
    simKeepOffer(f.a, 'bio', 33);
    expect(f.timers).toStrictEqual([]);
    expect(f.deals.bio.stage).toBe('sent');
  });
});
