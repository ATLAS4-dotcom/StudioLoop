// Tests for the refresh rules (v0.4.1): what each screen reloads when it opens, on the poll and when the
// window comes back into view; and that background loads run one at a time.

import { describe, expect, it } from 'vitest';
import { pollMs, refreshPlan } from './refresh';
import { oneAtATime } from './api';

describe('refreshPlan', () => {
  it('a screen opening loads what it shows', () => {
    expect(refreshPlan('open', 'feed')).toStrictEqual({ deals: false, listings: true, studio: false });
    expect(refreshPlan('open', 'studio')).toStrictEqual({ deals: false, listings: false, studio: true });
    for (const s of ['loopy', 'deal', 'ticket'] as const) expect(refreshPlan('open', s)).toStrictEqual({ deals: true, listings: false, studio: false });
    expect(refreshPlan('open', 'item')).toStrictEqual({ deals: false, listings: false, studio: false });
  });

  it('the poll reloads your deals everywhere, and Discover’s listings while it is open', () => {
    expect(refreshPlan('tick', 'feed')).toStrictEqual({ deals: true, listings: true, studio: false });
    expect(refreshPlan('tick', 'studio')).toStrictEqual({ deals: true, listings: false, studio: false });
    expect(refreshPlan('tick', 'loopy')).toStrictEqual({ deals: true, listings: false, studio: false });
  });

  it('the window coming back into view reloads everything, on any screen', () => {
    for (const s of ['feed', 'studio', 'loopy', 'item', 'settings'] as const) expect(refreshPlan('focus', s)).toStrictEqual({ deals: true, listings: true, studio: true });
  });

  it('polls every 15 s where the other side’s moves show, else every 60 s', () => {
    for (const s of ['feed', 'studio', 'loopy', 'ticket'] as const) expect(pollMs(s)).toBe(15_000);
    // An open deal is a chat after booking (v0.5.1): the other side's messages show within 5 s.
    expect(pollMs('deal')).toBe(5_000);
    for (const s of ['item', 'settings', 'post1'] as const) expect(pollMs(s)).toBe(60_000);
  });
});

describe('oneAtATime', () => {
  it('folds calls made while a load runs into one more run, and their callers wait for it', async () => {
    const releases: (() => void)[] = [];
    let runs = 0;
    const load = oneAtATime(() => { runs++; return new Promise<void>((r) => { releases.push(r); }); });
    const first = load();
    const second = load();
    const third = load();
    expect(runs).toBe(1);
    let secondDone = false;
    void second.then(() => { secondDone = true; });
    releases[0]();
    await new Promise((r) => setTimeout(r, 0));
    expect(runs).toBe(2); // one more run for the two calls made meanwhile
    expect(secondDone).toBe(false);
    releases[1]();
    await Promise.all([first, second, third]);
    expect(runs).toBe(2);
    expect(secondDone).toBe(true);
    void load();
    expect(runs).toBe(3); // idle again: a new call runs at once
    releases[2]();
  });

  it('a load that throws still lets the next one run', async () => {
    let runs = 0;
    const load = oneAtATime(async () => { runs++; if (runs === 1) throw new Error('network'); });
    await expect(load()).rejects.toThrow('network');
    await load();
    expect(runs).toBe(2);
  });
});
