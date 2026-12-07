// Backend seam. Every read or write of app data goes through here: Supabase and the AI routes
// behind the same functions the prototype's mock data had; simulated replies live in sim.ts.
// Kept synchronous so view() stays pure, like the prototype's renderVals(). Async work (Supabase,
// the AI routes) runs in the background and never blocks a render; on failure the screen keeps what it
// has, or shows its own error state (never sample data posing as real data).

import { rememberChatSeen } from './chatSeen';
import { BANNED, DRAFTS, ITEMS, type Draft, type Item, type Kind } from './mock';
import type { Deal, DealStage, Mg, Posted, Slot, State } from './state';
import type { DealAction, DealRequest, ListingRequest } from './ai/schemas';
import { mgToListingRow, rowToDeal, rowToItem, withReputation, type DealRow, type ListingCardRow, type Reputation } from './algo/rows';
import { stageOnRead, type DealEnded, type SellerPick } from './algo/dealFlow';
import { averageRating, dealCounts, doneSales, rowToStudioWork, type Sale, type StudioRow, type StudioWork } from './algo/studio';
import { browserSupabase } from './supabase/client';
import { backendConfigured } from './supabase/configured';
import { firstPhotoPaths, needsResign, renumber, SIGNED_URL_SECONDS } from './algo/photos';
import { checkCodeWith, ensureSession, sendCodeWith, sessionEmailWith, syncAccountWith, type CodeSent } from './account';
import { createFollowQueue, type FollowProfile } from './followQueue';
import { resolveProfileId, writeFollow } from './follows';
import { stateFromAccount, type AccountState, type SavedAccount } from './algo/account';
import { portfolioLinkText } from './algo/portfolio';

// ---------- Discover listings (T9) ----------
// Starts as the prototype's ITEMS, so the server HTML and the first browser render match; loadListings()
// then swaps in the live rows from listing_cards (the seeded rows map back to ITEMS exactly).
const CARD_COLS = 'id, kind, title, cat, course, price, lo, hi, tile, ic, tags, descr, suggested_offer, seller_name, seller_ini, seller_bg, seller_college, seller_rating, seller_sold, seller_sold_noun, seller_id, seller_verified';
let listingCache: Item[] = ITEMS;

// Which listings belong to the seeded demo sellers ("Sample" tags) and who sells each listing (the
// follows row). Before the first load every listing is one of ITEMS, so every listing is a sample.
let sampleListings = new Set<string>(ITEMS.map((x) => x.id));
let listingSellers = new Map<string, string>();
// Listings whose seller has a verified CUNY email (profiles.email_verified): their item page shows
// "CUNY verified". Before the first load these are the prototype's ITEMS, which all show it.
let verifiedListings = new Set<string>(ITEMS.map((x) => x.id));
// Set once the first load has finished, successfully or not: until then a configured app shows
// Discover's loading skeleton instead of the prototype's ITEMS.
let listingsLoaded = false;
// Real-only mode: set once a load has succeeded, and while no load has (the first one failed), so a
// configured app shows Discover's error state rather than the prototype's ITEMS as if they were live.
let listingsOk = false;
let listingsError = false;
// The demo switch (app_settings.show_demo_sellers) as last read; null until read. Only browser-side
// samples (Leo, Nia, Maya's quote, the sample draft) follow it: RLS already hides the demo sellers.
let demoSwitch: boolean | null = null;

// The stand-in for a listing that is gone, with a backend: blank, so no sample person ever shows.
const BLANK_LISTING: Item = { id: '', k: 'used', t: '', seller: '', ini: '', sbg: '#55555A', smeta: '', cat: '', price: 0, fair: '', lo: 0, hi: 0, tile: '#F1F1F4', ic: 'bag', tags: [], desc: '', offer: 0 };

/**
 * Every Discover listing: other people's live listings, then your own, as the prototype shows your
 * posts (seller "You"; tapping one opens Manage).
 * Your own come from two places: the ones published this session from st.posted (view.ts adds them),
 * the rest from your saved listings (loadStudio), so they still show after a reload or on another device.
 * @returns The listings, before Discover's chip and search filters.
 */
export function getListings(): Item[] {
  return listingCache.concat(ownDiscoverListings());
}

// Your saved listings as Discover cards: live and not held by Safety (others can see them too), minus
// those published this session, which view.ts already shows from st.posted.
function ownDiscoverListings(): (Item & { mine: true })[] {
  const publishedNow = new Set(Object.values(publishedIds));
  return ownRows
    .filter((row) => row.status === 'live' && !row.in_review && !publishedNow.has(row.id))
    .map((row) => ({
      id: row.id, k: row.kind, t: row.title, seller: 'You', ini: '', sbg: '', smeta: '', cat: row.cat, course: row.course ?? '',
      price: row.price, fair: '', lo: 0, hi: 0, tile: row.tile, ic: row.ic, tags: [], desc: '', offer: 0, mine: true,
    }));
}

/** One listing by id, or undefined. */
export function getListing(id: string): Item | undefined {
  // B2: a deal's listing that Discover doesn't load (reserved, sold, your own) comes from loadDeals().
  return listingCache.filter((x) => x.id === id)[0] ?? dealListings.get(id);
}

/**
 * The listing to show when the one asked for is gone (the item screen and buy sheet need one to render).
 * @returns Without a backend, the first listing (the prototype's ITEMS). With one, the first loaded
 *   listing, else a blank stand-in: real-only mode must never put a sample seller on screen.
 */
export function fallbackListing(): Item {
  if (!backendConfigured()) return listingCache[0] || ITEMS[0];
  return (listingsOk && listingCache[0]) || BLANK_LISTING;
}

/**
 * Whether the demo sellers are switched on (app_settings.show_demo_sellers), for the browser-side
 * samples that RLS cannot hide: Leo's offer, Nia's deal, Maya's custom order, the sample draft.
 * @returns true without a backend (the prototype). With one, the switch as last read with Discover's
 *   load; false until it has been read or when the read fails, so nothing fake flashes on a real-only
 *   production while it loads.
 */
export function demoSellersOn(): boolean {
  if (!backendConfigured()) return true;
  return demoSwitch === true;
}

/** Whether Discover's first load failed and none has succeeded since (its error state). */
export function listingsFailed(): boolean {
  return listingsError;
}

/**
 * Discover's "Try again" with a backend: shows the loading skeleton and loads again.
 * @returns A promise that settles when the load has finished.
 */
export function retryListings(): Promise<void> {
  listingsError = false;
  listingsLoaded = false;
  listener?.rerender();
  return loadListings();
}

/** Whether the first Discover load has finished (successfully or not). */
export function listingsReady(): boolean {
  return listingsLoaded;
}

/**
 * Whether a listing belongs to a seeded demo seller, so the card and item page can mark it "Sample".
 * Real students must be able to tell a sample from a classmate before they make an offer.
 * @param id The listing id.
 */
export function isSampleListing(id: string): boolean {
  return sampleListings.has(id);
}

/**
 * Whether a listing's seller signed in with a verified CUNY email, for the item page's "CUNY verified"
 * pill. The pill must not claim more than the database knows.
 * @param id The listing id.
 */
export function isVerifiedSeller(id: string): boolean {
  return verifiedListings.has(id);
}

/**
 * The profile id of a listing's seller, from the last load.
 * @param id The listing id.
 * @returns The seller's profile id, or undefined before the first load.
 */
export function listingSeller(id: string): string | undefined {
  return listingSellers.get(id);
}

/**
 * Loads Discover from Supabase (App.tsx calls it on start and again once you are signed in).
 * Only live listings; RLS already hides paused ones, those waiting for a moderator, and the demo
 * sellers' when app_settings.show_demo_sellers is off. Your own listings are left out because Discover
 * shows them from st.posted. A successful empty result empties Discover (its "Nothing here yet." state).
 * On a failure Discover keeps the listings of an earlier successful load; if none has succeeded it shows
 * its error state (listingsFailed), never the prototype's ITEMS. Also reads the demo switch (demoSellersOn).
 * Called again in the background (Discover's polling, tab and window focus, deal changes), so it runs one
 * at a time: a call made while one runs makes it run once more afterwards, and the newest answer wins.
 * @returns A promise that settles when the cache is updated (or left alone).
 */
export function loadListings(): Promise<void> {
  return listingsLoader();
}

async function fetchListings(): Promise<void> {
  const sb = browserSupabase();
  if (!sb) return;
  let ok = false;
  try {
    const [r, settings] = await Promise.all([
      sb.from('listing_cards').select(CARD_COLS).eq('status', 'live').order('created_at'),
      sb.from('app_settings').select('show_demo_sellers').eq('id', 1).maybeSingle(),
    ]);
    // A missing row is the column default (on), as in SQL; a failed read counts as off.
    demoSwitch = settings.error ? false : (settings.data as { show_demo_sellers?: boolean } | null)?.show_demo_sellers !== false;
    if (r.error || !r.data) return;
    const rows = (r.data as unknown as (ListingCardRow & { seller_id: string; seller_verified?: boolean })[]).filter((row) => row.seller_id !== profileId);
    const sellers = await sellerReputations([...new Set(rows.map((row) => row.seller_id))]);
    if (!sellers) return;
    ok = true;
    const { demo, reputations } = sellers;
    sampleListings = new Set(rows.filter((row) => demo.has(row.seller_id)).map((row) => row.id));
    listingSellers = new Map(rows.map((row) => [row.id, row.seller_id]));
    verifiedListings = new Set(rows.filter((row) => row.seller_verified === true).map((row) => row.id));
    // A booking reserves the listing and a rating sells it, so this reload drops it from Discover; the deal's
    // screens and ticket still need it, and loadDeals fetches only what isn't loaded, so keep it for the deal.
    const stillLive = new Set(rows.map((row) => row.id));
    for (const old of listingCache) if (dealListingIds.has(old.id) && !stillLive.has(old.id)) dealListings.set(old.id, old);
    listingCache = rows.map((row) => rowToItem(withReputation(row, reputations.get(row.seller_id))));
    void loadPhotos(rows.map((row) => row.id));
  } finally {
    if (ok) {
      listingsOk = true;
      listingsError = false;
    } else if (!listingsOk) {
      // No load has worked yet: drop the prototype's ITEMS (they would show as if live) for the error state.
      listingCache = [];
      sampleListings = new Set();
      verifiedListings = new Set();
      listingsError = true;
    }
    listingsLoaded = true;
    listener?.rerender();
  }
}

/**
 * Each real seller's reputation, from the ratings they received (the ratings table is public), and
 * which sellers are demo sellers. Demo sellers get no reputation, so their cards keep the seeded
 * rating and sales; a seller the profile lookup can't confirm as a demo seller is treated as real,
 * so the stored 5.0 never shows by mistake.
 * @param sellerIds The profile ids on the cards.
 * @returns The demo sellers and the reputation of each real seller, or null when a lookup fails.
 */
async function sellerReputations(sellerIds: string[]): Promise<{ demo: Set<string>; reputations: Map<string, Reputation> } | null> {
  const sb = browserSupabase();
  if (!sb) return null;
  const reputations = new Map<string, Reputation>();
  if (sellerIds.length === 0) return { demo: new Set(), reputations };
  const people = await sb.from('profiles').select('id, is_demo').in('id', sellerIds);
  if (people.error || !people.data) return null;
  const demo = new Set((people.data as { id: string; is_demo: boolean }[]).filter((p) => p.is_demo).map((p) => p.id));
  const real = sellerIds.filter((id) => !demo.has(id));
  if (real.length === 0) return { demo, reputations };
  const got = await sb.from('ratings').select('ratee_id, stars').in('ratee_id', real);
  if (got.error || !got.data) return null;
  const ratings = got.data as { ratee_id: string; stars: number }[];
  for (const id of real) {
    // Each rating closes one finished deal, so the count of ratings is the count of rated sales.
    const stars = ratings.filter((x) => x.ratee_id === id).map((x) => x.stars);
    reputations.set(id, { rating: averageRating(stars), sold: stars.length });
  }
  return { demo, reputations };
}

