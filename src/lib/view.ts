// view(state, actions): the port of renderVals() in design/Final-P0.dc.html.
// Ported nearly line by line. Each slice adds its own section of renderVals().
// Slice 0: screen and sheet flags, tab bar (with the okList it counts), toast, Welcome handlers.

import { SPOTS, type Item } from './mock';
import type { Actions } from './actions';
import type { Deal, Screen, State } from './state';

export function view(st: State, a: Actions) {
  const sc = st.screen;
  const set = a.set;
  // ---------- deals ----------
  const slots = a.slotsFor(st.free);
  const slotOf = function (d: Deal | null) { return (d && d.slots && d.slots[d.slot || 0]) || slots[0] || { when: 'Wed, Dec 9 · 12:30 PM', where: SPOTS[0] }; };
  const okList: { title: string; body: string; btn: string; go: () => void }[] = [];
  Object.keys(st.deals).forEach(function (id) {
    const d = st.deals[id], x = a.item(id) as Item;
    if (d.stage === 'counter') { okList.push({ title: x.seller + ' countered $' + d.counter, body: 'Loopy: still inside the fair range (' + x.fair + '). Accept or keep your offer.', btn: 'Review offer', go: function () { set({ screen: 'deal', item: id }); } }); }
    if (d.stage === 'accepted') { okList.push({ title: x.seller + ' accepted $' + d.price, body: 'Loopy booked ' + slotOf(d).when + ' at the ' + slotOf(d).where.toLowerCase() + '. Confirm it.', btn: 'Review meetup', go: function () { set({ screen: 'deal', item: id }); } }); }
  });
  if (st.leo === 'offer') { okList.push({ title: 'Leo offered $20 for your bucket hat', body: 'Loopy drafted: “Yes, navy works! I can do $22 since navy yarn costs more.”', btn: 'Review reply', go: function () { set({ screen: 'deal', item: 'leo' }); } }); }
  if (st.kim === 'request') { okList.push({ title: 'Maya sent a quote for your custom pair', body: '$' + Math.min(st.cBudget, 19) + ', ready ' + st.cBy + '. Accept to book a meetup.', btn: 'Review quote', go: function () { set({ screen: 'deal', item: 'kim' }); } }); }
  const pendingN = okList.length;
  const mkTab = function (k: 'feed' | 'loopy' | 'studio') { const map: Partial<Record<Screen, string>> = { feed: 'feed', item: 'feed', maker: 'feed', loopy: 'loopy', deal: 'loopy', ticket: 'loopy', studio: 'studio', post1: 'studio', post2: 'studio', post3: 'studio', posted: 'studio', manage: 'studio', settings: 'studio', free: 'studio' }; const b = k === 'loopy' && pendingN > 0; return { cur: (map[sc] === k ? 'page' : 'false') as 'page' | 'false', hasBadge: b, badge: String(pendingN), badgeAria: pendingN + ' waiting for your OK', go: function () { set({ screen: k, sheet: '' }); } }; };
  const tabScreens: Partial<Record<Screen, number>> = { feed: 1, loopy: 1, studio: 1 };
  return {
    sWelcome: sc === 'welcome', sCreate: sc === 'create', sVerify: sc === 'verify', sAbout: sc === 'about', sWhy: sc === 'why', sInterests: sc === 'interests', sFree: sc === 'free', sNotify: sc === 'notify', sLogin: sc === 'login',
    sFeed: sc === 'feed', sItem: sc === 'item', sMaker: sc === 'maker', sLoopy: sc === 'loopy', sDeal: sc === 'deal', sTicket: sc === 'ticket', sStudio: sc === 'studio', sPost1: sc === 'post1', sPost2: sc === 'post2', sPost3: sc === 'post3', sPosted: sc === 'posted', sManage: sc === 'manage', sSettings: sc === 'settings',
    // onboarding
    goCreate: function () { set({ screen: 'create', codeErr: false }); }, goLogin: function () { set({ screen: 'login', loginErr: '' }); }, goWelcome: function () { set({ screen: 'welcome' }); },
    // sheets
    shBuy: st.sheet === 'buy', shAsk: st.sheet === 'ask', shCustom: st.sheet === 'custom', shReport: st.sheet === 'report', shRate: st.sheet === 'rate', shPhoto: st.sheet === 'photo',
    closeSheet: function () { set({ sheet: '' }); },
    // tab bar
    showTabs: st.signed && tabScreens[sc] === 1,
    tabFeed: mkTab('feed'), tabLoopy: mkTab('loopy'), tabStudio: mkTab('studio'),
    // toast
    toastOn: !!st.toast, toast: st.toast, toastPos: st.signed && tabScreens[sc] === 1 ? '' : 'bottom:auto;top:52px',
  };
}

export type View = ReturnType<typeof view>;
