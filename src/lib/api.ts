// Backend seam. Every read or write of app data goes through here.
// This phase: mock data from mock.ts; simulated replies live in sim.ts.
// Later: Supabase and the Claude API replace the insides; screens do not change.
// Kept synchronous so view() stays pure, like the prototype's renderVals(). Async work (Supabase,
// the AI routes) runs in the background and never blocks a render; on failure the demo data stays.

import { BANNED, DRAFTS, ITEMS, type Draft, type Item, type Kind } from './mock';
import type { Deal, Posted, State } from './state';
import type { DealRequest } from './ai/schemas';
import { browserSupabase } from './supabase/client';
import { ensureSession, syncAccountWith } from './account';

/** Every Discover listing. For now the prototype's ITEMS (T9 fills this from Supabase). */
export function getListings(): Item[] {
  return ITEMS;
}

/** One listing by id, or undefined. */
export function getListing(id: string): Item | undefined {
  return ITEMS.filter((x) => x.id === id)[0];
}

/** The user's deals by listing id. Empty for now (T9 loads them). */
export function getDeals(): Record<string, Deal> {
  return {};
}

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

/**
 * Whether Safety held the message sent with this listing's offer.
 * @param listingId The listing.
 * @returns true when held; false when nothing was sent or the check could not run (then the
 *   prototype's simulated reply goes ahead, as in Demo mode).
 */
export function dealOutcome(listingId: string): Promise<boolean> {
  return dealOutcomes[listingId] || Promise.resolve(false);
}

/**
 * Publishes a listing from the review screen (called by publish in view.ts).
 * @param listing The listing as the post flow built it.
 * @returns The listing as stored. For now it is kept in state only (T9 saves it to Supabase).
 *   If Safety's verdict on its text is anything but 'allow', it is held back from Discover (listingHeld)
 *   and the seller sees REVIEW_TOAST; the verdict usually is cached already from the review screen.
 */
export function publishListing(listing: Posted): Posted {
  const st = listener ? listener.get() : null;
  void holdIfReviewed(listing.id, listing.t, st ? st.dDesc : '');
  return listing;
}

// ---------- account (T3) ----------
// The signed-in user's profile id, once the first sync has finished. Browser only.
let profileId: string | null = null;
let syncChain: Promise<void> = Promise.resolve();

/** The signed-in user's profile id once the first account sync has finished, else null. */
export function currentProfileId(): string | null {
  return profileId;
}

/**
 * Saves the profile and free times to Supabase (App.tsx calls it, debounced, after sign-in and edits).
 * Calls are queued so two quick edits never sign in twice or race each other. Failures are logged and
 * swallowed: the app keeps working on local state (Demo mode).
 * @param st The current app state.
 * @returns A promise that settles when this save has finished.
 */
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

/**
 * Connects api.ts to the app (App.tsx). api.ts must stay synchronous for view(), so async results
 * reach the screen through this listener: get() reads state, rerender() redraws after a cache fills,
 * toast() shows a server-side outcome.
 * @param l The listener, or null on unmount.
 */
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
  if (!verdict.held) return;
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

let postPhotos: (Promise<string | null> | undefined)[] = [];
// Local previews (object URLs) of the chosen files, by slot: shown at once, before the upload ends.
let postPreviews: (string | undefined)[] = [];
let drafted: { kind: Kind; draft: Draft } | null = null;

/** Forgets the photos, previews and draft of the previous post. App.tsx calls it when Add photos opens empty. */
export function resetPost(): void {
  postPreviews.forEach((url) => { if (url) URL.revokeObjectURL(url); });
  postPreviews = [];
  postPhotos = [];
  drafted = null;
}

/**
 * Takes the file chosen in a photo slot and starts uploading it at once, so it is usually ready
 * by the time the seller taps "Let Loopy draft it".
 * @param slot The slot index, 0–2.
 * @param file The chosen file; anything that is not an image is ignored.
 */
export function pickPostPhoto(slot: number, file: File): void {
  if (!/^image\//.test(file.type) || slot < 0 || slot > 2) return;
  const target = filledSlot(slot);
  postPhotos[target] = uploadPhoto(target, file);
  const old = postPreviews[target];
  if (old) URL.revokeObjectURL(old);
  postPreviews[target] = URL.createObjectURL(file);
  if (listener) listener.rerender();
}

/**
 * The local preview of the photo chosen for a slot (view.ts shows it as the slot's background).
 * @param slot The slot index, 0–2.
 * @returns An object URL, or "" when no file was chosen for it (the prototype's placeholder shows).
 */
export function postPhotoUrl(slot: number): string {
  return postPreviews[slot] || '';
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
    await sb.from('listing_photos').insert({ path, position: slot }); // linked to the listing at publish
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
  const paths = (await Promise.all(postPhotos.map((p) => p ?? Promise.resolve(null)))).filter((p): p is string => !!p);
  if (!paths.length) return null;
  const r = await postJson<DraftReply>('/api/draft', { kind, paths: paths.slice(0, 3) }, 16000);
  if (!r || r.source !== 'claude') return null;
  drafted = { kind: r.kind, draft: r.draft };
  return drafted;
}

/**
 * The draft the review screen shows (view.ts: dType = getDraft(st.ptype), an approved exception).
 * @param kind The listing kind in state.
 * @returns Claude's draft for this post when it exists for this kind, otherwise the prototype's sample.
 */
export function getDraft(kind: Kind): Draft {
  return drafted && drafted.kind === kind ? drafted.draft : DRAFTS[kind] || DRAFTS.diy;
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
