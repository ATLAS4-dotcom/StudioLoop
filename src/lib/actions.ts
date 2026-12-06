// The prototype's class methods (say, mark, go, setDeal, item, slotsFor, signIn, runDraft, patchMg, jump),
// ported one-to-one from design/Final-P0.dc.html. Timers go through store.later() and are cleared on unmount.

import { DRAFTS, SELLER_FREE, type Item } from './mock';
import { overlapSlots } from './algo/slots';
import {
  canResend, getDraft, getSlots, getListing, holdUntilVerified, requestCode, requestDraft, resendCode as resendCodeNow, restoreAccount, RESEND_MS, saveDeal, saveListing, SEND_FAILED_TOAST, signOutAccount, studioMg, takeAfterVerify, verifyCode,
} from './api';
import { view } from './view';
import { backendConfigured } from './supabase/configured';
import { collegeProvedBy } from './algo/cunyEmail';
import { initialState, type Deal, type Mg, type Screen, type Slot, type State } from './state';
import type { Store } from './store';
import type { DealAction } from './ai/schemas';

/** The prototype's item(id): one listing, read through api.ts. */
export function item(id: string): Item | undefined {
  return getListing(id);
}

/**
 * The prototype's slotsFor(): the meetup slots you share with a listing's seller, for the buy sheet.
 * @param free Your free grid (used only without a backend).
 * @param listingId The listing; with a backend its slots come from the server (loadSlots), because the
 *   seller's free hours are private. Without one, the prototype's sample seller hours (SELLER_FREE).
 * @returns At most two slots; none while the server has not answered yet.
 */
export function slotsFor(free: State['free'], listingId?: string): Slot[] {
  if (backendConfigured()) return (listingId && getSlots(listingId)) || [];
  return overlapSlots(free, SELLER_FREE);
}

/**
 * The prototype's class methods (say, mark, go, setDeal, runDraft, jump, …) bound to the store.
 * @param store The state store's get, set, later and clearTimers.
 * @returns The actions view() and the screens use.
 */