// ---------- follows (B1) ----------
// With a backend, st.following holds the profile ids of the makers you follow (public.follows);
// without one it keeps the prototype's ['maya'].

/**
 * Loads the makers you follow (App.tsx calls it after the first account sync).
 * @returns Their profile ids, or null when there is no backend, no profile yet, or the read fails
 *   (then the app keeps what it has).
 */
export async function loadFollows(): Promise<string[] | null> {
  const sb = browserSupabase();
  if (!sb || !profileId) return null;
  const r = await sb.from('follows').select('maker_id').eq('follower_id', profileId);
  if (r.error || !r.data) return null;
  return (r.data as { maker_id: string }[]).map((x) => x.maker_id);
}

/** Shown when a Follow or Unfollow could not be saved after one retry; the button flips back with it. */
export const FOLLOW_FAILED_TOAST = 'Couldn’t save. Try again.';

// Every tap goes through this queue, so none is dropped without a word: it waits for a profile, retries
// once, and otherwise flips the button back with FOLLOW_FAILED_TOAST (followQueue.ts).
const followQueue = createFollowQueue({ resolveProfile: followProfile, write: writeOwnFollow, onFail: followFailed });

// Who to write as. The cached profileId is only a shortcut: when it is missing (before the first sync,
// or after a reload or hot reload reset this module), the profile is read from the session instead.
async function followProfile(): Promise<FollowProfile> {
  if (profileId) return { id: profileId };
  const sb = browserSupabase();
  if (!sb) return 'none';
  const id = await resolveProfileId(sb);
  if (id) return { id };
  // No profile row yet: the first account sync creates it, and calls followQueue.run() when it ends.
  return syncedOnce && !syncsRunning ? 'none' : 'wait';
}

async function writeOwnFollow(me: string, makerId: string, on: boolean): Promise<string | null> {
  const sb = browserSupabase();
  return sb ? writeFollow(sb, me, makerId, on) : 'no_backend';
}

function followFailed(makerId: string, on: boolean): void {
  const now = listener ? listener.get().following : null;
  if (now && listener?.set) {
    const shown = now.indexOf(makerId) >= 0;
    if (on && shown) listener.set({ following: now.filter((m) => m !== makerId) });
    if (!on && !shown) listener.set({ following: now.concat([makerId]) });
  }
  listener?.toast(FOLLOW_FAILED_TOAST);
}

/**
 * Follows or unfollows a maker (the Follow buttons). The button has already changed; this saves the tap
 * in the background, or flips the button back and says so (see the queue above).
 * @param makerId The maker's profile id.
 * @param on true to follow, false to unfollow.
 * @returns A promise that settles when the tap was saved or reported (tests wait on it; the app doesn't).
 */
export function saveFollow(makerId: string, on: boolean): Promise<void> {
  if (!browserSupabase()) return Promise.resolve();
  return followQueue.save(makerId, on);
}

/** Taps not saved yet, as [makerId, on], so App.tsx can show them on top of the follows it loaded. */
export function pendingFollows(): [string, boolean][] {
  return followQueue.pending();
}

/**
 * The "New from makers you follow" row with real data: each followed maker who has live listings
 * on Discover, with how many and the newest one (its tile and icon stand for the maker).
 * @param following The followed makers' profile ids (st.following).
 * @returns One entry per maker with at least one listing, in the order you followed them.
 */
export function followedMakers(following: string[]): { makerId: string; name: string; count: number; newest: Item }[] {
  const out: { makerId: string; name: string; count: number; newest: Item }[] = [];
  for (const makerId of following) {
    // listingCache is ordered oldest first, so the last match is the newest listing.
    const theirs = listingCache.filter((x) => listingSellers.get(x.id) === makerId);
    if (theirs.length === 0) continue;
    const newest = theirs[theirs.length - 1];
    out.push({ makerId, name: newest.seller.split(' ')[0], count: theirs.length, newest });
  }
  return out;
}

// ---------- meetup slots (B2) ----------
// The slots you share with each listing's seller, from /api/slots (both calendars are private, so only
// the server can compute the overlap). Real dates, soonest first, each with its key.
const slotCache = new Map<string, Slot[]>();

/**
 * The buy sheet's meetup slots for a listing, as last loaded.
 * @param listingId The listing.
 * @returns The slots (possibly none), or null until loadSlots() has answered for this listing.
 */
export function getSlots(listingId: string): Slot[] | null {
  return slotCache.get(listingId) ?? null;
}

/**
 * Loads the slots you share with a listing's seller (App.tsx calls it when an item page or the buy
 * sheet opens, so a change to your free times shows the next time). A failed request counts as no
 * shared slot: the buy sheet then shows its own "share no free hours yet" card and cannot send.
 * @param listingId The listing.
 * @returns A promise that settles once the cache is updated.
 */
export async function loadSlots(listingId: string): Promise<void> {
  if (!browserSupabase() || !listingId) return;
  let slots: Slot[] = [];
  try {
    const r = await fetch('/api/slots?listing_id=' + encodeURIComponent(listingId), { signal: AbortSignal.timeout(8000) });
    const body = r.ok ? ((await r.json()) as { slots?: Slot[] }) : null;
    slots = Array.isArray(body?.slots) ? body.slots : [];
  } catch {
    slots = [];
  }
  slotCache.set(listingId, slots);
  listener?.rerender();
}

// ---------- your deals (T9, B2) ----------
// Both sides of your real deals, from Supabase. As a buyer they live in st.deals (keyed by listing id,
// as in the prototype). As a seller they live here (keyed by deal id): the seller side of a real deal
// has no place in the prototype's state, which only knows Leo's sample offer.
// The browser cannot change a deal: every step goes to /api/deals/action, and the database decides.

const DEAL_COLS = 'id, listing_id, buyer_id, seller_id, stage, offer, counter, price, msg, slots, slot, counter_seen, rating, ended, expires_at, created_at, handoff_at, handoff_tries';

type DealRowB2 = DealRow & {
  id: string; buyer_id: string; seller_id: string; ended: DealEnded | null; expires_at: string | null; created_at: string;
  handoff_at: string | null; handoff_tries: number;
};

/** A deal on one of your listings (you're selling), for Loopy's inbox and the seller's deal screen. */
export type SellerDeal = { id: string; listingId: string; buyerName: string; listing: Item | null; deal: Deal };

/** One message of a deal, as its reader sees it (Safety-held messages reach only their sender, by RLS). */
// chat: written in the chat after booking (v0.5.1), so no "Sent with Loopy" note; at: when it was stored.
export type DealMessage = { mine: boolean; body: string; chat?: boolean; at?: string };

let sellerDeals: SellerDeal[] = [];
// Listings of your deals that Discover doesn't load: reserved or sold items, and your own.
const dealListings = new Map<string, Item>();
// The listings your deals point to (from the last loadDeals), so a Discover reload keeps them; see fetchListings.
let dealListingIds = new Set<string>();
const dealMessages = new Map<string, DealMessage[]>();
// Deals with a step on its way (listing id for a buyer's deal, deal id for a seller's), so a refresh that
// lands meanwhile doesn't flip the screen back to the old stage.
const pendingSteps = new Set<string>();
// The id /api/deals gave each offer sent this session, by listing.
const sentDealIds: Record<string, string> = {};

/** A deals row as st.deals holds it, with the stage shown on read (a stale offer shows as expired). */
function rowToDealB2(row: DealRowB2, now: number): Deal {
  const d = rowToDeal(row);
  const shown = stageOnRead(row.stage, row.ended, row.expires_at, now);
  d.stage = shown.stage;
  d.id = row.id;
  if (shown.ended) d.ended = shown.ended;
  // Only when set, so a deal keeps the prototype's shape until its handoff starts (v0.5).
  if (row.handoff_at) d.handedOff = true;
  if (row.handoff_tries) d.handoffTries = row.handoff_tries;
  return d;
}

/**
 * Your deals from Supabase: as a buyer, returned keyed by listing id like st.deals (App.tsx merges them
 * in after sign-in, so signing in again brings your deals back); as a seller, kept for getSellerDeals().
 * Also loads the listings Discover leaves out (reserved, sold, your own) and the buyers' names.
 * @returns Your buying deals (the newest per listing), or null when not signed in yet or the load fails.
 */
export async function loadDeals(): Promise<Record<string, Deal> | null> {
  const sb = browserSupabase();
  if (!sb) return null;
  if (!profileId) { setDealsStatus('error'); return null; }
  const me = profileId;
  const r = await sb.from('deals').select(DEAL_COLS).or('buyer_id.eq.' + me + ',seller_id.eq.' + me).order('created_at');
  if (r.error || !r.data) {
    console.warn('StudioLoop: could not load your deals (' + r.error?.code + ').');
    setDealsStatus('error');
    return null;
  }
  const rows = r.data as unknown as DealRowB2[];
  const now = Date.now();
  const deals: Record<string, Deal> = {};
  // Oldest first, so a later offer on the same listing (after a declined or cancelled one) wins.
  for (const row of rows) if (row.buyer_id === me) deals[row.listing_id] = rowToDealB2(row, now);
  const selling = rows.filter((row) => row.seller_id === me);
  // Your questions to sellers, and theirs to you (v0.5). A failed load keeps the last ones: questions
  // must not take Loopy's deals down with them.
  const qr = await sb.from('questions').select(QUESTION_COLS).order('updated_at', { ascending: false });
  if (qr.error) console.warn('StudioLoop: could not load your questions (' + qr.error.code + ').');
  const qRows = qr.error ? null : ((qr.data ?? []) as unknown as QuestionRow[]);

  dealListingIds = new Set(rows.map((row) => row.listing_id).concat((qRows ?? []).map((q) => q.listing_id)));
  const missing = [...dealListingIds].filter((id) => !listingCache.some((x) => x.id === id));
  // Their photos too, for the deal tiles in Loopy and on the deal screen (RLS shows a photo of any listing you can see).
  void loadPhotos(missing);
  const buyerIds = [...new Set(selling.map((row) => row.buyer_id).concat((qRows ?? []).filter((q) => q.seller_id === me).map((q) => q.asker_id)))];
  // Handoff codes of your booked meetups as a buyer (RLS shows a code to its buyer only).
  const bookedIds = rows.filter((row) => row.buyer_id === me && row.stage === 'booked').map((row) => row.id);
  // The chat of every booked deal, either side (v0.5.1): the newest message the other student wrote, for
  // Loopy's "New message" pill. RLS hides a held message from everyone but its sender.
  const chatIds = rows.filter((row) => row.stage === 'booked').map((row) => row.id);
  const [cards, people, codes, chats] = await Promise.all([
    missing.length ? sb.from('listing_cards').select(CARD_COLS).in('id', missing) : Promise.resolve({ data: [], error: null }),
    buyerIds.length ? sb.from('profiles').select('id, display_name').in('id', buyerIds) : Promise.resolve({ data: [], error: null }),
    bookedIds.length ? sb.from('deal_codes').select('deal_id, code').in('deal_id', bookedIds) : Promise.resolve({ data: [], error: null }),
    chatIds.length ? sb.from('messages').select('deal_id, sender_id, created_at').in('deal_id', chatIds).eq('chat', true).order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
  ]);
  if (cards.error || people.error) {
    console.warn('StudioLoop: could not load your deals (' + (cards.error ?? people.error)?.code + ').');
    setDealsStatus('error');
    return null;
  }
  for (const row of (cards.data ?? []) as unknown as ListingCardRow[]) dealListings.set(row.id, rowToItem(row));
  // A code that didn't load leaves the ticket's boxes blank until the next refresh (never a made-up code).
  const codeOf = new Map(((codes.data ?? []) as { deal_id: string; code: string }[]).map((c) => [c.deal_id, c.code]));
  for (const d of Object.values(deals)) { const code = d.id ? codeOf.get(d.id) : undefined; if (code) d.code = code; }
  // A chat that didn't load keeps the last newest times (the pill can wait for the next refresh).
  if (!chats.error) {
    latestChat = new Map();
    for (const m of (chats.data ?? []) as { deal_id: string; sender_id: string; created_at: string }[]) {
      if (m.sender_id !== me && !latestChat.has(m.deal_id)) latestChat.set(m.deal_id, m.created_at);
    }
  }
  const names = new Map(((people.data ?? []) as { id: string; display_name: string }[]).map((p) => [p.id, p.display_name]));
  if (qRows) await setQuestions(sb, qRows, me, names);
  sellerDeals = selling.reverse().map((row) => ({
    id: row.id, listingId: row.listing_id, buyerName: names.get(row.buyer_id) ?? '',
    listing: getListing(row.listing_id) ?? null, deal: rowToDealB2(row, now),
  }));
  setDealsStatus('ready');
  return deals;
}

