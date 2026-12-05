// The prototype's class methods (say, mark, go, setDeal, item, slotsFor, signIn, runDraft, patchMg, jump),
// ported one-to-one from design/Final-P0.dc.html. Timers go through store.later() and are cleared on unmount.

import { DATES, DRAFTS, SELLER_FREE, SPOTS, type Item } from './mock';
import { getListing } from './api';
import { initialState, type Deal, type Mg, type Screen, type Slot, type State } from './state';
import type { Store } from './store';

export function item(id: string): Item | undefined {
  return getListing(id);
}

export function slotsFor(free: State['free']): Slot[] {
  const out: Slot[] = [];
  SELLER_FREE.forEach(function (k) { if (free[k]) { const d = Number(k.split('-')[0]), h = Number(k.split('-')[1]); out.push({ key: k, when: DATES[d] + ' · ' + (h > 12 ? h - 12 : h) + ':' + (h === 11 ? '15' : '30') + (h >= 12 ? ' PM' : ' AM'), where: SPOTS[out.length % 3] }); } });
  return out.slice(0, 2);
}

export function makeActions(store: Pick<Store, 'get' | 'set' | 'later' | 'clearTimers'>) {
  const { get, set, later, clearTimers } = store;

  const say = (t: string) => { set({ toast: t }); later(2800, function () { if (get().toast === t) { set({ toast: '' }); } }); };
  const mark = (k: string) => { set(function (p) { const d = Object.assign({}, p.done); d[k] = true; return { done: d }; }); };
  const go = (screen: Screen) => { set({ screen: screen, sheet: '' }); };
  const setDeal = (id: string, patch: Partial<Deal>) => { set(function (p) { const d = Object.assign({}, p.deals); d[id] = Object.assign({}, d[id] || {}, patch) as Deal; return { deals: d }; }); };
  const signIn = (home: Screen) => { set({ signed: true, screen: home, ds: 'populated', freeMode: 'edit' }); mark('signup'); };
  const runDraft = () => {
    [1, 2, 3, 4].forEach(function (n) { later(550 * n, function () { if (get().screen === 'post2') { set({ dstep: n }); } }); });
    later(2600, function () { if (get().screen === 'post2') { const d = DRAFTS[get().ptype]; set({ screen: 'post3', dTitle: d.t, dDesc: d.d, dPrice: d.p }); } });
  };
  const patchMg = (p: Partial<Mg>) => { set(function (s) { const m = Object.assign({}, s.mg); m[s.mgId] = Object.assign({}, m[s.mgId] || { price: 20, mto: false, paused: false, sold: false }, p); return { mg: m }; }); };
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