export function makeActions(store: Pick<Store, 'get' | 'set' | 'later' | 'clearTimers'>) {
  const { get, set, later, clearTimers } = store;

  const say = (t: string) => { set({ toast: t }); later(2800, function () { if (get().toast === t) { set({ toast: '' }); } }); };
  const mark = (k: string) => { set(function (p) { const d = Object.assign({}, p.done); d[k] = true; return { done: d }; }); };
  const go = (screen: Screen) => { set({ screen: screen, sheet: '' }); };
  // B2: a change that stands for a deal step (accept the counter, confirm, rate, …) names it, and the step
  // goes to the server; a change without a step stays on screen only.
  const setDeal = (id: string, patch: Partial<Deal>, step?: DealAction) => { set(function (p) { const d = Object.assign({}, p.deals); d[id] = Object.assign({}, d[id] || {}, patch) as Deal; return { deals: d }; }); saveDeal(id, patch, step); };
  const signIn = (home: Screen) => { set({ signed: true, screen: home, ds: 'populated', freeMode: 'edit' }); mark('signup'); };
  // Backend: the same steps and timing; at 2.6 s the review opens with Claude's draft if it is ready,
  // otherwise as soon as it arrives (all four steps show done meanwhile). No photos, or any failure:
  // the prototype's sample draft, exactly as before. Claude may correct the kind (“Loopy guesses from the photos”).
  const runDraft = () => {
    const pending = requestDraft(get().ptype);
    [1, 2, 3, 4].forEach(function (n) { later(550 * n, function () { if (get().screen === 'post2') { set({ dstep: n }); } }); });
    later(2600, function () { void pending.then(function (r) { if (get().screen === 'post2') { const k = r ? r.kind : get().ptype; const d = r ? r.draft : getDraft(k); set({ screen: 'post3', ptype: k, dTitle: d.t, dDesc: d.d, dPrice: d.p }); } }); });
  };
  // Backend: the Manage screen's changes to a listing you published are also saved (saveListing).
  // A listing loaded from the database starts from its saved price and flags (studioMg), not the
  // prototype's default, so the first edit never resets the price to $20.
  const patchMg = (p: Partial<Mg>) => {
    set(function (s) { const m = Object.assign({}, s.mg); m[s.mgId] = Object.assign({}, m[s.mgId] || studioMg(s.mgId) || { price: 20, mto: false, paused: false, sold: false }, p); return { mg: m }; });
    const now = get();
    saveListing(now.mgId, Object.assign({ price: 20, mto: false, paused: false, sold: false }, studioMg(now.mgId), now.mg[now.mgId], p));
  };
  // ---------- sign-in with an emailed code (B1) ----------
  // Create and Sign in move to Verify at once, as in the prototype; the email goes out in the background.
  const sendCode = (from: 'create' | 'login') => {
    void requestCode(get().email.trim(), from).then(function (ok) { if (!ok) { say(SEND_FAILED_TOAST); } });
  };
  // Resend: ignored for a minute after a code (the label says "in 1 min"); "✓ New code sent" for a minute after.
  const resendCode = () => {
    if (!canResend()) return;
    void resendCodeNow().then(function (ok) {
      if (!ok) { say(SEND_FAILED_TOAST); return; }
      set({ resent: true });
      later(RESEND_MS, function () { set({ resent: false }); });
    });
  };
  // Verify: a wrong or expired code shows the prototype's error. A right one ticks the steps as before,
  // then restores a saved account (home) or continues onboarding (About you). A BMCC student address
  // proves the college, so it becomes BMCC.
  const checkCode = () => {
    const st = get();
    void verifyCode(st.code).then(async function (r) {
      if (r === 'busy') return;
      if (r === 'wrong') { if (get().code === st.code) { set({ codeErr: true }); } return; }
      const proved = collegeProvedBy(st.email);
      set(proved ? { codeOk: true, college: proved } : { codeOk: true });
      const held = takeAfterVerify();
      const saved = await restoreAccount();
      later(700, function () {
        if (get().screen !== 'verify') return;
        if (held) {
          // Back to the review screen, the buy sheet or the Ask sheet, as it was, and finish it.
          set(Object.assign({}, saved || {}, proved ? { college: proved } : {}, { screen: held.screen, sheet: held.sheet, signed: true }));
          const v = view(get(), self);
          if (held.kind === 'publish') { v.publish(); } else if (held.kind === 'question') { v.sendAsk(); } else if (held.kind === 'share') { v.share(); } else { v.sendBuy(); }
          return;
        }
        if (!saved) { set({ screen: 'about' }); return; }
        set(proved ? Object.assign({}, saved, { college: proved }) : saved);
        signIn('feed');
      });
    });
  };
  // Publishing, offering, asking a seller and sharing your Studio need a verified CUNY email (the server
  // checks it too). An anonymous session goes to Create first; State keeps the draft, offer or question,
  // and checkCode finishes the action.
  const requireEmail = (kind: 'publish' | 'offer' | 'question' | 'share') => {
    const st = get();
    holdUntilVerified(kind, st.screen, st.sheet);
    set({ screen: 'create', sheet: '', emailErr: false, code: '', codeErr: false, codeOk: false, resent: false });
  };
  // A reload with a signed-in email session goes straight home with the saved account.
  const resumeSession = () => {
    void restoreAccount().then(function (saved) {
      if (!saved || get().signed || get().screen !== 'welcome') return;
      set(saved);
      signIn('feed');
    });
  };
  // The prototype's sign-out (a fresh state on Sign in), and the session really ends.
  const signOut = () => {
    clearTimers();
    const f = initialState(); f.screen = 'login'; f.done = get().done;
    set(f);
    void signOutAccount();
  };
  const jump = (k: string) => {
    const base: Partial<State> = { signed: true, ds: 'populated', sheet: '', freeMode: 'edit' };
    if (k === 'signup') { const f = initialState(); f.done = get().done; set(f); return; }
    if (k === 'course') { set(Object.assign(base, { screen: 'feed', q: 'BIO 210', chip: 'all' })); mark('course'); return; }
    if (k === 'send') { set(Object.assign(base, { screen: 'item', item: 'bio', offer: 33, slot: 0, buyEdited: false, sheet: 'buy' })); return; }
    const slots = slotsFor(get().free);
    if (k === 'counter') { setDeal('bio', { stage: 'counter', offer: 33, counter: 34, msg: 'Hi Andre! I need this for BIO 210 this spring. Would you take $33?', slots: slots, slot: 0 }); set(Object.assign(base, { screen: 'deal', item: 'bio' })); return; }
    if (k === 'rated') { setDeal('bio', { stage: 'accepted', offer: 33, price: 34, counterSeen: true, counter: 34, msg: 'Hi Andre! I need this for BIO 210 this spring. Would you take $33?', slots: slots, slot: 0 }); set(Object.assign(base, { screen: 'deal', item: 'bio' })); return; }
    if (k === 'reply') { set(Object.assign(base, { screen: 'deal', item: 'leo', leo: 'offer' })); return; }
    if (k === 'post') { set(Object.assign(base, { screen: 'post1', photos: 0, ptype: 'diy' })); return; }
    if (k === 'safety') { set(Object.assign(base, { screen: 'post3', ptype: 'diy', photos: 2, dTitle: 'Crochet bucket hat + vape pen case', dDesc: DRAFTS.diy.d, dPrice: 26 })); mark('safety'); return; }
  };

  const self = { get, set, later, clearTimers, say, mark, go, setDeal, item, slotsFor, signIn, runDraft, patchMg, jump, sendCode, resendCode, checkCode, requireEmail, resumeSession, signOut };
  return self;
}

export type Actions = ReturnType<typeof makeActions>;
