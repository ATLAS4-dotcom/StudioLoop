// Tests for the simulated seller reply, and the one backend rule in sim.ts: no reply after Safety
// held your message.

import { afterEach, describe, expect, it, vi } from 'vitest';

const outcome = vi.hoisted(() => ({ held: false }));
vi.mock('./api', () => ({ dealOutcome: async () => outcome.held }));

import { simOfferReply } from './sim';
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

afterEach(() => { outcome.held = false; });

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
});