/** Your deals as a seller, newest first (empty until loadDeals() has run, and without a backend). */
export function getSellerDeals(): SellerDeal[] {
  return sellerDeals;
}

/**
 * One of your deals as a seller.
 * @param dealId The deal's id (st.item holds it on the seller's deal screen).
 */
export function getSellerDeal(dealId: string): SellerDeal | undefined {
  return sellerDeals.find((x) => x.id === dealId);
}

/**
 * The messages of one deal, as last loaded.
 * @param dealId The deal.
 * @returns Oldest first, or null until loadMessages() has answered.
 */
export function getDealMessages(dealId: string): DealMessage[] | null {
  return dealMessages.get(dealId) ?? null;
}

/**
 * Loads the messages of one deal (when its screen opens, and with every refresh while it is open).
 * RLS returns only the deals you take part in, and a held message only to its sender.
 * @param dealId The deal.
 * @returns A promise that settles once the cache is updated (unchanged on a failure).
 */
export async function loadMessages(dealId: string): Promise<void> {
  const sb = browserSupabase();
  if (!sb || !dealId) return;
  const r = await sb.from('messages').select('sender_id, body, created_at, chat').eq('deal_id', dealId).order('created_at');
  if (r.error || !r.data) return;
  const msgs: DealMessage[] = (r.data as { sender_id: string; body: string; created_at: string; chat: boolean }[]).map((m) => ({ mine: m.sender_id === profileId, body: m.body, chat: !!m.chat, at: m.created_at }));
  dealMessages.set(dealId, msgs);
  // The chat is on screen: what the other student wrote is seen, so Loopy's "New message" pill clears.
  const st = listener?.get();
  const openId = st && st.screen === 'deal' ? (getSellerDeal(st.item)?.id ?? st.deals[st.item]?.id) : undefined;
  const newest = msgs.filter((m) => m.chat && !m.mine).map((m) => m.at as string).sort().pop();
  if (profileId && openId === dealId && newest) rememberChatSeen(profileId, dealId, newest, typeof localStorage !== 'undefined' ? localStorage : null);
  listener?.rerender();
}

// The stages of every deal you are in at the last refresh, null before the first one.
let lastDealStages: string | null = null;

/**
 * Reloads your deals and puts the database's word on screen (Loopy's polling, and after every step).
 * A buyer's deal with a step still on its way keeps what the screen shows until that step has answered.
 * When any deal changed stage since the last refresh, Studio and Discover reload too.
 * @returns A promise that settles once state and caches are updated.
 */
export async function refreshDeals(): Promise<void> {
  const deals = await loadDeals();
  if (!deals || !listener?.set) return;
  const st = listener.get();
  const merged: Record<string, Deal> = { ...st.deals };
  for (const [id, d] of Object.entries(deals)) {
    if (pendingSteps.has(id)) continue;
    // A held first message is null in the row; the buyer still sees what they wrote.
    merged[id] = d.msg === undefined && merged[id]?.msg !== undefined ? { ...d, msg: merged[id].msg } : d;
  }
  listener.set({ deals: merged });
  // A deal that moved may have reserved or sold a listing, or written a rating: Studio's counts and
  // Discover's cards are loaded separately, so reload them too (not on the first refresh: they just loaded).
  const stages = Object.entries(deals).map(([k, d]) => k + ':' + d.stage).concat(sellerDeals.map((d) => d.id + ':' + d.deal.stage)).sort().join(',');
  if (lastDealStages !== null && stages !== lastDealStages) { void loadStudio(); void loadListings(); }
  lastDealStages = stages;
  if (st.screen === 'deal') {
    const open = getSellerDeal(st.item)?.id ?? merged[st.item]?.id;
    if (open) await loadMessages(open);
  }
  // A question thread's messages arrive with loadDeals (setQuestions), so nothing more to load here.
}

/**
 * Takes one step of a deal through /api/deals/action (the database judges it).
 * On a refusal or a network failure it shows FOLLOW_FAILED_TOAST; either way it then reloads your deals,
 * so the screen shows the stage the database holds (a step that failed is undone on screen).
 * @param key The listing id (buyer) or deal id (seller) the screen tracks the deal by.
 * @param dealId The deal.
 * @param action The step.
 * @param extra The counter price, the message, or the rating it needs.
 * @returns true when the step went through.
 */
export async function dealAction(key: string, dealId: string, action: DealAction, extra: { price?: number; message?: string; stars?: number; tags?: string[]; code?: string } = {}): Promise<boolean> {
  pendingSteps.add(key);
  let ok = false;
  try {
    const r = await postWithRetry('/api/deals/action', { deal_id: dealId, action, ...extra }, 8000);
    const body = r ? ((await r.json().catch(() => null)) as { held?: boolean } | null) : null;
    ok = !!r && r.ok;
    if (!ok) listener?.toast(FOLLOW_FAILED_TOAST);
    else if (body?.held) listener?.toast(HELD_TOAST);
  } finally {
    pendingSteps.delete(key);
    await refreshDeals();
    await loadMessages(dealId);
  }
  return ok;
}

/**
 * The seller's reply to an offer (Approve & send on the seller's deal screen): shown at once, then
 * sent. Safety checks the message on the server before the buyer can read it.
 * @param dealId The deal.
 * @param pick Accept, counter or decline.
 * @param counter The counter, for a counter.
 * @param message The reply (Loopy's draft, possibly edited); empty sends the step alone.
 * @returns A promise of whether it went through.
 */
export function sellerReply(dealId: string, pick: SellerPick, counter: number, message: string): Promise<boolean> {
  const sd = getSellerDeal(dealId);
  if (sd) {
    const stage: DealStage = pick === 'accept' ? 'accepted' : pick === 'counter' ? 'counter' : 'declined';
    sd.deal = { ...sd.deal, stage, ...(pick === 'counter' ? { counter } : {}), ...(pick === 'accept' ? { price: sd.deal.offer } : {}) };
    if (message) dealMessages.set(dealId, [...(dealMessages.get(dealId) ?? []), { mine: true, body: message }]);
    listener?.rerender();
  }
  return dealAction(dealId, dealId, pick, { ...(pick === 'counter' ? { price: counter } : {}), ...(message ? { message } : {}) });
}

/**
 * Cancels one of your deals, as buyer or seller (only before the meetup is booked; the database checks).
 * @param key The listing id (buyer) or deal id (seller).
 * @param dealId The deal.
 * @returns A promise of whether it went through.
 */
export function cancelDeal(key: string, dealId: string): Promise<boolean> {
  const sd = getSellerDeal(dealId);
  if (sd) { sd.deal = { ...sd.deal, stage: 'cancelled', ended: 'seller' }; listener?.rerender(); }
  return dealAction(key, dealId, 'cancel');
}

// Deals whose handoff code is on its way to the server, so Confirm handoff can't send it twice.
const handoffsSending = new Set<string>();

/**
 * Whether the seller's handoff code for this deal is being checked right now.
 * @param dealId The deal.
 */
export function handoffSending(dealId: string): boolean {
  return handoffsSending.has(dealId);
}

/**
 * The seller enters the buyer's handoff code (Confirm handoff on the seller's deal screen).
 * The database compares it with the code only the buyer can read, logs the handoff when it matches,
 * and counts a wrong try (5 lock the handoff). Your deals reload afterwards, so the screen shows the
 * tries the database holds.
 * @param dealId The deal.
 * @param code The 4 digits the seller typed.
 * @returns 'ok' (logged; the buyer can rate now), 'wrong', 'locked', or 'failed' (not checked: the
 *   approved failure toast shows, and no try was used up).
 */
export async function sendHandoffCode(dealId: string, code: string): Promise<'ok' | 'wrong' | 'locked' | 'failed'> {
  if (handoffsSending.has(dealId)) return 'failed';
  handoffsSending.add(dealId);
  listener?.rerender();
  let result: 'ok' | 'wrong' | 'locked' | 'failed' = 'failed';
  try {
    const r = await postWithRetry('/api/deals/action', { deal_id: dealId, action: 'handoff', code }, 8000);
    const body = r ? ((await r.json().catch(() => null)) as { wrong_code?: boolean; error?: string } | null) : null;
    if (r && r.ok) result = body?.wrong_code ? 'wrong' : 'ok';
    else if (body?.error === 'locked') result = 'locked';
  } finally {
    handoffsSending.delete(dealId);
    await refreshDeals();
  }
  if (result === 'failed') listener?.toast(FOLLOW_FAILED_TOAST);
  return result;
}

// ---------- chat after booking (v0.5.1) ----------
// Once a meetup is booked, both students can write to each other on the deal screen. Every message
// goes through /api/deals/action (action 'message') and Safety; the open deal polls every 5 s.

/** The toast when a chat message could not be sent (an error toast: see toasts.ts). */
export const CHAT_FAILED_TOAST = 'Couldn’t send. Try again.';

// Per booked deal, the ISO time of the newest chat message the other student wrote (from loadDeals).
let latestChat = new Map<string, string>();
// Deals with a chat message on its way, so Send can't go twice.
const chatsSending = new Set<string>();

/**
 * The newest chat message the other student wrote on a booked deal, for Loopy's "New message" pill.
 * @param dealId The deal.
 * @returns Its ISO time, or null when they haven't written (or it hasn't loaded).
 */
export function latestChatFromOther(dealId: string): string | null {
  return latestChat.get(dealId) ?? null;
}

/**
 * Whether a chat message on this deal is on its way (Send is disabled meanwhile).
 * @param dealId The deal.
 */
export function dealMessageSending(dealId: string): boolean {
  return chatsSending.has(dealId);
}

/**
 * Sends a chat message on a booked deal (Send under the deal's messages): shown at once, then stored
 * after Safety. A second Send while one is on its way does nothing.
 * @param dealId The deal.
 * @param message What you wrote.
 * @returns 'sent', 'held' (HELD_TOAST; only you can read it) or 'failed' (CHAT_FAILED_TOAST; the
 *   reload takes it off the screen).
 */
export async function sendDealMessage(dealId: string, message: string): Promise<'sent' | 'held' | 'failed'> {
  if (chatsSending.has(dealId)) return 'failed';
  chatsSending.add(dealId);
  dealMessages.set(dealId, [...(dealMessages.get(dealId) ?? []), { mine: true, body: message, chat: true }]);
  listener?.rerender();
  let result: 'sent' | 'held' | 'failed' = 'failed';
  try {
    const r = await postWithRetry('/api/deals/action', { deal_id: dealId, action: 'message', message }, 8000);
    const body = r ? ((await r.json().catch(() => null)) as { held?: boolean } | null) : null;
    if (r && r.ok) result = body?.held ? 'held' : 'sent';
  } finally {
    chatsSending.delete(dealId);
    await loadMessages(dealId);
  }
  if (result === 'held') listener?.toast(HELD_TOAST);
  if (result === 'failed') listener?.toast(CHAT_FAILED_TOAST);
  return result;
}

