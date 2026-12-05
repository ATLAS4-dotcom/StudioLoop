// Backend seam. Every read or write of app data goes through here.
// This phase: mock data from mock.ts; simulated replies live in sim.ts.
// Later: Supabase and the Claude API replace the insides; screens do not change.
// Kept synchronous so view() stays pure, like the prototype's renderVals(). Async work (Supabase,
// the AI routes) runs in the background and never blocks a render; on failure the demo data stays.

import { BANNED, ITEMS, type Item } from './mock';
import type { Deal, Posted, State } from './state';
import type { DealRequest } from './ai/schemas';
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

// Called by sendBuy (slice 2). Returns the deal at once, so the screen moves on as before.
// In the background, /api/deals runs Safety on the message and stores the deal; if Safety holds the
// message, the toast says so and the simulated seller reply (sim.ts) does not come.
export function sendOffer(deal: Deal): Deal {
  const st = listener?.get();
  const it = st && (getListing(st.item) || getListings()[0]);
  if (it && deal.msg && browserSupabase()) {
    const req: DealRequest = { listing_id: it.id, offer: deal.offer, message: deal.msg, slot: deal.slot ?? 0 };
    const id = it.id;
    dealOutcomes[id] = postJson<{ held: boolean }>('/api/deals', req, 8000).then(function (r) {
      const held = !!r && r.held === true;
      if (held) listener?.toast(HELD_TOAST);
      return held;
    });
  }
  return deal;
}

// Whether Safety held the message sent with this listing's offer. false if nothing was sent or the
// check could not run (then the prototype's simulated reply goes ahead, as in Demo mode).
export function dealOutcome(listingId: string): Promise<boolean> {
  return dealOutcomes[listingId] || Promise.resolve(false);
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

// ---------- app events (T6) ----------
// api.ts stays synchronous for view(); async results reach the screen through this listener,
// registered by App.tsx: rerender() after a cache fills, toast() for a server-side outcome.
type ApiListener = { get: () => State; rerender: () => void; toast: (text: string) => void };
let listener: ApiListener | null = null;

export function setApiListener(l: ApiListener | null): void {
  listener = l;
}

export const HELD_TOAST = 'Loopy held this message: it breaks the Safety rules.';

const dealOutcomes: Record<string, Promise<boolean>> = {};

// POST JSON to one of our routes. null on any failure: callers then keep the prototype's behaviour.
async function postJson<T>(path: string, body: unknown, timeoutMs: number): Promise<T | null> {
  try {
    const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

// ---------- listing Safety flag (T6) ----------
// view.ts: bannedHit = listingFlag(title, desc). Same shape as the prototype's BANNED match:
// null when clean, otherwise [words] for the banner (“…” can’t be sold on StudioLoop).
// The BANNED list answers at once; Claude's verdict arrives a moment later (debounced) and is cached
// per text. Only things that can't be sold raise the banner; other categories are for messages.
const FLAG_DEBOUNCE_MS = 700;
const flagCache = new Map<string, string>(); // text → offending words ('' = clean or unchecked)
let flagWanted = '';
let flagTimer: ReturnType<typeof setTimeout> | undefined;

type SafetyReply = { verdict: string; category: string; phrase: string };

export function listingFlag(title: string, desc: string): RegExpMatchArray | null {
  const text = title + ' ' + desc;
  const hit = text.match(BANNED);
  if (hit) return hit;
  if (!title.trim() || typeof window === 'undefined' || !browserSupabase()) return null;
  const cached = flagCache.get(text);
  if (cached !== undefined) return cached ? asMatch(cached, text) : null;
  if (flagWanted !== text) {
    flagWanted = text;
    clearTimeout(flagTimer);
    flagTimer = setTimeout(function () { void checkListing(text); }, FLAG_DEBOUNCE_MS);
  }
  return null;
}

async function checkListing(text: string): Promise<void> {
  const r = await postJson<SafetyReply>('/api/safety', { kind: 'listing', text: text.slice(0, 2000) }, 6000);
  const sellable = !r || r.verdict !== 'block' || (r.category !== 'prohibited_item' && r.category !== 'academic_dishonesty');
  if (flagCache.size > 200) flagCache.clear();
  flagCache.set(text, sellable ? '' : r.phrase);
  if (!sellable && r.phrase && flagWanted === text) listener?.rerender();
}

function asMatch(words: string, text: string): RegExpMatchArray {
  return Object.assign([words], { index: Math.max(0, text.indexOf(words)), input: text }) as RegExpMatchArray;
}
