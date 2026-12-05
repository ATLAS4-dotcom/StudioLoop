// The prototype's class methods (say, mark, go, setDeal, item, slotsFor, signIn, runDraft, patchMg, jump),
// ported one-to-one from design/Final-P0.dc.html. Timers go through store.later() and are cleared on unmount.

import { DRAFTS, SELLER_FREE, type Item } from './mock';
import { overlapSlots } from './algo/slots';
import { getDraft, getListing, requestDraft, saveDeal, saveListing, studioMg } from './api';
import { initialState, type Deal, type Mg, type Screen, type Slot, type State } from './state';
import type { Store } from './store';

/** The prototype's item(id): one listing, read through api.ts. */
export function item(id: string): Item | undefined {
  return getListing(id);
}

/**
 * The prototype's slotsFor(): the demo seller's free hours that you share, for the buy sheet.
 * @param free Your free grid.
 * @returns At most two slots; the logic lives in algo/slots.ts so the server computes the same ones.
 */
export function slotsFor(free: State['free']): Slot[] {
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
  // Backend: every deal change is also saved to Supabase in the background (saveDeal).
  const setDeal = (id: string, patch: Partial<Deal>) => { set(function (p) { const d = Object.assign({}, p.deals); d[id] = Object.assign({}, d[id] || {}, patch) as Deal; return { deals: d }; }); saveDeal(id, patch); };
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

  return { get, set, later, clearTimers, say, mark, go, setDeal, item, slotsFor, signIn, runDraft, patchMg, jump };
}

export type Actions = ReturnType<typeof makeActions>;
