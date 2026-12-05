// Backend seam. Every read or write of app data goes through here.
// This phase: mock data from mock.ts; simulated replies live in sim.ts.
// Later: Supabase and the Claude API replace the insides; screens do not change.
// Kept synchronous so view() stays pure, like the prototype's renderVals(). Async work (Supabase,
// the AI routes) runs in the background and never blocks a render; on failure the demo data stays.

import { ITEMS, type Item } from './mock';
import type { Deal, Posted, State } from './state';
import { browserSupabase } from './supabase/client';
import { ensureSession, syncAccountWith } from './account';

export function getListings(): Item[] {
  return ITEMS;
}

export function getListing(id: string): Item | undefined {
  return ITEMS.filter((x) => x.id === id)[0];
}

export function getDeals(): Record<string, Deal> {
  return {};
}

// Called by sendBuy (slice 2). Returns the deal as the server would store it.
export function sendOffer(deal: Deal): Deal {
  return deal;
}

// Called by publish (slice 4, post flow). Returns the listing as the server would store it.
export function publishListing(listing: Posted): Posted {
  return listing;
}

// ---------- account (T3) ----------
// The signed-in user's profile id, once the first sync has finished. Browser only.
let profileId: string | null = null;
let syncChain: Promise<void> = Promise.resolve();

export function currentProfileId(): string | null {
  return profileId;
}

// Saves profile and free times. Queued so two quick edits never sign in twice or race each other.
// Failures are logged and swallowed: the app keeps working on local state (Demo mode).
export function syncAccount(st: State): Promise<void> {
  syncChain = syncChain.then(async function () {
    const sb = browserSupabase();
    if (!sb) return;
    try {
      const uid = await ensureSession(sb);
      profileId = await syncAccountWith(sb, uid, st);
    } catch (e) {
      console.warn('StudioLoop: account sync failed; continuing on local data.', e instanceof Error ? e.message : e);
    }
  });
  return syncChain;
}
