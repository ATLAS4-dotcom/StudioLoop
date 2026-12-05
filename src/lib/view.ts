// view(state, actions): the port of renderVals() in design/Final-P0.dc.html.
// Ported nearly line by line, in the prototype's order. Each slice adds its own section of renderVals().
// Left out on purpose (demo panel and status bar are not rendered): doneCount, guide, reset, states, stateNote, statusRight.
// Slice 0: screen and sheet flags, tab bar (with the okList it counts), toast, Welcome handlers.
// Slice 1: onboarding (create, verify, about, why, interests, free, notify, login).

import { DAYS, DEMO_CODE, HOURS, INTERESTS, LOGIN_RE, MAJORS, SCHOOLS, SPOTS, WHY, type Item } from './mock';
import type { Actions } from './actions';
import type { Deal, Screen, State } from './state';

// The prototype's handlers read e.target.value; React's ChangeEvent fits this shape.
export type ValEvent = { target: { value: string } };

export function view(st: State, a: Actions) {
  const sc = st.screen;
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
    // sheets
    shBuy: st.sheet === 'buy', shAsk: st.sheet === 'ask', shCustom: st.sheet === 'custom', shReport: st.sheet === 'report', shRate: st.sheet === 'rate',
    closeSheet: function () { set({ sheet: '' }); },
    // studio (toSettings is used by the free-times edit mode, ported in slice 1)
    toSettings: function () { set({ screen: 'settings', sheet: '' }); },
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
