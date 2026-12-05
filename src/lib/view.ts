// view(state, actions): the port of renderVals() in design/Final-P0.dc.html.
// Ported nearly line by line, in the prototype's order. Each slice adds its own section of renderVals().
// Left out on purpose (demo panel and status bar are not rendered): doneCount, guide, reset, states, stateNote, statusRight.
// Slice 0: screen and sheet flags, tab bar (with the okList it counts), toast, Welcome handlers.
// Slice 1: onboarding (create, verify, about, why, interests, free, notify, login).
// Slice 2: discover (feed, search, course ladder, Academics filter, item, maker) and the buy, ask and custom sheets.

import { DAYS, DEMO_CODE, HOURS, ICON, INTERESTS, KB, KL, LADDER, LOGIN_RE, MAJORS, SCHOOLS, SPOTS, WHY, type IconKey, type Item, type Kind } from './mock';
import { getListings, sendOffer } from './api';
import { simOfferReply } from './sim';
import type { Actions } from './actions';
import type { Deal, Screen, State } from './state';

// The prototype's handlers read e.target.value; React's ChangeEvent fits this shape.
export type ValEvent = { target: { value: string } };

// A Discover listing: one of ITEMS, or one of your own posts (mine: true), as built in renderVals().
type Listing = { id: string; k: Kind; t: string; seller: string; cat: string; course?: string; price: number; tile: string; ic: IconKey; tags: string[]; mine?: boolean; fair?: string; offer?: number };