// ---------- questions to sellers (v0.5) ----------
// The item page's Ask sheet starts a thread with the seller; both sides keep writing on the Deal
// screen (st.item = 'q:' + id). Threads and their messages load with your deals (loadDeals), so the
// deals poll brings a new question or reply. Every message goes through /api/questions and Safety.

const QUESTION_COLS = 'id, listing_id, asker_id, seller_id, held, answered_at, updated_at';
type QuestionRow = { id: string; listing_id: string; asker_id: string; seller_id: string; held: boolean; answered_at: string | null; updated_at: string };

/**
 * One question thread as Loopy shows it.
 * role: whether you asked it or are the seller it was asked of. otherName: the asker's display name
 * (empty when you asked: the listing card names the seller). lastAsked: the asker's latest message
 * you can read, for the seller's "Needs your OK" card.
 */
export type Question = {
  id: string; listingId: string; role: 'asker' | 'seller'; otherName: string; answered: boolean; lastAsked: string; listing: Item | null;
};

let questions: Question[] = [];
const questionMessages = new Map<string, DealMessage[]>();

// Fills the questions and their messages from one load (RLS returns only your threads, a held thread
// only to its asker, and a held message only to its sender).
async function setQuestions(sb: NonNullable<ReturnType<typeof browserSupabase>>, rows: QuestionRow[], me: string, names: Map<string, string>): Promise<void> {
  const ids = rows.map((q) => q.id);
  const m = ids.length ? await sb.from('question_messages').select('question_id, sender_id, body, created_at').in('question_id', ids).order('created_at') : { data: [], error: null };
  if (m.error) { console.warn('StudioLoop: could not load your questions (' + m.error.code + ').'); return; }
  const byThread = new Map<string, { sender_id: string; body: string }[]>();
  for (const row of (m.data ?? []) as { question_id: string; sender_id: string; body: string }[]) {
    byThread.set(row.question_id, [...(byThread.get(row.question_id) ?? []), row]);
  }
  questionMessages.clear();
  questions = rows.map((q) => {
    const msgs = byThread.get(q.id) ?? [];
    questionMessages.set(q.id, msgs.map((x) => ({ mine: x.sender_id === me, body: x.body })));
    const asked = msgs.filter((x) => x.sender_id === q.asker_id);
    return {
      id: q.id, listingId: q.listing_id, role: q.asker_id === me ? 'asker' : 'seller', otherName: q.asker_id === me ? '' : names.get(q.asker_id) ?? '',
      answered: !!q.answered_at, lastAsked: asked.length ? asked[asked.length - 1].body : '', listing: getListing(q.listing_id) ?? null,
    };
  });
}

/** Your question threads, newest activity first (empty until loadDeals() has run, and without a backend). */
export function getQuestions(): Question[] {
  return questions;
}

/**
 * One of your question threads.
 * @param id The thread's id (st.item holds 'q:' + id on its screen).
 */
export function getQuestion(id: string): Question | undefined {
  return questions.find((q) => q.id === id);
}

/**
 * The messages of one question thread, oldest first, as last loaded.
 * @param id The thread.
 */
export function getQuestionMessages(id: string): DealMessage[] {
  return questionMessages.get(id) ?? [];
}

/**
 * Sends a question from the Ask sheet (a new thread with the seller, or one more message in yours).
 * Safety checks it on the server first; a held question shows HELD_TOAST, a failure FOLLOW_FAILED_TOAST.
 * @param listingId The listing asked about.
 * @param message The question as approved in the sheet.
 * @returns 'sent', 'held', 'sample' (a sample student's listing: nobody would read it, so nothing was
 *   stored) or 'failed'.
 */
export async function askSeller(listingId: string, message: string): Promise<'sent' | 'held' | 'sample' | 'failed'> {
  const r = await postWithRetry('/api/questions', { listing_id: listingId, message }, 8000);
  const body = r ? ((await r.json().catch(() => null)) as { held?: boolean; error?: string } | null) : null;
  let result: 'sent' | 'held' | 'sample' | 'failed' = 'failed';
  if (r && r.ok) result = body?.held ? 'held' : 'sent';
  else if (body?.error === 'sample') result = 'sample';
  if (result === 'held') listener?.toast(HELD_TOAST);
  if (result === 'failed') listener?.toast(FOLLOW_FAILED_TOAST);
  if (result === 'sent' || result === 'held') await refreshDeals();
  return result;
}

// Threads with a message on its way, so Send can't go twice.
const questionsSending = new Set<string>();

/**
 * Whether a message in this thread is on its way.
 * @param id The thread.
 */
export function questionSending(id: string): boolean {
  return questionsSending.has(id);
}

/**
 * One more message in a question thread (Send on its screen): shown at once, then stored after Safety.
 * @param id The thread.
 * @param message What you wrote.
 * @returns 'sent', 'held' (HELD_TOAST shows; only you can read it) or 'failed' (FOLLOW_FAILED_TOAST;
 *   the reload takes it off the screen).
 */
export async function sendQuestionMessage(id: string, message: string): Promise<'sent' | 'held' | 'failed'> {
  questionsSending.add(id);
  questionMessages.set(id, [...getQuestionMessages(id), { mine: true, body: message }]);
  listener?.rerender();
  let result: 'sent' | 'held' | 'failed' = 'failed';
  try {
    const r = await postWithRetry('/api/questions', { question_id: id, message }, 8000);
    const body = r ? ((await r.json().catch(() => null)) as { held?: boolean } | null) : null;
    if (r && r.ok) result = body?.held ? 'held' : 'sent';
  } finally {
    questionsSending.delete(id);
    await refreshDeals();
  }
  if (result === 'held') listener?.toast(HELD_TOAST);
  if (result === 'failed') listener?.toast(FOLLOW_FAILED_TOAST);
  return result;
}

/** The deal id of your offer on a listing: from the last load, or from /api/deals this session. */
function dealIdFor(listingId: string): string | undefined {
  return listener?.get().deals[listingId]?.id ?? sentDealIds[listingId];
}

// Whether your deals have loaded, for Loopy's own loading and error states (like Studio's).
let dealsStatus: 'loading' | 'ready' | 'error' = 'loading';

/**
 * Where your deals stand.
 * @returns 'demo' without a backend (the prototype's inbox), else 'loading' until loadDeals() has
 *   answered, then 'ready' or 'error'.
 */
export function getDealsStatus(): 'demo' | 'loading' | 'ready' | 'error' {
  if (!browserSupabase()) return 'demo';
  return dealsStatus;
}

/**
 * Loopy's "Try again": saves the account again if no profile exists yet, then reloads your deals and
 * merges them under any made this session (as App.tsx does after sign-in).
 * @returns A promise that settles when the reload has finished.
 */
export async function retryDeals(): Promise<void> {
  setDealsStatus('loading');
  const st = listener ? listener.get() : null;
  if (!profileId && st) await syncAccount(st);
  const deals = await loadDeals();
  if (deals && listener?.set) listener.set({ deals: { ...deals, ...listener.get().deals } });
}

function setDealsStatus(status: 'loading' | 'ready' | 'error'): void {
  dealsStatus = status;
  listener?.rerender();
}

/**
 * Saves a buyer's step on one of your deals (actions.setDeal passes the step it stands for).
 * Without a step the change stays on screen only (the prototype's local state, e.g. dev jumps).
 * Runs after the deal's /api/deals request has finished, so the row exists; a step the database refuses
 * is undone on screen by the refresh that follows (dealAction).
 * @param listingId The listing the deal is on.
 * @param patch The fields that changed (a counter carries the price, done carries the stars).
 * @param step The deal step it stands for, if any.
 */
export function saveDeal(listingId: string, patch: Partial<Deal>, step?: DealAction): void {
  if (!browserSupabase() || !step) return;
  pendingSteps.add(listingId);
  const extra: { price?: number; stars?: number; tags?: string[]; code?: string } = {};
  if (step === 'counter' && patch.counter !== undefined) extra.price = patch.counter;
  if (step === 'rate') { extra.stars = patch.rating; extra.tags = listener?.get().rateTags ?? []; }
  // A demo seller's handoff: the buyer's browser plays the seller and enters the buyer's own code.
  if (step === 'handoff') extra.code = listener?.get().deals[listingId]?.code;
  // One step at a time per deal, after the offer itself has been stored: keep my offer, then the demo
  // seller's acceptance 1.8 s later, must reach the database in that order.
  stepChains[listingId] = (stepChains[listingId] ?? dealOutcome(listingId)).then(async function () {
    const id = dealIdFor(listingId);
    if (!id) { pendingSteps.delete(listingId); return; }
    await dealAction(listingId, id, step, extra);
  });
}

const stepChains: Record<string, Promise<unknown>> = {};

/**
 * Sends an offer from the buy sheet (called by sendBuy in view.ts).
 * It returns at once, so the screen moves on exactly as in the prototype. In the background
 * /api/deals runs Safety on the message and stores the deal; if Safety holds the message, the toast
 * says so and the simulated seller reply (sim.ts) does not come.
 * @param deal The deal as the buy sheet built it.
 * @returns The same deal, for state.
 */
export function sendOffer(deal: Deal): Deal {
  const st = listener?.get();
  const it = st && (getListing(st.item) || fallbackListing());
  if (it && deal.msg && browserSupabase()) {
    // The slot by key (F4): the server checks it is still one both calendars share.
    const req: DealRequest = { listing_id: it.id, offer: deal.offer, message: deal.msg, slot: deal.slot ?? 0, slot_key: deal.slots?.[deal.slot ?? 0]?.key ?? null };
    const id = it.id;
    delete stepChains[id];
    dealOutcomes[id] = postJson<{ held: boolean; deal_id?: string }>('/api/deals', req, 8000, true).then(function (r) {
      // On a demo seller's Sample listing the prototype's simulated reply still goes ahead (the demo never
      // breaks); a real student's listing must not pretend the offer reached them.
      if (!r) { if (isSampleListing(id)) return false; dropFailedOffer(id); return true; }
      const held = r.held === true;
      if (r?.deal_id) {
        sentDealIds[id] = r.deal_id;
        const now = listener?.get().deals[id];
        if (now && listener?.set) listener.set({ deals: { ...listener.get().deals, [id]: { ...now, id: r.deal_id } } });
      }
      if (held) listener?.toast(HELD_TOAST);
      return held;
    });
  }
  return deal;
}

// The offer was not stored (the item was just reserved or sold, you already have an open offer on it,
// or the server stayed unreachable after a retry). The screen had already moved on, so without this the
// deal showed "Waiting" forever: take it back off the screen (back to the item page if its deal was
// open, where "Get it with Loopy" can try again) and say so with the approved failure toast.
function dropFailedOffer(listingId: string): void {
  listener?.toast(FOLLOW_FAILED_TOAST);
  if (!listener?.set) return;
  const st = listener.get();
  const deals = { ...st.deals };
  delete deals[listingId];
  const onIt = st.item === listingId && (st.screen === 'deal' || st.screen === 'ticket');
  listener.set(onIt ? { deals, screen: 'item' } : { deals });
}

/**
 * Whether Safety held the message sent with this listing's offer.
 * @param listingId The listing.
 * @returns true when held, or when an offer to a real student was not stored at all; false when nothing
 *   was sent, or a Sample listing's offer could not be stored (then the prototype's simulated reply goes ahead).
 */
export function dealOutcome(listingId: string): Promise<boolean> {
  return dealOutcomes[listingId] || Promise.resolve(false);
}

