// The save queue behind the Follow buttons. A tap changes the button at once; this queue makes sure the
// database follows, or the student is told it didn't. It holds taps until there is a profile to write
// as, retries a failed write once, and reports a second failure. Pure (no Supabase import): api.ts gives
// it the database calls, and followQueue.test.ts drives it with fakes.

/** Where the queue can write from. */
export type FollowProfile =
  | { id: string }
  // No profile yet, but an account sync is on its way (first sign-in): keep the taps until it ends.
  | 'wait'
  // No profile and none coming (the sync failed): the taps can't be saved.
  | 'none';

/** What the queue needs from its host (api.ts in the app, fakes in tests). */
export type FollowQueueDeps = {
  /** Finds the signed-in student's profile id. Must not rely on cached module state alone (see api.ts). */
  resolveProfile: () => Promise<FollowProfile>;
  /** Writes one follow (on) or unfollow (off). Resolves to null when saved, else the error code. */
  write: (profileId: string, makerId: string, on: boolean) => Promise<string | null>;
  /** Called once per tap that could not be saved, after the retry: flip the button back, show the toast. */
  onFail: (makerId: string, on: boolean) => void;
  /** Waits between the first try and the retry. Tests pass one that resolves at once. */
  wait?: (ms: number) => Promise<void>;
};

/** How long to wait before the one retry: long enough to ride out a dropped request, short enough that the button doesn't sit wrong. */
export const FOLLOW_RETRY_MS = 1000;

/**
 * Creates a follow save queue.
 * Taps are kept per maker and the last one wins, so Follow then Unfollow before the save collapses into a
 * single Unfollow. Writes run one at a time, in the order the makers were first tapped.
 * @param deps The database calls and the failure callback.
 * @returns save() for a tap, run() to write what is waiting (after an account sync), drop() on Sign out,
 *   and pending() to merge unsaved taps with what was loaded.
 */
export function createFollowQueue(deps: FollowQueueDeps) {
  const waiting = new Map<string, boolean>();
  const wait = deps.wait ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
  // Sign out bumps the generation, so a write that was already running for the old account is not
  // followed by more writes, and its failure is not shown to the next person on the device.
  let generation = 0;
  let chain: Promise<void> = Promise.resolve();

  async function writeWithRetry(profileId: string, makerId: string, on: boolean): Promise<boolean> {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt > 0) await wait(FOLLOW_RETRY_MS);
      let error: string | null;
      try {
        error = await deps.write(profileId, makerId, on);
      } catch {
        error = 'network';
      }
      if (error === null) return true;
    }
    return false;
  }

  function failAll(): void {
    const failed = [...waiting];
    waiting.clear();
    for (const [makerId, on] of failed) deps.onFail(makerId, on);
  }

  async function drain(gen: number): Promise<void> {
    if (!waiting.size) return;
    let profile: FollowProfile;
    try {
      profile = await deps.resolveProfile();
    } catch {
      profile = 'none';
    }
    if (gen !== generation) return;
    if (profile === 'wait') return; // run() after the account sync picks them up
    if (profile === 'none') { failAll(); return; }
    while (waiting.size) {
      const [makerId, on] = waiting.entries().next().value as [string, boolean];
      const saved = await writeWithRetry(profile.id, makerId, on);
      if (gen !== generation) return;
      // A newer tap for this maker arrived during the write: it stays first in line and is written next,
      // and the outcome of the old one no longer matters to the student.
      if (waiting.get(makerId) !== on) continue;
      waiting.delete(makerId);
      if (!saved) deps.onFail(makerId, on);
    }
  }

  /** Writes whatever is waiting, after the writes already running. */
  function run(): Promise<void> {
    const gen = generation;
    chain = chain.then(() => drain(gen));
    return chain;
  }

  return {
    /**
     * Records a tap and starts writing it.
     * @param makerId The maker's profile id.
     * @param on true for Follow, false for Unfollow.
     * @returns A promise that settles when this tap (and any before it) was written or reported.
     */
    save(makerId: string, on: boolean): Promise<void> {
      waiting.set(makerId, on);
      return run();
    },
    run,
    /** Forgets every waiting tap without reporting it (Sign out: they belong to the account that left). */
    drop(): void {
      generation += 1;
      waiting.clear();
    },
    /** The taps not saved yet, as [makerId, on] in tap order. */
    pending(): [string, boolean][] {
      return [...waiting];
    },
  };
}

/**
 * The makers to show as followed: what the database says, with the taps that are not saved yet on top.
 * @param saved Profile ids read from public.follows.
 * @param pending Unsaved taps as [makerId, on] (followQueue pending()).
 * @returns saved minus pending unfollows, then pending follows not already in saved.
 */
export function mergeFollows(saved: string[], pending: [string, boolean][]): string[] {
  const unfollowed = new Set(pending.filter(([, on]) => !on).map(([id]) => id));
  const out = saved.filter((id) => !unfollowed.has(id));
  for (const [id, on] of pending) if (on && out.indexOf(id) < 0) out.push(id);
  return out;
}