export function view(st: State, a: Actions) {
  const sc = st.screen, ds = st.ds;
  const set = a.set;
  const C = { ACC: 'var(--accent)', OK: 'var(--ok)', MUT: 'var(--muted)', LINE: 'var(--line)', S2: 'var(--surface-2)' };
  const tf = function (b: boolean) { return b ? 'true' : 'false'; };
  // ---------- onboarding ----------
  const emailOk = LOGIN_RE.test((st.email || '').trim());
  const cs = (SCHOOLS.filter(function (x) { return x[0] === st.college; })[0] || SCHOOLS[0]);
  const pw = st.pw || '', local = (st.email || '').split('@')[0].split('.')[0].toLowerCase(), nm = (st.first || '').toLowerCase();
  const r1 = pw.length >= 8, r2 = /[0-9]|[^A-Za-z0-9]/.test(pw), r3 = pw.length > 0 && !(local.length >= 3 && pw.toLowerCase().indexOf(local) >= 0) && !(nm.length >= 3 && pw.toLowerCase().indexOf(nm) >= 0);
  const match = pw.length > 0 && pw === st.pw2, createOk = emailOk && r1 && r2 && r3 && match;
  const rule = function (ok: boolean, t: string) { return { mark: ok ? '✓' : '○', fg: ok ? C.OK : C.MUT, text: t }; };
  const vs = function (ok: boolean, t: string, pend?: boolean) { return { bg: ok ? C.OK : (pend ? C.ACC : C.S2), fg: ok || pend ? 'var(--on-accent)' : C.MUT, mark: ok ? '✓' : '…', text: t }; };
  const freeKeys = Object.keys(st.free).filter(function (k) { return st.free[k]; });
  const home: Screen = st.why.indexOf('buy') >= 0 || !st.why.length ? 'feed' : (st.why.indexOf('sell') >= 0 ? 'studio' : 'feed');
  const notifRow = function (k: keyof State['notif'], t: string, s: string) { return { k: k, t: t, s: s }; };
  // ---------- discover ----------
  const q = (st.q || '').trim(), ql = q.toLowerCase();
  const cm = q.toUpperCase().replace(/[^A-Z0-9]/g, '').match(/^([A-Z]{2,4})(\d{3})$/), course = cm ? cm[1] + ' ' + cm[2] : '';
  const posts: Listing[] = st.posted.map(function (p) { return { id: p.id, k: p.k, t: p.t, seller: 'You', cat: p.cat, course: p.k === 'book' ? p.cat : '', price: p.p, tile: p.tile, ic: p.ic, tags: [], mine: true }; });
  const all: Listing[] = (getListings() as Listing[]).concat(posts);
  const isAcad = function (x: Listing) { return x.k === 'book' || !!x.course; };
  let list = all.filter(function (x) { return (st.chip === 'all' || (st.chip === 'acad' ? isAcad(x) : x.k === st.chip)) && (course ? x.course === course : (!ql || (x.t + ' ' + x.seller + ' ' + x.cat + ' ' + KL[x.k]).toLowerCase().indexOf(ql) >= 0)); });
  const fy = function (x: Listing) { return x.tags.some(function (t) { return st.interests.indexOf(t) >= 0; }); };
  if (!q && st.chip === 'all') { list = list.filter(fy).concat(list.filter(function (x) { return !fy(x); })); }
  const lad = course && LADDER[course];
  const cheapest = all.filter(function (x) { return x.course === course && x.k === 'book' && !x.mine; })[0];
  const ladderRows: { title: string; sub: string; price: string; cls: string; icon: string; bg: string; go: () => void }[] = [];
  if (lad) {
    ladderRows.push(lad.lib ? { title: 'Library reserve copy', sub: 'Free · 2-hour loan · 2nd floor desk', price: 'Free', cls: 'p-ok', icon: ICON.lib, bg: '#DDF3E6', go: function () { a.say('Reserve copies are for in-library use. Loopy saved the call number to your notes.'); } } : { title: 'Library reserve', sub: 'Not on reserve this term', price: '—', cls: 'p-wait', icon: ICON.lib, bg: '#F1F1F4', go: function () {} });
    if (cheapest) { ladderRows.push({ title: cheapest.seller + '’s used copy', sub: 'Fair ' + cheapest.fair + ' · verified classmate', price: '$' + cheapest.price, cls: 'p-info', icon: ICON.book, bg: cheapest.tile, go: function () { set({ item: cheapest.id, screen: 'item', prev: 'feed' }); } }); }
    ladderRows.push({ title: 'BMCC bookstore, new', sub: 'In stock', price: '$' + lad.store, cls: 'p-wait', icon: ICON.store, bg: '#ECE6DA', go: function () { a.say('The bookstore copy costs $' + (lad.store - (cheapest ? cheapest.price : 0)) + ' more.'); } });
  }
  const feedEmpty = ds === 'empty' || list.length === 0;
  const it0 = a.item(st.item) || getListings()[0];
  const dealFor = function (id: string) { return st.deals[id] || null; };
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
  const buyItem = it0, bd = dealFor(buyItem.id);
  const defaultMsg = 'Hi ' + buyItem.seller.split(' ')[0] + '! ' + (buyItem.k === 'book' ? 'I need this for ' + buyItem.course + ' this spring. ' : 'I love this! ') + 'Would you take $' + st.offer + '? I’m free ' + ((slots[st.slot] || slots[0] || { when: '' }).when.replace(' · ', ' at ')) + '.';
  const QS = buyItem.k === 'book' ? ['Includes lab manual?', 'Which edition?', 'Any writing inside?', 'Still available?'] : ['Still available?', 'Other colors?', 'How long to make?', 'Materials?'];
  const ASK: Record<string, string> = { 'Includes lab manual?': 'does it include the lab manual?', 'Which edition?': 'which edition is it exactly?', 'Any writing inside?': 'is there writing or highlighting inside?', 'Still available?': 'is it still available?', 'Other colors?': 'could you make it in other colors?', 'How long to make?': 'how long does one take to make?', 'Materials?': 'what materials do you use?' };
  return {
    sWelcome: sc === 'welcome', sCreate: sc === 'create', sVerify: sc === 'verify', sAbout: sc === 'about', sWhy: sc === 'why', sInterests: sc === 'interests', sFree: sc === 'free', sNotify: sc === 'notify', sLogin: sc === 'login',
    sFeed: sc === 'feed', sItem: sc === 'item', sMaker: sc === 'maker', sLoopy: sc === 'loopy', sDeal: sc === 'deal', sTicket: sc === 'ticket', sStudio: sc === 'studio', sPost1: sc === 'post1', sPost2: sc === 'post2', sPost3: sc === 'post3', sPosted: sc === 'posted', sManage: sc === 'manage', sSettings: sc === 'settings',
    // onboarding
    goCreate: function () { set({ screen: 'create', codeErr: false }); }, goLogin: function () { set({ screen: 'login', loginErr: '' }); }, goWelcome: function () { set({ screen: 'welcome' }); },
    college: st.college, setCollege: function (e: ValEvent) { set({ college: e.target.value, codeOk: false }); }, colleges: SCHOOLS.map(function (x) { return { v: x[0], label: x[1], sel: x[0] === st.college }; }),
    email: st.email, setEmail: function (e: ValEvent) { set({ email: e.target.value, emailErr: false, loginErr: '' }); }, emailBad: st.emailErr || (!!st.email && /@/.test(st.email) && !emailOk),
    pw: st.pw, pw2: st.pw2, setPw: function (e: ValEvent) { set({ pw: e.target.value }); }, setPw2: function (e: ValEvent) { set({ pw2: e.target.value }); }, strongPw: function () { set({ pw: 'Loop-Swap-2026', pw2: 'Loop-Swap-2026' }); },
    pwRules: [rule(r1, 'At least 8 characters'), rule(r2, 'A number or symbol'), rule(r3, 'Not your email or name')],
    matchText: !st.pw2 ? 'Type it again to confirm.' : (match ? '✓ Passwords match' : 'Passwords don’t match yet'), matchFg: match ? C.OK : C.MUT,
    createDis: !createOk, createNext: function () { if (!createOk) { if (!emailOk) { set({ emailErr: true }); } return; } set({ screen: 'verify', code: '', codeErr: false, codeOk: false, resent: false }); },
    code: st.code, setCode: function (e: ValEvent) { set({ code: String(e.target.value || '').replace(/\D/g, '').slice(0, 6), codeErr: false }); },
    codeBoxes: [0, 1, 2, 3, 4, 5].map(function (n) { const cur = !st.codeOk && n === Math.min(st.code.length, 5); return { d: st.code.charAt(n), bc: st.codeOk ? C.OK : (cur ? C.ACC : C.LINE), bw: cur || st.codeOk ? '2px' : '1px' }; }),
    fillCode: function () { set({ code: DEMO_CODE, codeErr: false }); }, codeErr: st.codeErr,
    resendLabel: st.resent ? '✓ New code sent' : 'Resend code (in 1 min)', resend: function () { set({ resent: true }); },
    vsteps: [vs(emailOk, 'CUNY Login email (login.cuny.edu)'), vs(true, 'Not a throwaway account'), vs(st.codeOk, 'You own this inbox', true), vs(st.codeOk, 'Enrolled at ' + cs[0] + ' (CUNY check)', true)],
    verifyDis: st.code.length !== 6 || st.codeOk,
    verify: function () { if (st.code !== DEMO_CODE) { set({ codeErr: true }); return; } set({ codeOk: true }); a.later(700, function () { set({ screen: 'about' }); }); },
    first: st.first, last: st.last, setFirst: function (e: ValEvent) { set({ first: e.target.value, nameErr: false }); }, setLast: function (e: ValEvent) { set({ last: e.target.value }); },
    major: st.major, setMajor: function (e: ValEvent) { set({ major: e.target.value }); }, majors: MAJORS.map(function (m) { return { v: m, sel: m === st.major }; }),
    collegeShort: cs[0], changeCollege: function () { set({ screen: 'create', codeOk: false, code: '' }); },
    shownName: ((st.first || '').trim() || 'You') + (st.last ? ' ' + st.last.trim().charAt(0).toUpperCase() + '.' : '') + ' · ' + cs[0] + ' · ' + st.major.split(' (')[0], nameErr: st.nameErr,
    aboutNext: function () { if (!(st.first || '').trim()) { set({ nameErr: true }); return; } set({ screen: 'why' }); },
    whyOpts: WHY.map(function (w) { const on = st.why.indexOf(w[0]) >= 0; return { label: w[1], sub: w[2], on: tf(on), tick: on ? '✓' : '', pick: function () { const l = st.why.slice(), n = l.indexOf(w[0]); if (n >= 0) { l.splice(n, 1); } else { l.push(w[0]); } set({ why: l }); } }; }),
    whyNext: function () { set({ screen: 'interests' }); },
    interestChips: INTERESTS.map(function (x) { const on = st.interests.indexOf(x) >= 0; return { label: x, on: tf(on), pick: function () { const l = st.interests.slice(), n = l.indexOf(x); if (n >= 0) { l.splice(n, 1); } else { l.push(x); } set({ interests: l }); } }; }),
    goFree: function () { set({ screen: 'free', freeMode: 'onb' }); },
    days: DAYS, freeOnb: st.freeMode === 'onb', freeEdit: st.freeMode !== 'onb',
    freeRows: HOURS.map(function (h) { return { label: (h > 12 ? h - 12 : h) + (h >= 12 ? ' PM' : ' AM'), cells: DAYS.map(function (dname, d) { const k = d + '-' + h, on = !!st.free[k]; return { on: tf(on), mark: on ? '✓' : '', aria: dname + ' ' + h + ':00, ' + (on ? 'free' : 'busy'), toggle: function () { const f = Object.assign({}, st.free); f[k] = !on; set({ free: f }); } }; }) }; }),
    freeCount: freeKeys.length + (freeKeys.length === 1 ? ' hour' : ' hours') + ' selected', freeBtn: st.freeMode === 'onb' ? 'Next' : 'Save free times',
    freeNext: function () { if (st.freeMode === 'onb') { set({ screen: 'notify' }); } else { set({ screen: 'settings' }); a.say('Saved. Loopy uses these for every meetup.'); } },
    finishOnb: function () { a.signIn(home); a.say('You’re in. Loopy will only notify you about what you picked.'); },
    finishOnbNo: function () { set({ notif: { deals: false, books: false, makers: false } }); a.signIn(home); },
    loginPw: st.loginPw, setLoginPw: function (e: ValEvent) { set({ loginPw: e.target.value, loginErr: '' }); }, savedPw: function () { set({ loginPw: 'Loop-Swap-2026', loginErr: '' }); },
    loginErrOn: !!st.loginErr, loginErr: st.loginErr, forgotLabel: st.forgot ? '✓ Reset link sent to your CUNY email' : 'Forgot password?', forgot: function () { set({ forgot: true }); },
    login: function () { if (!emailOk) { set({ loginErr: 'Use your CUNY Login email, like firstname.lastname12@login.cuny.edu.' }); return; } if (!st.loginPw) { set({ loginErr: 'Enter your password.' }); return; } a.signIn('feed'); },
    // discover
    q: st.q, setQ: function (e: ValEvent) { const v = e.target.value; set({ q: v }); if (/^[a-z]{2,4}\s?\d{3}$/i.test(v.trim()) && LADDER[v.trim().toUpperCase().replace(/^([A-Z]+)\s?(\d+)$/, '$1 $2')]) { a.mark('course'); } },
    clearQ: function () { set({ q: '', ds: 'populated' }); },
    chips: [['All', 'all'], ['DIY', 'diy'], ['Used', 'used'], ['Academics', 'acad']].map(function (c) { return { label: c[0], on: tf(st.chip === c[1]), pick: function () { set({ chip: c[1] }); } }; }),
    fPop: ds !== 'loading' && ds !== 'error' && !feedEmpty, fEmpty: ds !== 'loading' && ds !== 'error' && feedEmpty, fLoad: ds === 'loading', fErr: ds === 'error',
    ladOn: !!lad, ladCourse: course, ladder: ladderRows,
    followOn: st.why.indexOf('makers') >= 0 && !q && st.chip === 'all',
    follows: [['maya', 'Maya · 2 new', 'gem', '#EADCF2'], ['leo', 'Leo · 1 new', 'hat', '#E0EAD8'], ['nia', 'Nia · 3 new', 'plant', '#E8E4F4']].filter(function (m) { return m[0] !== 'maya' || st.following.indexOf('maya') >= 0; }).map(function (m) { return { label: m[1], icon: ICON[m[2] as IconKey], tile: m[3], open: function () { if (m[0] === 'maya') { set({ screen: 'maker', makerFrom: 'feed', item: 'ear' }); } else { a.say('Demo: Maya’s Studio is the one built out.'); } } }; }),
    feedTitle: st.chip === 'acad' && !q ? 'Academics · books and supplies' : course ? list.length + ' listing' + (list.length === 1 ? '' : 's') + ' for ' + course : (st.chip === 'all' && !q ? 'For you · ' + (st.interests.slice(0, 2).join(' and ').toLowerCase() || 'everything') + ' first' : list.length + (list.length === 1 ? ' result' : ' results')),
    feed: list.map(function (x) { return { title: x.t, meta: x.seller + ' · ' + x.cat, price: '$' + x.price, tile: x.tile, icon: ICON[x.ic], kind: KL[x.k] + (x.course ? ' · ' + x.course : ''), kindBg: KB[x.k], fy: !q && st.chip === 'all' && fy(x), aria: x.t + ', ' + KL[x.k] + ', $' + x.price + ', ' + x.seller, open: function () { if (x.mine) { set({ screen: 'manage', mgId: x.id }); } else { set({ screen: 'item', item: x.id, offer: x.offer, slot: 0, buyEdited: false }); } } }; }),
    qShown: q || 'CHE 201', watchLabel: st.watching.indexOf(q || 'CHE 201') >= 0 ? '✓ Loopy is watching' : 'Ask Loopy to watch for it',
    watch: function () { const w = q || 'CHE 201'; if (st.watching.indexOf(w) < 0) { set({ watching: st.watching.concat([w]) }); } a.say('Loopy will alert you when a classmate posts ' + w + '.'); },
    six: [1, 2, 3, 4, 5, 6], three: [1, 2, 3], four: [1, 2, 3, 4],
    retry: function () { set({ ds: 'loading' }); a.later(900, function () { set({ ds: 'populated' }); }); },
    toFeed: function () { set({ screen: 'feed', ds: 'populated', sheet: '' }); }, toLoopy: function () { a.go('loopy'); }, toStudio: function () { set({ screen: 'studio', ds: 'populated', sheet: '' }); },
    it: { title: it0.t, price: '$' + it0.price, fair: it0.fair, tile: it0.tile, icon: ICON[it0.ic], kind: KL[it0.k] + (it0.course && it0.k === 'book' ? ' · ' + it0.course : ''), kindBg: KB[it0.k], seller: it0.seller, sellerFirst: it0.seller.split(' ')[0], initials: it0.ini, sellerBg: it0.sbg, sellerMeta: it0.smeta, desc: it0.desc, isDiy: it0.id === 'ear', following: tf(st.following.indexOf('maya') >= 0), followLabel: st.following.indexOf('maya') >= 0 ? '✓ Following' : '+ Follow' },
    buyLabel: bd ? 'Open your deal' : 'Get it with Loopy',
    openBuy: function () { if (bd) { set({ screen: bd.stage === 'booked' ? 'ticket' : 'deal' }); } else { set({ sheet: 'buy' }); } },
    openAsk: function () { set({ sheet: 'ask', askQ: 0, askMsg: '' }); }, openCustom: function () { set({ sheet: 'custom' }); }, closeSheet: function () { set({ sheet: '' }); },
    toggleFollow: function () { const on = st.following.indexOf('maya') >= 0; set({ following: on ? [] : ['maya'] }); a.say(on ? 'Unfollowed Maya.' : 'Following Maya. Her new pieces show at the top of Discover.'); },
    mayaFollowing: tf(st.following.indexOf('maya') >= 0), makerFollowLabel: st.following.indexOf('maya') >= 0 ? '✓ Following Maya' : 'Follow Maya',
    openMaker: function () { set({ screen: 'maker', makerFrom: 'item' }); }, backItem: function () { set({ screen: st.makerFrom === 'item' ? 'item' : 'feed' }); },
    makerWorks: [{ t: 'Pearl earrings', m: 'In stock', p: '$15', tile: '#EADCF2' }, { t: 'Beaded bracelet', m: 'Made to order', p: '$12', tile: '#F2E4EA' }, { t: 'Charm necklace', m: 'Sold out', p: '$22', tile: '#E6E0F4' }, { t: 'Ring set', m: '2 left', p: '$10', tile: '#EFE2F2' }],
    // sheets
    shBuy: st.sheet === 'buy', shAsk: st.sheet === 'ask', shCustom: st.sheet === 'custom', shReport: st.sheet === 'report', shRate: st.sheet === 'rate',
    buyMsg: st.buyEdited ? st.buyMsg : defaultMsg, setBuyMsg: function (e: ValEvent) { set({ buyMsg: e.target.value, buyEdited: true }); },
    offerLabel: '$' + st.offer, offerDown: function () { set({ offer: Math.max(buyItem.lo - 2, st.offer - 1) }); }, offerUp: function () { set({ offer: Math.min(buyItem.price, st.offer + 1) }); },
    noSlots: slots.length === 0, slots: slots.map(function (s, n) { return { when: s.when, where: s.where, on: tf(st.slot === n), pick: function () { set({ slot: n }); } }; }),
    sendBuy: function () {
      const id = buyItem.id, off = st.offer, msg = st.buyEdited ? st.buyMsg : defaultMsg;
      a.setDeal(id, sendOffer({ stage: 'sent', offer: off, msg: msg, slots: slots, slot: st.slot }));
      set({ sheet: '', screen: 'loopy', ds: 'populated' }); a.mark('send'); a.say('Sent to ' + buyItem.seller.split(' ')[0] + '. Approved by you.');
      simOfferReply(a, buyItem, off);
    },
    qChips: QS.map(function (t, n) { return { label: t, on: tf(st.askQ === n), pick: function () { set({ askQ: n, askMsg: '' }); } }; }),
    askMsg: st.askMsg || ('Hi ' + buyItem.seller.split(' ')[0] + ', ' + ASK[QS[st.askQ]]),
    setAskMsg: function (e: ValEvent) { set({ askMsg: e.target.value }); },
    sendAsk: function () { set({ sheet: '' }); a.say('Question sent to ' + buyItem.seller.split(' ')[0] + '. Loopy will show the reply in Loopy.'); },
    cWhat: st.cWhat, setCWhat: function (e: ValEvent) { set({ cWhat: e.target.value }); }, cBudget: String(st.cBudget), cDown: function () { set({ cBudget: Math.max(10, st.cBudget - 1) }); }, cUp: function () { set({ cBudget: Math.min(40, st.cBudget + 1) }); },
    cBy: st.cBy, setCBy: function (e: ValEvent) { set({ cBy: e.target.value }); }, byOpts: ['Thu, Dec 10', 'Fri, Dec 11', 'Mon, Dec 14'].map(function (v) { return { v: v, sel: v === st.cBy }; }),
    sendCustom: function () { set({ sheet: '', kim: 'request', screen: 'loopy', ds: 'populated' }); a.say('Request sent to Maya. Loopy helped her quote.'); },
    // studio (toSettings: free-times edit mode, slice 1; editFree: buy sheet's "no shared hours" link, slice 2)
    toSettings: function () { set({ screen: 'settings', sheet: '' }); },
    editFree: function () { set({ screen: 'free', freeMode: 'edit', sheet: '' }); },
    // tab bar
    showTabs: st.signed && tabScreens[sc] === 1,
    tabFeed: mkTab('feed'), tabLoopy: mkTab('loopy'), tabStudio: mkTab('studio'),
    shPhoto: st.sheet === 'photo',
    // toast
    toastOn: !!st.toast, toast: st.toast, toastPos: st.signed && tabScreens[sc] === 1 ? '' : 'bottom:auto;top:52px',
    notifs: [notifRow('deals', 'Deal updates', 'Replies, offers, meetup reminders'), notifRow('books', 'Textbook alerts', 'When a copy for your courses is posted'), notifRow('makers', 'Makers you follow', 'New pieces, weekly at most')].map(function (n) { return { t: n.t, s: n.s, on: tf(st.notif[n.k]), toggle: function () { const o = Object.assign({}, st.notif); o[n.k] = !o[n.k]; set({ notif: o }); } }; }),
  };
}

export type View = ReturnType<typeof view>;