/**
 * Publishes a listing from the review screen (called by publish in view.ts).
 * It returns at once, so the screen moves on exactly as in the prototype. In the background
 * /api/listings runs Safety on the text and stores the listing with its photos. If Safety wants a
 * moderator to look, the listing is held back from Discover (listingHeld) and the seller sees
 * REVIEW_TOAST. If the route can't be reached, the review screen's own verdict decides the hold.
 * @param listing The listing as the post flow built it.
 * @returns The same listing, for state (st.posted keeps its local id; the database id is kept here).
 */
export function publishListing(listing: Posted): Posted {
  const st = listener ? listener.get() : null;
  if (!st || typeof window === 'undefined' || !browserSupabase()) return listing;
  // The review screen usually has Safety's verdict already: hold at once, so the Posted screen is right
  // from its first frame. The server's answer below confirms or reverses it.
  const cached = flagCache.get(listing.t + ' ' + st.dDesc);
  if (cached && cached.held) holdListing(listing.id);
  keepPostedPreview(listing.id);
  publishing[listing.id] = publishInBackground(listing, st.dDesc);
  return listing;
}

// The database id of each listing published this session, by its local id (st.posted, st.mg).
const publishedIds: Record<string, string> = {};
// Each publish still running or done, by local id, so a Manage edit can wait for its row.
const publishing: Record<string, Promise<void>> = {};

async function publishInBackground(listing: Posted, descr: string): Promise<void> {
  const range = getDraft(listing.k);
  const paths = await uploadedPostPaths();
  const req: ListingRequest = {
    kind: listing.k, title: listing.t, descr, price: listing.p, lo: range.lo, hi: range.hi, cat: listing.cat,
    tile: listing.tile, ic: listing.ic, mto: listing.k === 'diy', paths,
  };
  // Every listing needs a photo (T1). Uploads that all failed leave nothing to publish: it was never
  // stored, so it stays out of Discover, and the seller is asked to add the photo again.
  if (!paths.length) { refuseWithoutPhoto(listing.id); return; }
  const r = await postWithRetry('/api/listings', req, 10000);
  if (!r) return holdIfReviewed(listing.id, listing.t, descr);
  // 422: Safety refused it (it can't be sold), or no photo of yours was found. It was never stored, so
  // keep it out of Discover here too.
  if (r.status === 422) {
    const why = (await r.json().catch(() => null)) as { error?: string } | null;
    if (why?.error === 'no_photo') { refuseWithoutPhoto(listing.id); return; }
    heldListings.add(listing.id); listener?.rerender(); return;
  }
  if (!r.ok) return holdIfReviewed(listing.id, listing.t, descr);
  const body = (await r.json().catch(() => null)) as { id: string; in_review: boolean } | null;
  if (!body) return;
  publishedIds[listing.id] = body.id;
  if (body.in_review) holdListing(listing.id);
  else if (heldListings.delete(listing.id)) listener?.rerender();
}

/**
 * Saves the Manage screen's changes to one of your listings (actions.patchMg calls it).
 * @param localId The listing's id in state (st.mgId).
 * @param m Its price, made-to-order, paused and sold flags after the change.
 * Listings published this session are found by their local id, the ones loadStudio() read by their
 * database id; the prototype's sample works (no backend) have no row and are skipped.
 */
export function saveListing(localId: string, m: Mg): void {
  const sb = browserSupabase();
  if (!sb) return;
  // A change made in the seconds after Publish waits for the listing's row: before, it found no
  // database id yet and was silently dropped (review finding 11). Saves stay in the order they were made.
  void (publishing[localId] ?? Promise.resolve()).then(async function () {
    const id = publishedIds[localId] || (studioWorks.some((w) => w.id === localId) ? localId : undefined);
    if (!id) return;
    const r = await sb.from('listings').update(mgToListingRow(m)).eq('id', id);
    if (r.error) console.warn('StudioLoop: could not save the listing (' + r.error.code + '); continuing on local data.');
  });
}

// ---------- your Studio ----------
// Studio shows only the signed-in user's own listings, deals on them and the ratings they received.
// "demo": no backend configured, so the whole app is the prototype and Studio keeps its sample works.
// "loading" until the first account sync has a profile; "error" when that or a read fails (the
// prototype's "Your Studio didn't load" state, whose Try again calls retryStudio()).
export type StudioStatus = 'demo' | 'loading' | 'error' | 'ready';
const STUDIO_COLS = 'id, kind, title, price, tile, ic, status, mto, in_review, cat, course';
let studioStatus: Exclude<StudioStatus, 'demo'> = 'loading';
let studioWorks: StudioWork[] = [];
// Your listing rows as loadStudio() read them; Discover shows the live ones as yours (getListings).
let ownRows: (StudioRow & { cat: string; course: string | null })[] = [];
let studioRating: string | null = null;
// Your finished sales per listing (done deals and their agreed prices), as of the last Studio load.
let studioSales: Record<string, Sale[]> = {};

/**
 * Your Studio as last loaded.
 * @returns The status, your works (newest first, minus those published this session, which come from
 *   st.posted), your average rating (null: nobody has rated you yet) and your finished sales by
 *   database listing id.
 */
export function getStudio(): { status: StudioStatus; works: StudioWork[]; rating: string | null; sales: Record<string, Sale[]> } {
  if (!browserSupabase()) return { status: 'demo', works: [], rating: null, sales: {} };
  const publishedNow = new Set(Object.values(publishedIds));
  return { status: studioStatus, works: studioWorks.filter((w) => !publishedNow.has(w.id)), rating: studioRating, sales: studioSales };
}

/**
 * The saved price and flags of one of your listings, for the Manage screen before any edit.
 * @param id A database listing id.
 * @returns Its Mg, or undefined when it isn't one of the listings loadStudio() read.
 */
/**
 * The database id of one of your listings: one published this session goes by its local id (p1, p2, …)
 * on screen until a reload.
 * @param id A listing's local or database id.
 * @returns Its database id (the same id when it has no local one).
 */
export function savedListingId(id: string): string {
  return publishedIds[id] || id;
}

/**
 * The status the database holds for one of your listings, as of the last Studio load: a listing published
 * this session shows on screen under its local id and keeps its first state there (st.mg), so the screen
 * reads a later sale or reservation from here.
 * @param id A listing's local or database id.
 * @returns 'live', 'paused', 'reserved' or 'sold', or undefined before a Studio load has seen it.
 */
export function savedStatus(id: string): string | undefined {
  const dbId = savedListingId(id);
  return ownRows.find((row) => row.id === dbId)?.status;
}

export function studioMg(id: string): Mg | undefined {
  const work = studioWorks.filter((w) => w.id === id)[0];
  return work ? { ...work.mg } : undefined;
}

/**
 * Loads your Studio (App.tsx calls it after each account sync for a new profile).
 * Security: every query is filtered to the signed-in profile, and RLS returns only your own listings
 * (held ones included) and the deals you are part of; ratings are public.
 * Also called in the background (tab and window focus, deal changes): one at a time like loadListings,
 * and a background refresh that fails keeps the Studio already on screen instead of its error card.
 * @returns A promise that settles when the Studio cache is updated.
 */
export function loadStudio(): Promise<void> {
  return studioLoader();
}

async function fetchStudio(): Promise<void> {
  const sb = browserSupabase();
  if (!sb) return;
  if (!profileId) { setStudioStatus('error'); return; }
  const [mine, deals, ratings] = await Promise.all([
    sb.from('listings').select(STUDIO_COLS).eq('seller_id', profileId).order('created_at', { ascending: false }),
    sb.from('deals').select('id, listing_id, stage, price').eq('seller_id', profileId),
    sb.from('ratings').select('stars').eq('ratee_id', profileId),
  ]);
  if (mine.error || deals.error || ratings.error || !mine.data) {
    console.warn('StudioLoop: could not load your Studio (' + (mine.error || deals.error || ratings.error)?.code + ').');
    // A refresh that fails over a Studio that loaded keeps it: its numbers are still right as of the last load.
    if (studioStatus !== 'ready') setStudioStatus('error');
    return;
  }
  const dealRows = (deals.data || []) as { id: string; listing_id: string; stage: string; price: number | null }[];
  const counts = dealCounts(dealRows);
  studioSales = doneSales(dealRows);
  ownRows = mine.data as unknown as (StudioRow & { cat: string; course: string | null })[];
  studioWorks = ownRows.map((row) => rowToStudioWork(row, counts[row.id] || 0));
  studioRating = averageRating(((ratings.data || []) as { stars: number }[]).map((r) => r.stars));
  setStudioStatus('ready');
  void loadPhotos(studioWorks.map((w) => w.id));
  void loadPortfolioLink();
}

/**
 * Wraps a loader so that only one copy runs at a time. Background refreshes can overlap (a poll, a tab
 * opening, the window getting focus); two loads racing could let the older answer overwrite the newer.
 * A call made while one runs is folded into one more run after it, and its caller waits for that run.
 * @param load The loader.
 * @returns The wrapped loader.
 */
export function oneAtATime(load: () => Promise<void>): () => Promise<void> {
  let running: Promise<void> | null = null;
  let again = false;
  return function () {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      try {
        do {
          again = false;
          await load();
        } while (again);
      } finally {
        running = null;
      }
    })();
    return running;
  };
}

const listingsLoader = oneAtATime(fetchListings);
const studioLoader = oneAtATime(fetchStudio);

/**
 * Studio's "Try again": saves the account again if the first sync never produced a profile, then reloads.
 * @returns A promise that settles when the reload has finished.
 */
export async function retryStudio(): Promise<void> {
  setStudioStatus('loading');
  const st = listener ? listener.get() : null;
  if (!profileId && st) await syncAccount(st);
  await loadStudio();
}

function setStudioStatus(status: Exclude<StudioStatus, 'demo'>): void {
  studioStatus = status;
  listener?.rerender();
}

// ---------- your portfolio link (v0.5) ----------
// Studio's Share makes a public page /m/<slug> and copies its link; Settings' "Stop sharing my Studio"
// clears it. The slug is readable only through /api/portfolio (no API role may read the column), so it
// is cached here: null when you share no Studio. portfolioKnown: the cache has been filled once.
let portfolioSlug: string | null = null;
let portfolioKnown = false;

/** Your portfolio slug, or null when you share no Studio (or it isn't loaded yet). */
export function getPortfolioSlug(): string | null {
  return portfolioSlug;
}

async function callPortfolio(method: 'GET' | 'DELETE'): Promise<Response | null> {
  try {
    return await fetch('/api/portfolio', { method, signal: AbortSignal.timeout(8000) });
  } catch {
    return null;
  }
}

/**
 * Loads whether you share your Studio, once per account (Settings shows its row only when you do).
 * Called with Studio's load; a failed read leaves the row hidden and tries again on the next load.
 */
export async function loadPortfolioLink(): Promise<void> {
  if (!browserSupabase() || portfolioKnown || !profileId) return;
  const r = await callPortfolio('GET');
  if (!r || !r.ok) return;
  const body = (await r.json().catch(() => null)) as { slug?: string | null } | null;
  if (!body) return;
  portfolioSlug = body.slug ?? null;
  portfolioKnown = true;
  listener?.rerender();
}

/**
 * Copies a link that is still on its way. Safari allows a clipboard write only during the tap itself,
 * so the write starts at once with a ClipboardItem whose text arrives later; where that isn't
 * supported, the text is written once it is known.
 * @param url The link, or null when it could not be made.
 * @returns Whether the link reached the clipboard.
 */
