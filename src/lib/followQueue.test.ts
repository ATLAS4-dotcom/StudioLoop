// The Follow buttons' save queue, with a fake database: taps wait for a profile, collapse per maker,
// go out in order, are retried once, and a second failure is reported exactly once.

import { describe, expect, it } from 'vitest';
import { createFollowQueue, mergeFollows, type FollowProfile } from './followQueue';

// A queue whose writes are recorded; `errors` lists the error codes the next writes return, in order.
function harness(start: FollowProfile = { id: 'me' }) {
  let profile: FollowProfile = start;
  const writes: string[] = [];
  const failed: string[] = [];
  const errors: (string | null)[] = [];
  const q = createFollowQueue({
    resolveProfile: async () => profile,
    write: async (me, maker, on) => { writes.push(me + (on ? ' follows ' : ' unfollows ') + maker); return errors.length ? errors.shift()! : null; },
    onFail: (maker, on) => { failed.push((on ? 'follow ' : 'unfollow ') + maker); },
    wait: async () => {},
  });
  return { q, writes, failed, errors, setProfile: (p: FollowProfile) => { profile = p; } };
}

describe('follow queue', () => {
  it('writes a tap at once when there is a profile', async () => {
    const h = harness();
    await h.q.save('maya', true);
    expect(h.writes).toStrictEqual(['me follows maya']);
    expect(h.q.pending()).toStrictEqual([]);
  });

  it('holds taps while there is no profile yet, then writes Follow and Unfollow once one exists', async () => {
    const h = harness('wait');
    await h.q.save('maya', true);
    await h.q.save('leo', false);
    expect(h.writes).toStrictEqual([]);
    expect(h.q.pending()).toStrictEqual([['maya', true], ['leo', false]]);
    h.setProfile({ id: 'me' });
    await h.q.run();
    expect(h.writes).toStrictEqual(['me follows maya', 'me unfollows leo']);
    expect(h.failed).toStrictEqual([]);
  });

  it('collapses Follow then Unfollow made before the profile into one Unfollow', async () => {
    const h = harness('wait');
    await h.q.save('maya', true);
    await h.q.save('maya', false);
    h.setProfile({ id: 'me' });
    await h.q.run();
    expect(h.writes).toStrictEqual(['me unfollows maya']);
  });

  it('retries a failed write once, and says nothing when the retry works', async () => {
    const h = harness();
    h.errors.push('500');
    await h.q.save('maya', true);
    expect(h.writes).toStrictEqual(['me follows maya', 'me follows maya']);
    expect(h.failed).toStrictEqual([]);
  });

  it('reports a tap once when the retry fails too, for Follow and for Unfollow', async () => {
    const h = harness();
    h.errors.push('500', '500', 'network', 'network');
    await h.q.save('maya', true);
    await h.q.save('leo', false);
    expect(h.writes).toHaveLength(4);
    expect(h.failed).toStrictEqual(['follow maya', 'unfollow leo']);
    expect(h.q.pending()).toStrictEqual([]);
  });

  it('treats a write that throws like a failed one', async () => {
    const failed: string[] = [];
    const q = createFollowQueue({
      resolveProfile: async () => ({ id: 'me' }),
      write: async () => { throw new Error('offline'); },
      onFail: (maker) => { failed.push(maker); },
      wait: async () => {},
    });
    await q.save('maya', true);
    expect(failed).toStrictEqual(['maya']);
  });

  it('reports the waiting taps when no profile is coming', async () => {
    const h = harness('wait');
    await h.q.save('maya', true);
    h.setProfile('none');
    await h.q.run();
    expect(h.writes).toStrictEqual([]);
    expect(h.failed).toStrictEqual(['follow maya']);
  });

  it('forgets waiting taps on Sign out, without reporting them', async () => {
    const h = harness('wait');
    await h.q.save('maya', true);
    h.q.drop();
    h.setProfile({ id: 'next-student' });
    await h.q.run();
    expect(h.writes).toStrictEqual([]);
    expect(h.failed).toStrictEqual([]);
  });

  it('writes the newer tap when one arrives during a write, and does not report the old one', async () => {
    let release: (() => void) | null = null;
    const writes: string[] = [];
    const failed: string[] = [];
    const q = createFollowQueue({
      resolveProfile: async () => ({ id: 'me' }),
      write: async (_me, maker, on) => {
        writes.push((on ? 'follow ' : 'unfollow ') + maker);
        if (writes.length === 1) await new Promise<void>((done) => { release = done; });
        return writes.length <= 2 ? 'slow-fail' : null;
      },
      onFail: (maker) => { failed.push(maker); },
      wait: async () => {},
    });
    const first = q.save('maya', true);
    await Promise.resolve(); await Promise.resolve();
    const second = q.save('maya', false);
    release!();
    await first; await second;
    expect(writes).toStrictEqual(['follow maya', 'follow maya', 'unfollow maya']);
    expect(failed).toStrictEqual([]);
  });
});

describe('mergeFollows', () => {
  it('shows saved follows, minus pending unfollows, plus pending follows', () => {
    expect(mergeFollows(['maya', 'leo'], [['leo', false], ['nia', true]])).toStrictEqual(['maya', 'nia']);
  });
  it('does not repeat a pending follow that is already saved', () => {
    expect(mergeFollows(['maya'], [['maya', true]])).toStrictEqual(['maya']);
  });
  it('handles an empty saved list', () => {
    expect(mergeFollows([], [['maya', true], ['leo', false]])).toStrictEqual(['maya']);
  });
});