async function copyLink(url: Promise<string | null>): Promise<boolean> {
  const clip = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
  if (!clip) { await url; return false; }
  if (typeof ClipboardItem !== 'undefined' && typeof clip.write === 'function') {
    try {
      const blob = url.then((u) => { if (!u) throw new Error('no link'); return new Blob([u], { type: 'text/plain' }); });
      await clip.write([new ClipboardItem({ 'text/plain': blob })]);
      return true;
    } catch {
      // Not allowed here, or no link: try the plain write below.
    }
  }
  try {
    const u = await url;
    if (!u) return false;
    await clip.writeText(u);
    return true;
  } catch {
    return false;
  }
}

/**
 * Studio's Share (with a backend): makes your link the first time (the same one afterwards) and copies it.
 * @returns {text, copied}: the link as the toast shows it ("host/m/slug") and whether it was copied;
 *   or null when the server could not make it (FOLLOW_FAILED_TOAST shows, with the error icon).
 */
export async function sharePortfolio(): Promise<{ text: string; copied: boolean } | null> {
  const made = (async () => {
    const r = await postWithRetry('/api/portfolio', {}, 8000);
    const body = r && r.ok ? ((await r.json().catch(() => null)) as { slug?: string } | null) : null;
    return body?.slug ?? null;
  })();
  const copied = copyLink(made.then((slug) => (slug ? window.location.origin + '/m/' + slug : null)));
  const slug = await made;
  const wasCopied = await copied;
  if (!slug) {
    listener?.toast(FOLLOW_FAILED_TOAST);
    return null;
  }
  portfolioSlug = slug;
  portfolioKnown = true;
  return { text: portfolioLinkText(window.location.host, slug), copied: wasCopied };
}

/**
 * Settings' "Stop sharing my Studio": clears your slug, so the old link stops working. One retry on a
 * server or network failure, as for the other saves.
 * @returns true once it is off; false when it failed (FOLLOW_FAILED_TOAST shows and the row stays).
 */
export async function stopSharingPortfolio(): Promise<boolean> {
  let r = await callPortfolio('DELETE');
  if (!r || r.status === 429 || r.status >= 500) {
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    r = (await callPortfolio('DELETE')) ?? r;
  }
  if (!r || !r.ok) {
    listener?.toast(FOLLOW_FAILED_TOAST);
    return false;
  }
  portfolioSlug = null;
  listener?.rerender();
  return true;
}

// ---------- account (T3) ----------
// The signed-in user's profile id, once the first sync has finished. Browser only.
let profileId: string | null = null;
let syncChain: Promise<void> = Promise.resolve();
// Whether an account sync has finished since sign-in, and how many are queued or running. A follow tap
// with no profile waits while a sync may still create one, and fails once none is coming (followProfile).
let syncedOnce = false;
let syncsRunning = 0;

/** The signed-in user's profile id once the first account sync has finished, else null. */
export function currentProfileId(): string | null {
  return profileId;
}

/**
 * Saves the profile and free times to Supabase (App.tsx calls it, debounced, after sign-in and edits).
 * Calls are queued so two quick edits never sign in twice or race each other. Failures are logged and
 * swallowed: the app keeps working on local state (Demo mode).
 * Follow taps made while there was no profile yet are written at the end of the same save, so a caller
 * that awaits it (App.tsx, before loading follows) reads them back.
 * @param st The current app state.
 * @param opts.readOnly true when the app was opened from a development start URL (?screen=, ?jump=,
 *   ?state=; App.tsx passes it). Then the profile and free times are not written: the profile id of the
 *   signed-in student is only looked up, so the screens that need it still load. Why: those URLs start
 *   from a made-up state, and saving it replaced the student's real name, major, interests and free times.
 * @returns A promise that settles when this save, and the follow taps it unblocked, have finished.
 */
export function syncAccount(st: State, opts: { readOnly?: boolean } = {}): Promise<void> {
  const queuedIn = signOuts;
  syncsRunning += 1;
  syncChain = syncChain.then(async function () {
    try {
      const sb = browserSupabase();
      if (!sb) return;
      // A save queued just before Sign out must not start a new anonymous account with the old answers.
      if (queuedIn !== signOuts) return;
      try {
        if (opts.readOnly) {
          // Read only: no anonymous sign-in, no profile or free-time write (see opts.readOnly above).
          profileId = await resolveProfileId(sb);
        } else {
          const uid = await ensureSession(sb);
          profileId = await syncAccountWith(sb, uid, st);
        }
      } catch (e) {
        console.warn('StudioLoop: account sync failed; continuing on local data.', e instanceof Error ? e.message : e);
      }
      syncedOnce = true;
    } finally {
      syncsRunning -= 1;
    }
    // Waiting taps go out now. If this sync ended with no profile and no other sync is queued, they can't
    // be saved, and followProfile() says so, which reports them.
    if (queuedIn !== signOuts) return;
    await followQueue.run();
  });
  return syncChain;
}

// ---------- sign-in with an emailed code (B1) ----------
// Create (or Sign in) sends the code and Verify checks it; between the two screens the request lives
// here, not in State, so the state shape stays the prototype's.

/** Supabase lets a user ask for a new code once a minute; the Verify screen's label says "in 1 min". */
export const RESEND_MS = 60_000;
export const SEND_FAILED_TOAST = 'We couldn’t send the code. Try again in a minute.';

// Whether this device's session has a verified CUNY email: true after a code is accepted or when a
// reload finds an email session; false after Sign out or for an anonymous session; null until known.
// Publishing and offering need it (the server answers 401 email_required otherwise), so the app sends
// an unverified student to Create first and finishes what they started after Verify.
let emailSession: boolean | null = null;
type AfterVerify = 'publish' | 'offer' | 'question' | 'share';
let afterVerify: { kind: AfterVerify; screen: State['screen']; sheet: State['sheet'] } | null = null;

/** Whether this session has a verified CUNY email (always true without a backend: the pure demo). */
export function hasVerifiedEmail(): boolean {
  return !browserSupabase() || emailSession === true;
}

/**
 * Remembers what a student was doing when they had to verify their email first, so checkCode can
 * take them back and finish it. The draft or offer itself stays in State, which the detour keeps.
 * @param kind 'publish' (the review screen's Publish), 'offer' (the buy sheet's Send) or 'question'
 *   (the Ask sheet's Approve & send, v0.5).
 * @param screen The screen to come back to.
 * @param sheet The sheet to come back to ('' for none).
 */
export function holdUntilVerified(kind: AfterVerify, screen: State['screen'], sheet: State['sheet']): void {
  afterVerify = { kind, screen, sheet };
}

/**
 * The action waiting for a verified email, without taking it (the Create screen's note reads it).
 * @returns 'publish', 'offer', 'question', or null when nothing is waiting.
 */
export function heldUntilVerified(): AfterVerify | null {
  return afterVerify ? afterVerify.kind : null;
}

/**
 * Takes the held action, if any, once (checkCode calls it after a code is accepted).
 * @returns The action and where to resume it, or null.
 */
export function takeAfterVerify(): { kind: AfterVerify; screen: State['screen']; sheet: State['sheet'] } | null {
  const held = afterVerify;
  afterVerify = null;
  return held;
}

type CodeRequest = { email: string; from: 'create' | 'login'; sentAt: number; sending: Promise<CodeSent> };
let codeRequest: CodeRequest | null = null;
let checkingCode = false;
// Counts sign-outs, so an account save queued before one is dropped (syncAccount).
let signOuts = 0;

/**
 * Emails a code to the address (Create's Next, Sign in's Sign in, and Resend).
 * @param email The CUNY address, already checked against LOGIN_RE.
 * @param from The screen that asked, so Verify's Back returns there.
 * @returns Whether the email went out; false on any failure (the caller shows SEND_FAILED_TOAST).
 */
export function requestCode(email: string, from: 'create' | 'login'): Promise<boolean> {
  const sb = browserSupabase();
  if (!sb) return Promise.resolve(false);
  const sending = sendCodeWith(sb, email).catch((): CodeSent => ({ ok: false, error: 'network' }));
  codeRequest = { email, from, sentAt: Date.now(), sending };
  return sending.then((r) => {
    if (!r.ok) console.warn('StudioLoop: the code could not be sent (' + r.error + ').');
    return r.ok;
  });
}

/** Which screen sent the current code: Verify's Back goes there. */
export function codeFrom(): 'create' | 'login' {
  return codeRequest ? codeRequest.from : 'create';
}

/** Whether a minute has passed since the last code, so Resend may ask for another. */
export function canResend(): boolean {
  return !codeRequest || Date.now() - codeRequest.sentAt >= RESEND_MS;
}

/**
 * Sends the current address a new code (the Verify screen's Resend).
 * @returns Whether the email went out.
 */
export function resendCode(): Promise<boolean> {
  return codeRequest ? requestCode(codeRequest.email, codeRequest.from) : Promise.resolve(false);
}

/**
 * Checks the code the student typed against the last one sent.
 * @param code The 6 digits.
 * @returns 'ok' when Supabase accepted it (the session is now the email user's), 'wrong' for a wrong
 *   or expired code or any failure, 'busy' while an earlier check is still running (a double tap).
 */
export async function verifyCode(code: string): Promise<'ok' | 'wrong' | 'busy'> {
  const sb = browserSupabase();
  if (!sb || !codeRequest) return 'wrong';
  if (checkingCode) return 'busy';
  checkingCode = true;
  try {
    // The student may type the code before the send has even finished.
    const sent = await codeRequest.sending;
    const kind = sent.ok ? sent.kind : 'email';
    const checked = await checkCodeWith(sb, codeRequest.email, code, kind).catch(() => ({ ok: false as const, error: 'network' }));
    if (!checked.ok) return 'wrong';
    emailSession = true;
    // A sign-in code may switch to another auth user: nothing cached for the previous one may carry over.
    if (kind === 'email') forgetAccount();
    return 'ok';
  } finally {
    checkingCode = false;
  }
}

/**
 * The signed-in user's saved account, to put back into state after a code or a reload.
 * @returns Their onboarding answers, or null when the session is anonymous or missing, they never
 *   finished onboarding, or the read fails (the app then keeps going on what it has).
 */
export async function restoreAccount(): Promise<AccountState | null> {
  const sb = browserSupabase();
  if (!sb) return null;
  const email = await sessionEmailWith(sb).catch(() => null);
  emailSession = !!email;
  if (!email) return null;
  try {
    const r = await fetch('/api/account', { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    return stateFromAccount((await r.json()) as SavedAccount, email);
  } catch {
    return null;
  }
}

/**
 * Signs out for real (Settings → Sign out): ends this device's session and drops what was cached for
 * the account, so the next person on this device starts clean.
 * @returns A promise that settles when the session is gone.
 */
export async function signOutAccount(): Promise<void> {
  signOuts += 1;
  codeRequest = null;
  emailSession = false;
  afterVerify = null;
  forgetAccount();
  const sb = browserSupabase();
  if (!sb) return;
  const r = await sb.auth.signOut({ scope: 'local' }).catch(() => null);
  if (r?.error) console.warn('StudioLoop: sign-out failed (' + (r.error.code || 'unknown') + ').');
}

// Drops the caches that belong to one account. The next account sync fills them again.
function forgetAccount(): void {
  profileId = null;
  portfolioSlug = null;
  portfolioKnown = false;
  syncedOnce = false;
  followQueue.drop();
  studioStatus = 'loading';
  studioWorks = [];
  ownRows = [];
  studioRating = null;
  studioSales = {};
  dealsStatus = 'loading';
  lastDealStages = null;
  sellerDeals = [];
  dealListings.clear();
  dealListingIds = new Set();
  dealMessages.clear();
  questions = [];
  questionMessages.clear();
}

// ---------- app events (T6) ----------
// api.ts stays synchronous for view(); async results reach the screen through this listener,
// registered by App.tsx: rerender() after a cache fills, toast() for a server-side outcome.
type ApiListener = { get: () => State; set?: (patch: Partial<State>) => void; rerender: () => void; toast: (text: string) => void };
let listener: ApiListener | null = null;

/**
 * Connects api.ts to the app (App.tsx). api.ts must stay synchronous for view(), so async results
 * reach the screen through this listener: get() reads state, set() changes it (the photo count, from
 * the files actually chosen), rerender() redraws after a cache fills, toast() shows a server-side outcome.
 * @param l The listener, or null on unmount.
 */
export function setApiListener(l: ApiListener | null): void {
  listener = l;
}

export const HELD_TOAST = 'Loopy held this message: it breaks the Safety rules.';

const dealOutcomes: Record<string, Promise<boolean>> = {};

// POST JSON to one of our routes. null on any failure: callers then keep the prototype's behaviour.
// retry: for writes the screen already shows as done (an offer), one more try on a passing failure.
async function postJson<T>(path: string, body: unknown, timeoutMs: number, retry = false): Promise<T | null> {
  const r = retry ? await postWithRetry(path, body, timeoutMs) : await postOnce(path, body, timeoutMs);
  if (!r || !r.ok) return null;
  return (await r.json().catch(() => null)) as T | null;
}

async function postOnce(path: string, body: unknown, timeoutMs: number): Promise<Response | null> {
  try {
    return await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    return null;
  }
}

export const RETRY_MS = 1500;

/**
 * POSTs a write the screen has already shown as done (a published listing, a sent offer), with one
 * retry after RETRY_MS on a rate limit (429), a server error (5xx) or a network failure.
 * Why: the prototype's screens move on at once and the UI is frozen, so there is no error state to
 * show; before this, one 429 or 503 silently lost the listing or the offer (review finding 3).
 * Other 4xx answers (a refused listing, a bad offer) are final and are not retried.
 * @param path The route.
 * @param body The JSON body.
 * @param timeoutMs The timeout for each try.
 * @returns The last response, or null when both tries failed to reach the server.
 */
export async function postWithRetry(path: string, body: unknown, timeoutMs: number): Promise<Response | null> {
  const first = await postOnce(path, body, timeoutMs);
  if (first && first.status !== 429 && first.status < 500) return first;
  await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
  return (await postOnce(path, body, timeoutMs)) ?? first;
}

// ---------- listing Safety flag (T6) and review hold ----------
// view.ts: bannedHit = listingFlag(title, desc). Same shape as the prototype's BANNED match:
// null when clean, otherwise [words] for the banner (“…” can’t be sold on StudioLoop).
// The BANNED list answers at once; Claude's verdict arrives a moment later (debounced) and is cached
// per text. Only things that can't be sold raise the banner. Anything else that isn't 'allow' (a
// 'review', or a 'block' for another reason) can be published, but is held back from Discover until
// a moderator approves it: see publishListing.
const FLAG_DEBOUNCE_MS = 700;
export const REVIEW_TOAST = 'Safety is reviewing this listing. It goes live once approved.';

// banner: the words the banner quotes ('' = no banner). held: publish it, but keep it out of Discover.
type ListingVerdict = { banner: string; held: boolean };
const CLEAN: ListingVerdict = { banner: '', held: false };
const flagCache = new Map<string, ListingVerdict>();
const flagChecks = new Map<string, Promise<ListingVerdict>>();
const heldListings = new Set<string>();
let flagWanted = '';
let flagTimer: ReturnType<typeof setTimeout> | undefined;

type SafetyReply = { verdict: string; category: string; phrase: string };

/**
 * The Safety flag on the review screen (view.ts: bannedHit = listingFlag(...), an approved exception).
 * @param title The draft title.
 * @param desc The draft description.
 * @returns null when clean, otherwise [words] for the banner, the same shape as the prototype's
 *   BANNED match. The word list answers at once; Claude's verdict arrives a moment later.
 */
export function listingFlag(title: string, desc: string): RegExpMatchArray | null {
  const text = title + ' ' + desc;
  const hit = text.match(BANNED);
  if (hit) return hit;
  if (!title.trim() || typeof window === 'undefined' || !browserSupabase()) return null;
  const cached = flagCache.get(text);
  if (cached) return cached.banner ? asMatch(cached.banner, text) : null;
  if (flagWanted !== text) {
    flagWanted = text;
    clearTimeout(flagTimer);
    flagTimer = setTimeout(function () { void checkListing(text, title); }, FLAG_DEBOUNCE_MS);
  }
  return null;
}

// Asks /api/safety about one text and caches the answer (one request per text, even if publish asks
// while the debounced check is in flight). A failed check counts as clean (the word list already
// ran) and is cached too, so a broken network never causes a retry loop.
function checkListing(text: string, title: string): Promise<ListingVerdict> {
  let pending = flagChecks.get(text);
  if (pending) return pending;
  pending = postJson<SafetyReply>('/api/safety', { kind: 'listing', text: text.slice(0, 2000) }, 6000).then(function (r) {
    const result = toListingVerdict(r, title);
    if (flagCache.size > 200) { flagCache.clear(); flagChecks.clear(); }
    flagCache.set(text, result);
    if (result.banner && flagWanted === text) listener?.rerender();
    return result;
  });
  flagChecks.set(text, pending);
  return pending;
}

// What a Safety reply means for a listing. The banner quotes Claude's grounded phrase, or the title
// when the phrase was dropped (it wasn't in the text), so a block always shows a banner.
function toListingVerdict(r: SafetyReply | null, title: string): ListingVerdict {
  if (!r || r.verdict === 'allow') return CLEAN;
  const cannotBeSold = r.category === 'prohibited_item' || r.category === 'academic_dishonesty';
  if (r.verdict === 'block' && cannotBeSold) return { banner: r.phrase || title.trim(), held: true };
  return { banner: '', held: true };
}

function asMatch(words: string, text: string): RegExpMatchArray {
  return Object.assign([words], { index: Math.max(0, text.indexOf(words)), input: text }) as RegExpMatchArray;
}

/**
 * Whether a just-published listing is held back from Discover while Safety reviews it.
 * @param id The listing id (view.ts filters Discover with it).
 * @returns true while it waits for a moderator.
 */
export function listingHeld(id: string): boolean {
  return heldListings.has(id);
}

// Called by publishListing: uses the review screen's cached verdict (or waits for / starts the check)
// and, when Safety wants a moderator to look, keeps the listing out of Discover and tells the seller.
async function holdIfReviewed(id: string, title: string, desc: string): Promise<void> {
  const text = title + ' ' + desc;
  if (typeof window === 'undefined' || !browserSupabase() || text.match(BANNED)) return;
  const verdict = flagCache.get(text) || await checkListing(text, title);
  if (verdict.held) holdListing(id);
}

// Keeps a listing out of Discover and tells the seller, once per listing.
function holdListing(id: string): void {
  if (heldListings.has(id)) return;
  heldListings.add(id);
  listener?.toast(REVIEW_TOAST);
  listener?.rerender();
}

// ---------- post photos and Loopy's draft (T7) ----------
// Photos picked in PostPhotos (invisible file input, approved exception) are shrunk in the browser,
// uploaded to your own Storage folder at once, and kept here, not in State. runDraft (actions.ts)
// asks /api/draft for a draft; getDraft() is what view.ts shows, and is the prototype's sample
// draft until a real one arrives or whenever the request fails.
const MAX_EDGE = 1092; // px on the long edge: about 1,500 image tokens per photo
type DraftReply = { source: string; kind: Kind; draft: Draft };

// One entry per filled slot, in slot order: the upload, its path once it settles (null when it
// failed, undefined while running) and the local preview (an object URL) shown at once.
type PostPhoto = { upload: Promise<string | null>; path: string | null | undefined; preview: string };
let postSlots: (PostPhoto | undefined)[] = [];
let drafted: { kind: Kind; draft: Draft } | null = null;

/** Forgets the photos, previews and draft of the previous post. App.tsx calls it when Add photos opens empty. */
export function resetPost(): void {
  postSlots.forEach((slot) => { if (slot && slot.preview) URL.revokeObjectURL(slot.preview); });
  postSlots = [];
  drafted = null;
}

/**
 * Takes the file chosen in a photo slot and starts uploading it at once, so it is usually ready
 * by the time the seller taps "Let Loopy draft it". A file chosen for a filled slot replaces its
 * photo, and the replaced upload is deleted (row, then file) so it doesn't linger unlinked.
 * @param slot The slot index, 0–2.
 * @param file The chosen file; anything that is not an image is ignored.
 */
export function pickPostPhoto(slot: number, file: File): void {
  if (!/^image\//.test(file.type) || slot < 0 || slot > 2) return;
  // With a backend a slot fills only when a file is chosen (view.ts leaves the tap alone), so a
  // cancelled file picker no longer counts as a photo. The pure demo keeps the prototype's counting.
  const real = backendConfigured();
  const target = real ? Math.min(slot, chosenCount()) : filledSlot(slot);
  const entry: PostPhoto = { upload: uploadPhoto(target, file), path: undefined, preview: URL.createObjectURL(file) };
  void entry.upload.then((path) => { entry.path = path; });
  const replaced = postSlots[target];
  postSlots[target] = entry;
  if (replaced) {
    if (replaced.preview) URL.revokeObjectURL(replaced.preview);
    void discardUpload(replaced.upload);
  }
  if (real && listener?.set) listener.set({ photos: chosenCount() });
  else if (listener) listener.rerender();
}

/**
 * Removes the photo in a slot (its ✕ on Add photos, T2). The later photos move up one slot at once;
 * in the background the upload is deleted, its listing_photos row first and then its Storage file,
 * and the remaining photos are renumbered 0, 1, 2 so the first photo is always position 0.
 * @param slot The slot index, 0–2.
 * Security: the row and file are deleted with the seller's own client, so RLS and the Storage policy
 * allow deleting only their own photos.
 */
export function removePostPhoto(slot: number): void {
  const gone = postSlots[slot];
  if (!gone) return;
  postSlots.splice(slot, 1);
  if (gone.preview) URL.revokeObjectURL(gone.preview);
  const real = backendConfigured();
  if (listener?.set) listener.set({ photos: real ? chosenCount() : Math.max(0, listener.get().photos - 1) });
  else listener?.rerender();
  void discardUpload(gone.upload).then(renumberPostPhotos);
}

// Deletes one upload: the row first, then the file. A row whose file is gone would be a broken photo
// on a listing; a file without a row is only clutter, which `npm run cleanup:photos` removes later.
async function discardUpload(upload: Promise<string | null>): Promise<void> {
  const path = await upload;
  const sb = browserSupabase();
  if (!path || !sb) return;
  const row = await sb.from('listing_photos').delete().eq('path', path);
  if (row.error) {
    console.warn('StudioLoop: could not remove the photo (' + (row.error.code || 'unknown') + '); it stays unlinked.');
    return;
  }
  const file = await sb.storage.from('listing-photos').remove([path]);
  if (file.error) console.warn('StudioLoop: photo row removed, but not its file; cleanup:photos will remove it.');
}

// Gives the post's remaining photos positions 0, 1, 2 in slot order. Waits for running uploads,
// whose rows are inserted with the slot they started in.
async function renumberPostPhotos(): Promise<void> {
  const sb = browserSupabase();
  if (!sb) return;
  const paths = await Promise.all(postSlots.map((slot) => (slot ? slot.upload : Promise.resolve(null))));
  for (const { path, position } of renumber(paths)) {
    const r = await sb.from('listing_photos').update({ position }).eq('path', path);
    if (r.error) console.warn('StudioLoop: could not renumber a photo (' + (r.error.code || 'unknown') + ').');
  }
}

// The paths of the post's uploads that succeeded, in slot order, once every upload has settled.
async function uploadedPostPaths(): Promise<string[]> {
  const paths = await Promise.all(postSlots.map((slot) => (slot ? slot.upload : Promise.resolve(null))));
  return paths.filter((p): p is string => !!p);
}

// How many slots, from the first, have a chosen file.
function chosenCount(): number {
  let n = 0;
  while (n < 3 && postSlots[n]) n++;
  return n;
}

/**
 * Whether the current post still has a photo to publish with: one uploaded, or one still uploading.
 * view.ts checks it before Publish; without one the seller goes back to Add photos (NO_PHOTO_TOAST).
 */
export function hasPostPhoto(): boolean {
  return postSlots.some((slot) => !!slot && slot.path !== null);
}

/**
 * The local preview of the photo chosen for a slot (view.ts shows it as the slot's background).
 * @param slot The slot index, 0–2.
 * @returns An object URL, or "" when no file was chosen for it (the prototype's placeholder shows).
 */
export function postPhotoUrl(slot: number): string {
  const entry = postSlots[slot];
  return entry ? entry.preview : '';
}

// The slot a chosen file belongs to. The prototype fills slots in order: tapping any empty slot fills
// the next one (photos + 1), so a file picked from a later empty slot goes to the slot that just filled.
function filledSlot(slot: number): number {
  const filled = listener ? listener.get().photos : slot + 1;
  return Math.max(0, Math.min(slot, filled - 1));
}

async function uploadPhoto(slot: number, file: File): Promise<string | null> {
  const sb = browserSupabase();
  if (!sb) return null;
  try {
    const uid = await ensureSession(sb);
    const blob = await shrink(file);
    const path = uid + '/' + crypto.randomUUID() + '.jpg';
    const up = await sb.storage.from('listing-photos').upload(path, blob, { contentType: 'image/jpeg' });
    if (up.error) throw new Error(up.error.message);
    // The row is what /api/listings links to the new listing; without it the photo stays unlinked.
    const row = await sb.from('listing_photos').insert({ path, position: slot });
    if (row.error) console.warn('StudioLoop: could not record the photo (' + row.error.code + '); it will not be linked to the listing.');
    return path;
  } catch (e) {
    console.warn('StudioLoop: photo upload failed; Loopy will use the sample draft.', e instanceof Error ? e.message : e);
    return null;
  }
}

// Shrinks a photo before upload: smaller uploads, fewer image tokens, and Vercel's request size
// limit never matters because the route reads photos from Storage, not from the request.
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', 0.85));
}

/**
 * Asks /api/draft for a draft of the current post's photos. Called by runDraft (actions.ts).
 * @param kind The kind the seller picked.
 * @returns Claude's draft (and the kind it read from the photos), or null when there are no uploaded
 *   photos or anything fails; then the prototype's sample draft shows, as before.
 */
export async function requestDraft(kind: Kind): Promise<{ kind: Kind; draft: Draft } | null> {
  drafted = null;
  const paths = await uploadedPostPaths();
  if (!paths.length) return null;
  const r = await postJson<DraftReply>('/api/draft', { kind, paths: paths.slice(0, 3) }, 16000);
  if (!r || r.source !== 'claude') return null;
  drafted = { kind: r.kind, draft: r.draft };
  return drafted;
}

/** The line under the price when Loopy has no draft for a post, with the demo sellers switched off. */
export const NO_DRAFT_WHY = 'Loopy couldn’t draft this one. Write the title and description yourself.';

/**
 * The draft the review screen shows (view.ts: dType = getDraft(st.ptype), an approved exception).
 * @param kind The listing kind in state.
 * @returns Claude's draft for this post when it exists for this kind. Otherwise the prototype's sample
 *   while the demo sellers are on; with them off, a blank title and description and NO_DRAFT_WHY, so a
 *   real student's photo is never described as someone else's sample item, with sample sales behind it.
 */
export function getDraft(kind: Kind): Draft {
  if (drafted && drafted.kind === kind) return drafted.draft;
  const sample = DRAFTS[kind] || DRAFTS.diy;
  return demoSellersOn() ? sample : { ...sample, t: '', d: '', why: NO_DRAFT_WHY };
}

// ---------- listing photos on cards (T1) ----------
// The bucket is private. Cards show each listing's first photo through a signed URL that Storage
// issues only when RLS lets the caller see the photo (migration 20261206000000): the owner always,
// others while the listing is live and not in review. One query finds the first photos of a load and
// one call signs them all. A URL lasts SIGNED_URL_SECONDS; it is signed again after RESIGN_AFTER_MS,
// and once (never more) if it fails to load. Listings published this session show the local preview.

export const NO_PHOTO_TOAST = 'Your photo didn’t upload. Add it again.';

type SignedPhoto = { url: string; at: number; retried: boolean };
const firstPhotos = new Map<string, string>(); // listing id → path of its first photo
const signedPhotos = new Map<string, SignedPhoto>(); // path → its signed URL
const signQueue = new Set<string>(); // paths waiting to be signed again
let signTimer: ReturnType<typeof setTimeout> | undefined;
const postedPreviews = new Map<string, string>(); // local listing id (st.posted) → preview object URL

/**
 * The photo a listing's tile shows (view.ts, for Discover, Studio, the item page and Manage).
 * Synchronous like the rest of api.ts: it returns what is cached and, when that URL is about to
 * expire, signs it again in the background.
 * @param id A listing id: a database id, or the local id of one published this session.
 * @returns A photo URL, or "" when there is none (yet): the tile then keeps its colour and icon.
 */
export function photoFor(id: string): string {
  const preview = postedPreviews.get(id);
  if (preview) return preview;
  const path = firstPhotos.get(id);
  const signed = path ? signedPhotos.get(path) : undefined;
  if (!path || !signed) return '';
  if (needsResign(signed.at, Date.now())) queueSign(path);
  return signed.url;
}

// Reads the first photo of each listing (RLS returns only the visible ones), then signs them in one call.
async function loadPhotos(listingIds: string[]): Promise<void> {
  const sb = browserSupabase();
  if (!sb || listingIds.length === 0) return;
  const r = await sb.from('listing_photos').select('listing_id, path, position').in('listing_id', listingIds);
  if (r.error || !r.data) {
    console.warn('StudioLoop: could not load listing photos (' + (r.error?.code || 'unknown') + '); cards keep their tiles.');
    return;
  }
  for (const [id, path] of firstPhotoPaths(r.data as { listing_id: string | null; path: string; position: number }[])) firstPhotos.set(id, path);
  const unsigned = [...new Set(listingIds.map((id) => firstPhotos.get(id)).filter((p): p is string => !!p && !signedPhotos.has(p)))];
  await signPhotos(unsigned, false);
}

// Batches the paths that need a fresh URL, so many cards drawn at once make one request.
function queueSign(path: string): void {
  signQueue.add(path);
  if (signTimer) return;
  signTimer = setTimeout(() => {
    signTimer = undefined;
    const paths = [...signQueue];
    signQueue.clear();
    void signPhotos(paths, false);
  }, 0);
}

async function signPhotos(paths: string[], retry: boolean): Promise<void> {
  const sb = browserSupabase();
  if (!sb || paths.length === 0) return;
  const r = await sb.storage.from('listing-photos').createSignedUrls(paths, SIGNED_URL_SECONDS);
  if (r.error || !r.data) {
    console.warn('StudioLoop: could not sign listing photos; cards keep their tiles.');
    return;
  }
  const at = Date.now();
  for (const s of r.data) {
    if (s.error || !s.signedUrl || !s.path) continue;
    signedPhotos.set(s.path, { url: s.signedUrl, at, retried: retry });
    watchLoad(s.path, s.signedUrl);
  }
  listener?.rerender();
}

// Tiles draw photos as CSS backgrounds, which report no load errors, so the same URL is loaded once
// here (the browser then serves the tile from its cache). On an error the URL is signed again once;
// if that one fails too, the photo is dropped and the tile shows its colour and icon. No loop.
function watchLoad(path: string, url: string): void {
  if (typeof Image === 'undefined') return;
  const img = new Image();
  img.onerror = () => {
    const now = signedPhotos.get(path);
    if (!now || now.url !== url) return;
    if (now.retried) { signedPhotos.delete(path); listener?.rerender(); return; }
    void signPhotos([path], true);
  };
  img.src = url;
}

// The just-published listing keeps its first local preview as its photo; resetPost() no longer owns it.
function keepPostedPreview(localId: string): void {
  const first = postSlots[0];
  if (!first || !first.preview) return;
  postedPreviews.set(localId, first.preview);
  first.preview = '';
}

// A post that reached Publish without any uploaded photo: never stored, kept out of Discover, and
// the seller is told to add the photo again.
function refuseWithoutPhoto(localId: string): void {
  heldListings.add(localId);
  listener?.toast(NO_PHOTO_TOAST);
  listener?.rerender();
}

// ---------- Loopy's message draft (T8) ----------
/**
 * A message Loopy drafted for the buy sheet, already checked on the server (offer, slot, Safety words),
 * with the line that goes under "Loopy drafted this" (what the tools found).
 */
export type LoopyMessage = { message: string; note: string | null; offer: number; slot_key: string | null };
type LoopyReply = { source: string; message: string | null; note?: string | null; offer: number; slot_key: string | null };

const loopyDrafts = new Map<string, Promise<LoopyMessage | null>>();
// The Loopy draft the open buy sheet is showing, so the sheet can show Loopy's note next to it.
let shownLoopy: { listingId: string; draft: LoopyMessage } | null = null;

/**
 * Asks /api/loopy to draft the buyer's first message. App.tsx calls it when the buy sheet opens with
 * the prototype's untouched message.
 * @param listingId The listing in the buy sheet.
 * @param offer The offer the sheet shows; the draft states exactly this amount.
 * @returns Loopy's message, or null on any failure (the sheet then keeps the prototype's template).
 *   One request per listing and offer: reopening the sheet, or React running the effect twice in
 *   development, reuses it instead of paying for another agent run.
 */
export function loopyDraft(listingId: string, offer: number): Promise<LoopyMessage | null> {
  if (!browserSupabase()) return Promise.resolve(null);
  const key = listingId + ':' + offer;
  let pending = loopyDrafts.get(key);
  if (!pending) {
    pending = postJson<LoopyReply>('/api/loopy', { listing_id: listingId, offer }, 25000).then(function (r) {
      if (!r || r.source !== 'claude' || !r.message) return null;
      return { message: r.message, note: r.note || null, offer: r.offer, slot_key: r.slot_key };
    });
    loopyDrafts.set(key, pending);
  }
  return pending;
}

/**
 * Records which Loopy draft the buy sheet now shows (App.tsx calls it when it puts the draft in the
 * message box), or that it shows none (null: the sheet closed or went back to the template).
 * @param listingId The listing in the buy sheet.
 * @param draft The draft now in the message box, or null.
 */
export function showLoopyDraft(listingId: string, draft: LoopyMessage | null): void {
  shownLoopy = draft ? { listingId, draft } : null;
}

/**
 * The Loopy draft the buy sheet shows for a listing, if any.
 * @param listingId The listing in the buy sheet.
 * @returns The draft, or null when the sheet shows the prototype's template.
 */
export function shownLoopyDraft(listingId: string): LoopyMessage | null {
  return shownLoopy && shownLoopy.listingId === listingId ? shownLoopy.draft : null;
}

/**
 * The line under "Loopy drafted this" (the buy sheet's one approved addition), e.g. "Checked 3 options ·
 * found 2 shared times". Empty unless Claude's draft is in the box for this listing and offer, so the
 * line never sits over the prototype's template or a message about another price.
 * @param listingId The listing in the buy sheet.
 * @param offer The offer the sheet shows.
 * @returns The line, or "".
 */
export function loopyNote(listingId: string, offer: number): string {
  const shown = shownLoopyDraft(listingId);
  return shown && shown.offer === offer && shown.note ? shown.note : '';
}
