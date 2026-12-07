// view(state, actions): the port of renderVals() in design/Final-P0.dc.html.
// Ported nearly line by line, in the prototype's order. Each slice adds its own section of renderVals().
// Left out on purpose (demo panel and status bar are not rendered): doneCount, guide, reset, states, stateNote, statusRight.
// Slice 0: screen and sheet flags, tab bar (with the okList it counts), toast, Welcome handlers.
// Slice 1: onboarding (create, verify, about, why, interests, free, notify, login).
// Slice 2: discover (feed, search, course ladder, type filter, item, maker) and the buy, ask and custom sheets.
// Slice 3: loopy (inbox, deals, ticket) and the report and rate sheets.
// Slice 4: studio (studio, post flow, posted, manage, settings, sign out) and the profile photo sheet.

import { BANNED, DAYS, DEMO_CODE, HOURS, ICON, INTERESTS, KB, KL, LADDER, LOGIN_RE, MAJORS, SAMPLE_PHOTO, SCHOOLS, SPOTS, WHY, type IconKey, type Item, type Kind } from './mock';
import { currentProfileId, dealMessageSending, latestChatFromOther, sendDealMessage, codeFrom, demoSellersOn, getPortfolioSlug, sharePortfolio, stopSharingPortfolio, fallbackListing, followedMakers, getDealMessages, getDealsStatus, getSellerDeal, getSellerDeals, getSlots, askSeller, getQuestion, getQuestionMessages, getQuestions, questionSending, sendQuestionMessage, handoffSending, refreshDeals, sendHandoffCode, listingsFailed, loadMessages, sellerReply, cancelDeal, retryDeals, retryListings, getDraft, getListings, getStudio, hasPostPhoto, hasVerifiedEmail, heldUntilVerified, isSampleListing, isVerifiedSeller, listingFlag, listingHeld, listingsReady, loopyNote, NO_PHOTO_TOAST, shownLoopyDraft, savedListingId, savedStatus, photoFor, postPhotoUrl, publishListing, removePostPhoto, retryStudio, saveFollow, sendOffer, studioMg } from './api';
import { demoSellers } from './algo/seed';
import { collegeProvedBy } from './algo/cunyEmail';
import { backendConfigured } from './supabase/configured';
import { parsePrice, PRICE_MAX, priceNote, stepPrice } from './algo/price';
import { openDemoNote } from './demoNote';
import { chatSeenAt } from './chatSeen';
import { specialtyText, studioStats, type Sale } from './algo/studio';
import { simKeepOffer, simLeoAccepts, simOfferReply } from './sim';
import { canCancel, closedLine, closedStatus, defaultPick, sellerDraft, sellerStatus, suggestCounter, validCounter, type SellerPick } from './algo/dealFlow';
import type { SellerDeal } from './api';
import type { Actions } from './actions';
import { isErrorToast } from './toasts';
import type { Deal, DealStage, Mg, Screen, State } from './state';

// Maya L., the one demo maker with a Studio screen and a Follow button. With a backend, st.following
// holds profile ids, so following her stores her seeded profile id; the pure demo keeps 'maya'.
const MAYA_ID = demoSellers().get('Maya L.')?.id ?? 'maya';

// The prototype's handlers read e.target.value; React's ChangeEvent fits this shape.
export type ValEvent = { target: { value: string } };
// pickPhoto reads e.target.files, like the prototype's <input type="file"> handler.
export type FileEvent = { target: { files: FileList | null } };

// A Discover listing: one of ITEMS, or one of your own posts (mine: true), as built in renderVals().
// The current deal view (dl in renderVals): its shape depends on which deal is open.
type Msg = { cls: string; text: string; note: boolean };
type DealView = {
  msgs: Msg[]; head?: string; sub?: string; tile?: string; icon?: string; photo?: string; seller?: string; status?: string; cls?: string;
  sellerDraft?: boolean; draftLabel?: string; draftText?: string; draftNote?: string; draftBtn?: string;
  waiting?: boolean; counter?: boolean; counterPrice?: string; offerLabel?: string; fair?: string; storeNote?: string;
  accepted?: boolean; slotWhen?: string; slotWhere?: string; scam?: boolean; offCampus?: boolean;
  // B2: the seller's Accept / Counter / Decline reply, a closed deal's system line, the seller's booked
  // meetup line, and whether the deal can still be cancelled.
  sellerPick?: boolean; sellerCounter?: boolean; counterLabel?: string; counterErr?: boolean;
  closed?: string; booked?: string; canCancel?: boolean;
  // v0.5: the seller enters the buyer's handoff code after the meetup is booked; then one line until the rating.
  handoff?: boolean; handoffErr?: string; handoffLocked?: boolean; handoffDis?: boolean; handoffDone?: string;
  // v0.5: a question thread (st.item = 'q:' + id): both sides write in the sticky card.
  thread?: boolean;
  // v0.5.1: the chat after booking (a real booked deal): the composer under the messages, and its deal.
  chat?: boolean; chatId?: string;
  // The chat's messages, shown after the booked line (the deal's step messages stay in msgs, above it).
  chatMsgs?: Msg[];
};

// One of your works in Studio (BASE or a post), as built in renderVals().
type Work = { id: string; t: string; ic: IconKey; tile: string; k: Kind; views: number; saves: number; deals: number; isNew?: boolean; held?: boolean };

type Listing = { id: string; k: Kind; t: string; seller: string; cat: string; course?: string; price: number; tile: string; ic: IconKey; tags: string[]; mine?: boolean; fair?: string; offer?: number };

export function view(st: State, a: Actions) {
  const sc = st.screen, ds = st.ds;
  const set = a.set;
  const C = { ACC: 'var(--accent)', OK: 'var(--ok)', MUT: 'var(--muted)', LINE: 'var(--line)', S2: 'var(--surface-2)' };
  const tf = function (b: boolean) { return b ? 'true' : 'false'; };
  // ---------- onboarding ----------
  const emailOk = LOGIN_RE.test((st.email || '').trim());
  const cs = (SCHOOLS.filter(function (x) { return x[0] === st.college; })[0] || SCHOOLS[0]);
  // Backend B1: sign-in is code-only (no passwords); with a backend the code is emailed for real, and only a
  // BMCC student address proves the college (others are "CUNY verified").
  const real = backendConfigured(), createOk = emailOk, collegeOk = !real || collegeProvedBy(st.email || '') === cs[0];
  // With a backend, onboarding starts empty, so Next waits for the answers the app needs: a first name and
  // a major, and at least one goal. Interests and free times keep "Skip for now"; only Next needs a pick.
  const aboutOk = !!(st.first || '').trim() && !!st.major, whyOk = !real || st.why.length > 0;
  const vs = function (ok: boolean, t: string, pend?: boolean) { return { bg: ok ? C.OK : (pend ? C.ACC : C.S2), fg: ok || pend ? 'var(--on-accent)' : C.MUT, mark: ok ? '✓' : '…', text: t }; };
  const freeKeys = Object.keys(st.free).filter(function (k) { return st.free[k]; });
  const home: Screen = st.why.indexOf('buy') >= 0 || !st.why.length ? 'feed' : (st.why.indexOf('sell') >= 0 ? 'studio' : 'feed');
  const notifRow = function (k: keyof State['notif'], t: string, s: string) { return { k: k, t: t, s: s }; };
  // ---------- discover ----------
  const q = (st.q || '').trim(), ql = q.toLowerCase();
  const cm = q.toUpperCase().replace(/[^A-Z0-9]/g, '').match(/^([A-Z]{2,4})(\d{3})$/), course = cm ? cm[1] + ' ' + cm[2] : '';
  const posts: Listing[] = st.posted.filter(function (p) { return !listingHeld(p.id) && (savedStatus(p.id) || 'live') === 'live'; }).map(function (p) { return { id: p.id, k: p.k, t: p.t, seller: 'You', cat: p.cat, course: p.k === 'book' ? p.cat : '', price: p.p, tile: p.tile, ic: p.ic, tags: [], mine: true }; });
  const all: Listing[] = (getListings() as Listing[]).concat(posts);
  // Discover's chips are All, DIY and Used (approved change, v0.5.1): a textbook is a used item too, so
  // Used shows both. The 'book' kind stays, because it carries the course code and the cheapest-copy check.
  const inChip = function (x: Listing) { return st.chip === 'all' || x.k === st.chip || (st.chip === 'used' && x.k === 'book'); };
  let list = all.filter(function (x) { return inChip(x) && (course ? x.course === course : (!ql || (x.t + ' ' + x.seller + ' ' + x.cat + ' ' + KL[x.k]).toLowerCase().indexOf(ql) >= 0)); });
  const fy = function (x: Listing) { return x.tags.some(function (t) { return st.interests.indexOf(t) >= 0; }); };
  if (!q && st.chip === 'all') { list = list.filter(fy).concat(list.filter(function (x) { return !fy(x); })); }
  // LADDER's library reserves and bookstore prices are the prototype's unverified numbers: demo data,
  // so the course ladder shows only while the demo sellers are on.
  const lad = demoSellersOn() && course ? LADDER[course] : undefined;
  const cheapest = all.filter(function (x) { return x.course === course && x.k === 'book' && !x.mine; })[0];
  const ladderRows: { title: string; sub: string; price: string; cls: string; icon: string; bg: string; go: () => void }[] = [];
  if (lad) {
    ladderRows.push(lad.lib ? { title: 'Library reserve copy', sub: 'Free · 2-hour loan · 2nd floor desk', price: 'Free', cls: 'p-ok', icon: ICON.lib, bg: '#DDF3E6', go: function () { a.say('Reserve copies are for in-library use. Loopy saved the call number to your notes.'); } } : { title: 'Library reserve', sub: 'Not on reserve this term', price: '—', cls: 'p-wait', icon: ICON.lib, bg: '#F1F1F4', go: function () {} });
    if (cheapest) { ladderRows.push({ title: cheapest.seller + '’s used copy', sub: 'Fair ' + cheapest.fair + ' · verified classmate', price: '$' + cheapest.price, cls: 'p-info', icon: ICON.book, bg: cheapest.tile, go: function () { set({ item: cheapest.id, screen: 'item', prev: 'feed' }); } }); }
    ladderRows.push({ title: 'BMCC bookstore, new', sub: 'In stock', price: '$' + lad.store, cls: 'p-wait', icon: ICON.store, bg: '#ECE6DA', go: function () { a.say('The bookstore copy costs $' + (lad.store - (cheapest ? cheapest.price : 0)) + ' more.'); } });
  }
  const feedEmpty = ds === 'empty' || list.length === 0;
  // With a backend, Discover waits for its first load, and with no listings at all (demo sellers
  // switched off, nobody has posted yet) it says so instead of "No matches".
  const feedLoading = ds === 'loading' || (real && !listingsReady());
  // Real-only mode: a failed first load is Discover's own error state, never the prototype's ITEMS.
  const feedErr = ds === 'error' || (real && listingsFailed());
  const feedNone = real && !feedLoading && !feedErr && all.length === 0 && !q;
  const mayaKey = real ? MAYA_ID : 'maya', mayaOn = st.following.indexOf(mayaKey) >= 0;
  const openMakerFrom = function (id: string, x?: Listing) { if (id === mayaKey) { set({ screen: 'maker', makerFrom: 'feed', item: x ? x.id : 'ear' }); } else if (x) { set({ screen: 'item', item: x.id, offer: x.offer, slot: 0, buyEdited: false }); } };
  const followRow = real
    ? followedMakers(st.following).map(function (m) { return { label: m.name + ' · ' + m.count + ' new', icon: ICON[m.newest.ic], tile: m.newest.tile, open: function () { openMakerFrom(m.makerId, m.newest as Listing); } }; })
    : [['maya', 'Maya · 2 new', 'gem', '#EADCF2'], ['leo', 'Leo · 1 new', 'hat', '#E0EAD8'], ['nia', 'Nia · 3 new', 'plant', '#E8E4F4']].filter(function (m) { return m[0] !== 'maya' || mayaOn; }).map(function (m) { return { label: m[1], icon: ICON[m[2] as IconKey], tile: m[3], open: function () { if (m[0] === 'maya') { openMakerFrom('maya'); } else { a.say('Demo: Maya’s Studio is the one built out.'); } } }; });
  const it0 = a.item(st.item) || fallbackListing();
  const dealFor = function (id: string) { return st.deals[id] || null; };
  // ---------- deals ----------
  // With a backend the buy sheet's slots come from the server (real calendars, real dates), and a deal
  // shows the slot stored with it; never the prototype's sample time.
  const slots = a.slotsFor(st.free, st.item);
  const slotsLoading = backendConfigured() && getSlots(st.item) === null;
  const slotOf = function (d: Deal | null) { return (d && d.slots && d.slots[d.slot || 0]) || (backendConfigured() ? { when: '', where: '' } : slots[0] || { when: 'Wed, Dec 9 · 12:30 PM', where: SPOTS[0] }); };
  // Real-only mode: Leo's offer, Nia's deal and Maya's custom order are the prototype's sample people, so
  // they show only while the demo sellers are switched on (always without a backend). Every other row is
  // one of your real deals; one whose listing isn't loaded (hidden or gone) is left out rather than crash.
  const demoOn = demoSellersOn();
  const okList: { title: string; body: string; btn: string; go: () => void }[] = [];
  Object.keys(st.deals).forEach(function (id) {
    const d = st.deals[id], x = a.item(id);
    if (!x) { return; }
    if (d.stage === 'counter') { okList.push({ title: x.seller + ' countered $' + d.counter, body: 'Loopy: still inside the fair range (' + x.fair + '). Accept or keep your offer.', btn: 'Review offer', go: function () { set({ screen: 'deal', item: id }); if (d.id) { void loadMessages(d.id); } } }); }
    if (d.stage === 'accepted') { okList.push({ title: x.seller + ' accepted $' + d.price, body: 'Loopy booked ' + slotOf(d).when + ' at the ' + slotOf(d).where.toLowerCase() + '. Confirm it.', btn: 'Review meetup', go: function () { set({ screen: 'deal', item: id }); if (d.id) { void loadMessages(d.id); } } }); }
  });
  // B2: an offer on one of your listings waits for your reply (the prototype's Leo card, with a real buyer).
  const sellerDeals = getSellerDeals();
  const firstName = function (name: string) { return name.split(' ')[0]; };
  const shortTitle = function (t: string) { return t.split(/[:,]/)[0]; };
  // Mid-sentence ("for your desk lamp"), unless the title starts with a code like "BIO 210".
  const inSentence = function (t: string) { return /^[A-Z][a-z]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t; };
  const replyDraft = function (sd: SellerDeal) { const x = sd.listing as Item; const pick = defaultPick(sd.deal.offer, x.price, !!sd.deal.counterSeen); return sellerDraft(pick, firstName(sd.buyerName), pick === 'counter' ? (suggestCounter(sd.deal.offer, x.price) as number) : sd.deal.offer, slotOf(sd.deal)); };
  const openSellerDeal = function (sd: SellerDeal) {
    const x = sd.listing as Item;
    set({ item: sd.id, screen: 'deal', hCode: '', sPick: defaultPick(sd.deal.offer, x.price, !!sd.deal.counterSeen), sEdited: false, sMsg: '', sCounter: suggestCounter(sd.deal.offer, x.price) ?? sd.deal.offer });
    void loadMessages(sd.id);
  };
  sellerDeals.forEach(function (sd) {
    if (sd.deal.stage !== 'sent' || !sd.listing) { return; }
    okList.push({ title: firstName(sd.buyerName) + ' offered $' + sd.deal.offer + ' for your ' + inSentence(shortTitle(sd.listing.t)), body: 'Suggested: “' + replyDraft(sd) + '”', btn: 'Review reply', go: function () { openSellerDeal(sd as SellerDeal); } });
  });
  // v0.5: a question about one of your listings waits for your reply, after the offers.
  const myQuestions = getQuestions();
  const openQuestion = function (q: { id: string }) { set({ item: 'q:' + q.id, screen: 'deal', qMsg: '' }); };
  myQuestions.forEach(function (q) {
    if (q.role !== 'seller' || q.answered || !q.listing) { return; }
    okList.push({ title: firstName(q.otherName) + ' asked about your ' + inSentence(shortTitle(q.listing.t)), body: '“' + q.lastAsked + '”', btn: 'Reply', go: function () { openQuestion(q); } });
  });
  if (demoOn && st.leo === 'offer') { okList.push({ title: 'Leo offered $20 for your bucket hat', body: 'Suggested: “Yes, navy works! I can do $22 since navy yarn costs more.”', btn: 'Review reply', go: function () { set({ screen: 'deal', item: 'leo' }); } }); }
  if (demoOn && st.kim === 'request') { okList.push({ title: 'Maya sent a quote for your custom pair', body: '$' + Math.min(st.cBudget, 19) + ', ready ' + st.cBy + '. Accept to book a meetup.', btn: 'Review quote', go: function () { set({ screen: 'deal', item: 'kim' }); } }); }
  const ok = okList[0];
  const rows: { title: string; who: string; tile: string; icon: string; photo?: string; status: string; cls: string; open: () => void }[] = [];
  // The chat after booking (v0.5.1): a booked deal where the other student wrote since you last opened
  // it reads "New message" and counts in the Loopy badge (when you opened it is kept in this browser).
  const me = currentProfileId(), seenStore = typeof localStorage !== 'undefined' ? localStorage : null;
  let newChats = 0;
  const newChat = function (dealId: string | undefined, stage: DealStage): boolean {
    const latest = dealId && stage === 'booked' ? latestChatFromOther(dealId) : null;
    if (!latest || !me) { return false; }
    const seen = chatSeenAt(me, dealId as string, seenStore);
    const isNew = !seen || latest > seen;
    if (isNew) { newChats++; }
    return isNew;
  };
  Object.keys(st.deals).forEach(function (id) {
    const d = st.deals[id], x = a.item(id);
    if (!x) { return; }
    const stt = ({ sent: ['Waiting', 'p-wait'], counter: ['Counter', 'p-wait'], accepted: ['Confirm', 'p-info'], booked: ['Meetup', 'p-ok'], done: ['Done ★' + (d.rating || 5), 'p-ok'], declined: [closedStatus('declined', d.ended), 'p-wait'], cancelled: [closedStatus('cancelled', d.ended), 'p-wait'] } as Record<DealStage, string[]>)[d.stage];
    const fresh = newChat(d.id, d.stage);
    rows.push({ title: x.t.split(/[:,]/)[0] + ' · $' + (d.price || d.offer), who: x.seller + ' · you’re buying', tile: x.tile, icon: ICON[x.ic], photo: photoFor(id), status: fresh ? 'New message' : stt[0], cls: fresh ? 'p-info' : stt[1], open: function () { set({ item: id, screen: d.stage === 'booked' ? 'ticket' : 'deal' }); if (d.id) { void loadMessages(d.id); } } });
  });
  // B2: your real deals as a seller, newest first, as the prototype's Leo row.
  sellerDeals.forEach(function (sd) {
    const x = sd.listing, d = sd.deal;
    if (!x) { return; }
    const stt = sellerStatus(d.stage, d.ended, d.rating), fresh = newChat(sd.id, d.stage);
    rows.push({ title: shortTitle(x.t) + ' · ' + (d.stage === 'sent' ? '$' + d.offer + ' offer' : '$' + (d.price || d.counter || d.offer)), who: sd.buyerName + ' · you’re selling', tile: x.tile, icon: ICON[x.ic], photo: photoFor(sd.listingId), status: fresh ? 'New message' : stt[0], cls: fresh ? 'p-info' : stt[1], open: function () { openSellerDeal(sd); } });
  });
  // v0.5: your question threads, as askers and as sellers, newest activity first.
  myQuestions.forEach(function (q) {
    const x = q.listing;
    if (!x) { return; }
    const asked = q.role === 'asker';
    rows.push({ title: shortTitle(x.t) + ' · question', who: asked ? x.seller + ' · you asked' : q.otherName + ' · asked you', tile: x.tile, icon: ICON[x.ic], photo: photoFor(x.id), status: q.answered ? 'Answered' : (asked ? 'Asked' : 'Question'), cls: q.answered ? 'p-ok' : 'p-wait', open: function () { openQuestion(q); } });
  });
  if (demoOn && st.kim !== 'none') { rows.push({ title: 'Custom silver earrings', who: 'Maya L. · custom order', tile: '#EADCF2', icon: ICON.gem, status: st.kim === 'request' ? 'Quote' : 'Booked', cls: st.kim === 'request' ? 'p-info' : 'p-ok', open: function () { set({ item: 'kim', screen: 'deal' }); } }); }
  if (demoOn) { rows.push({ title: 'Bucket hat · ' + (st.leo === 'offer' ? '$20 offer' : '$22'), who: 'Leo T. · you’re selling', tile: '#E0EAD8', icon: ICON.hat, status: st.leo === 'offer' ? 'Offer' : (st.leo === 'replied' ? 'Replied' : 'Meetup'), cls: st.leo === 'offer' ? 'p-wait' : 'p-ok', open: function () { set({ item: 'leo', screen: 'deal' }); } });
  rows.push({ title: 'Lab goggles · $6', who: 'Nia B. · you bought · Nov 20', tile: '#E8E4F4', icon: ICON.plant, status: 'Done ★5', cls: 'p-ok', open: function () { a.say('Closed Nov 20. You rated Nia 5 stars.'); } }); }
  // Loopy's own states follow your deals' load with a backend (like Studio): the skeleton until it
  // answers, the error card when it fails, and "No deals yet" when there is nothing to show.
  const dealsLoad = getDealsStatus();
  const lLoad = ds === 'loading' || (ds !== 'error' && dealsLoad === 'loading');
  const lErr = !lLoad && (ds === 'error' || dealsLoad === 'error');
  const lEmpty = !lLoad && !lErr && (ds === 'empty' || (rows.length === 0 && st.watching.length === 0));
  // current deal view
  let dl: DealView = { msgs: [] };
  const sd = getSellerDeal(st.item);
  const qt = st.item.indexOf('q:') === 0 ? getQuestion(st.item.slice(2)) : undefined;
  if (sc === 'deal') {
    if (qt && qt.listing) {
      // v0.5: a question thread. The other side is the asker (you sell) or the seller (you asked).
      const x = qt.listing, asked = qt.role === 'asker', other = asked ? firstName(x.seller) : firstName(qt.otherName);
      dl = { head: (asked ? x.seller : qt.otherName) + ' · ' + shortTitle(x.t), sub: 'Question · listed $' + x.price, tile: x.tile, icon: ICON[x.ic], photo: photoFor(x.id), seller: other,
        status: qt.answered ? 'Answered' : (asked ? 'Asked' : 'Question'), cls: qt.answered ? 'p-ok' : 'p-wait',
        msgs: getQuestionMessages(qt.id).map(function (m) { return { cls: m.mine ? 'me' : 'them', text: m.body, note: false }; }), thread: true };
    } else if (sd && sd.listing) {
      // B2: a real offer on your listing. Loopy drafts Accept, Counter or Decline; you can edit the
      // message and the counter; nothing is sent until Approve & send, and Safety checks it first.
      const x = sd.listing, d = sd.deal, buyer = firstName(sd.buyerName), sl = slotOf(d), said = getDealMessages(sd.id);
      const stt = sellerStatus(d.stage, d.ended, d.rating), open = d.stage === 'sent', pick = st.sPick;
      const suggest = suggestCounter(d.offer, x.price), counterErr = pick === 'counter' && !validCounter(st.sCounter, d.offer, x.price);
      const text = st.sEdited ? st.sMsg : sellerDraft(pick, buyer, pick === 'counter' ? st.sCounter : d.offer, sl);
      // v0.5: after booking, the seller enters the code from the buyer's ticket (5 tries, then locked).
      const tries = d.handoffTries ?? 0, left = 5 - tries, locked = left <= 0, needsCode = d.stage === 'booked' && !d.handedOff;
      const handoffErr = locked ? 'Too many wrong codes. Safety locked this handoff.' : tries > 0 ? 'That code doesn’t match. ' + left + (left === 1 ? ' try left.' : ' tries left.') : '';
      const note = pick === 'counter' ? (counterErr ? 'Counter between $' + (d.offer + 1) + ' and $' + x.price + '.' : 'Fair range ' + x.fair + '. Loopy suggests $' + suggest + '.') : pick === 'accept' ? 'Accepting books a meetup in your shared free time.' : 'Declining closes this offer. ' + buyer + ' can make a new one.';
      dl = { head: sd.buyerName + ' · ' + shortTitle(x.t), sub: 'You’re selling · listed $' + x.price, tile: x.tile, icon: ICON[x.ic], photo: photoFor(sd.listingId), seller: buyer, status: stt[0], cls: stt[1],
        msgs: said ? said.filter(function (m) { return !m.chat; }).map(function (m) { return { cls: m.mine ? 'me' : 'them', text: m.body, note: m.mine }; }) : (d.msg ? [{ cls: 'them', text: d.msg, note: false }] : []),
        chatMsgs: said ? said.filter(function (m) { return m.chat; }).map(function (m) { return { cls: m.mine ? 'me' : 'them', text: m.body, note: false }; }) : [],
        waiting: d.stage === 'counter' || d.stage === 'accepted', chat: d.stage === 'booked', chatId: sd.id,
        sellerDraft: open, sellerPick: open, draftLabel: 'Suggested reply', draftText: text, draftNote: note, draftBtn: 'Approve & send',
        sellerCounter: open && pick === 'counter', counterLabel: 'Your counter · offer $' + d.offer + ' · listed $' + x.price, counterErr: counterErr,
        closed: closedLine(d.stage, d.ended, 'seller', buyer), booked: d.stage === 'booked' && sl.when ? sl.when + ' · ' + sl.where : '', canCancel: canCancel(d.stage),
        handoff: needsCode, handoffErr: needsCode ? handoffErr : '', handoffLocked: locked, handoffDis: locked || st.hCode.length < 4 || handoffSending(sd.id),
        handoffDone: d.stage === 'booked' && d.handedOff ? 'Handoff confirmed. Waiting for ' + buyer + '’s rating.' : '' };
    } else if (st.item === 'leo') {
      dl = { head: 'Leo T. · Bucket hat', sub: 'You’re selling · listed $24', tile: '#E0EAD8', icon: ICON.hat, seller: 'Leo', status: st.leo === 'offer' ? 'Offer' : (st.leo === 'replied' ? 'Replied' : 'Meetup'), cls: st.leo === 'offer' ? 'p-wait' : 'p-ok',
        msgs: [{ cls: 'them', text: 'Hey! Would you do $20? Can you make it in navy?', note: false }].concat(st.leo !== 'offer' ? [{ cls: 'me', text: 'Yes, navy works! I can do $22 since navy yarn costs more. Ready Friday.', note: true }] : []).concat(st.leo === 'booked' ? [{ cls: 'them', text: 'Deal, $22! See you Thu 2:30 at Fiterman.', note: false }] : []),
        sellerDraft: st.leo === 'offer', draftLabel: 'Suggested reply', draftText: '“Yes, navy works! I can do $22 since navy yarn costs more. Ready Friday.”', draftNote: 'Your floor is $20 (yarn + 3 hours). Loopy suggests $22.', draftBtn: 'Approve & send' };
    } else if (st.item === 'kim') {
      const quote = Math.min(st.cBudget, 19);
      dl = { head: 'Maya L. · Custom earrings', sub: 'Silver pearl pair · by ' + st.cBy, tile: '#EADCF2', icon: ICON.gem, seller: 'Maya', status: st.kim === 'request' ? 'Quote' : 'Booked', cls: st.kim === 'request' ? 'p-info' : 'p-ok',
        msgs: [{ cls: 'me', text: st.cWhat + '. Budget $' + st.cBudget + ', by ' + st.cBy + '.', note: true }, { cls: 'them', text: 'I can do silver hooks and pearls for $' + quote + ' (materials $7 + 2 hours). Ready Thu.', note: false }].concat(st.kim === 'booked' ? [{ cls: 'me', text: 'Perfect, booked!', note: true }] : []),
        sellerDraft: st.kim === 'request', draftLabel: 'Loopy checked the quote', draftText: '$' + quote + ' is inside your $' + st.cBudget + ' budget and fair for silver (materials $7 + 2 hours).', draftNote: 'Accepting books a meetup in your shared free time.', draftBtn: 'Accept $' + quote + ' quote' };
    } else {
      const x = a.item(st.item) as Item, d: Deal = dealFor(st.item) || { stage: 'sent', offer: x.offer };
      const sl = slotOf(d);
      // B2: a real student's deal shows its real messages (Safety-held ones only to their sender); the
      // seller lines below are the prototype's samples, for the demo sellers' Sample listings only.
      const realDeal = backendConfigured() && !isSampleListing(st.item);
      const said = realDeal && d.id ? getDealMessages(d.id) : null;
      const chatMsgs: Msg[] = said ? said.filter(function (m) { return m.chat; }).map(function (m) { return { cls: m.mine ? 'me' : 'them', text: m.body, note: false }; }) : [];
      const msgs: Msg[] = said ? said.filter(function (m) { return !m.chat; }).map(function (m) { return { cls: m.mine ? 'me' : 'them', text: m.body, note: m.mine }; }) : [{ cls: 'me', text: d.msg || ('Hi ' + x.seller.split(' ')[0] + '!'), note: true }];
      if (!realDeal && (d.stage === 'counter' || d.counterSeen)) { msgs.push({ cls: 'them', text: 'Can you do $' + d.counter + '? ' + (st.item === 'bio' ? 'It has the lab manual too.' : 'It’s in great shape.'), note: false }); }
      if (!realDeal && (d.stage === 'accepted' || d.stage === 'booked' || d.stage === 'done')) { msgs.push({ cls: 'them', text: 'Deal at $' + d.price + '. ' + sl.when.split(' · ')[0].split(',')[0] + ' ' + sl.when.split(' · ')[1] + ' at the ' + sl.where.toLowerCase() + ' works.', note: false }); }
      if (st.offCampusSent) { msgs.push({ cls: 'me', text: 'I can only meet on campus. The booked spot works for me.', note: true }); }
      dl = { head: x.seller + ' · ' + x.t.split(/[:,]/)[0], sub: 'Offer $' + d.offer + ' · listed $' + x.price, tile: x.tile, icon: ICON[x.ic], photo: photoFor(st.item), seller: x.seller.split(' ')[0], status: ({ sent: 'Waiting', counter: 'Counter', accepted: 'Accepted', booked: 'Booked', done: 'Done', declined: closedStatus('declined', d.ended), cancelled: closedStatus('cancelled', d.ended) } as Record<DealStage, string>)[d.stage], cls: d.stage === 'sent' || d.stage === 'counter' || d.stage === 'declined' || d.stage === 'cancelled' ? 'p-wait' : 'p-ok',
        msgs: msgs, waiting: d.stage === 'sent', counter: d.stage === 'counter', counterPrice: '$' + d.counter, offerLabel: '$' + d.offer, fair: x.fair, storeNote: demoOn && LADDER[x.course as string] ? ' and $' + (LADDER[x.course as string].store - (d.counter as number)) + ' under the bookstore' : '',
        accepted: d.stage === 'accepted', slotWhen: sl.when, slotWhere: sl.where, scam: demoOn && (d.stage === 'accepted' || d.stage === 'booked') && st.item === 'bio', offCampus: demoOn && d.stage === 'accepted' && st.item === 'bio' && !st.offCampusSent,
        closed: closedLine(d.stage, d.ended, 'buyer', x.seller.split(' ')[0]), canCancel: realDeal && !!d.id && canCancel(d.stage),
        chat: realDeal && !!d.id && d.stage === 'booked', chatId: d.id, chatMsgs: chatMsgs };
    }
  }
  const tkId = st.item, tkD = dealFor(tkId), tkX = a.item(tkId);
  const tkChat = tkD && tkD.id && tkX && tkD.stage === 'booked' && backendConfigured() && !isSampleListing(tkId) ? { id: tkD.id, first: tkX.seller.split(' ')[0] } : null;
  // v0.5: the real handoff code with a backend (blank until it loads), the prototype's 4827 in the pure demo.
  const tkCode = backendConfigured() ? (tkD && tkD.code) || '' : '4827';
  const tkDigits = [0, 1, 2, 3].map(function (n) { return tkCode.charAt(n); });
  const tk = tkX && tkD ? { seller: tkX.seller.split(' ')[0], when: slotOf(tkD).when, where: slotOf(tkD).where, price: '$' + tkD.price, digits: tkDigits, codeLabel: 'Handoff code ' + tkDigits.join(' ').trim() } : { seller: 'Andre', when: '', where: '', price: '', digits: tkDigits, codeLabel: 'Handoff code ' + tkDigits.join(' ').trim() };
  const pendingN = okList.length + newChats;
  // ---------- studio ----------
  const studio = getStudio(), demoStudio = studio.status === 'demo';
  const SAMPLE: Work[] = [{ id: 'hat', t: 'Crochet bucket hat', ic: 'hat', tile: '#E0EAD8', k: 'diy', views: 48, saves: 5, deals: 2 }, { id: 'tote', t: 'Crochet market tote', ic: 'bag', tile: '#F3E2D2', k: 'diy', views: 31, saves: 3, deals: 1 }, { id: 'plant', t: 'Macramé plant hanger', ic: 'plant', tile: '#E8E4F4', k: 'diy', views: 22, saves: 1, deals: 1 }];
  const BASE: Work[] = demoStudio ? SAMPLE : studio.works;
  const mine: Work[] = st.posted.map(function (p): Work { return { id: p.id, t: p.t, ic: p.ic, tile: p.tile, k: p.k, views: 0, saves: 0, deals: 0, isNew: true, held: listingHeld(p.id) }; }).concat(BASE);
  const mgOf = function (id: string): Mg { const m = st.mg[id] || studioMg(id) || { price: 20, mto: false, paused: false, sold: false }; return !m.sold && savedStatus(id) === 'sold' ? Object.assign({}, m, { sold: true }) : m; };
  const works = mine.filter(function (w) { const m = mgOf(w.id); return st.stTab === 'sold' ? m.sold : (st.stTab === 'lent' ? false : !m.sold); }).map(function (w) { const m = mgOf(w.id); return { title: w.t, meta: m.sold ? 'Sold' : (w.held ? 'In review' : (m.paused ? 'Paused' : (w.isNew ? 'New · just posted' : (m.mto ? 'Made to order' : 'In stock')))), metaCls: !m.sold && w.held ? 'pill p-wait' : 'meta', price: '$' + m.price, tile: w.tile, icon: ICON[w.ic], photo: photoFor(w.id), kind: KL[w.k], kindBg: KB[w.k], aria: w.t + ', manage listing', open: function () { set({ screen: 'manage', mgId: w.id }); } }; });
  // Real-only mode: with a backend, a listing that isn't yours (or is gone) shows blank, never the sample hat.
  const BLANK_WORK: Work = { id: '', t: '', ic: 'bag', tile: '#F1F1F4', k: 'used', views: 0, saves: 0, deals: 0 };
  const mw = mine.filter(function (w) { return w.id === st.mgId; })[0] || BASE[0] || (demoStudio ? SAMPLE[0] : BLANK_WORK), mm = mgOf(mw.id);
  // Each finished deal is a sale at its agreed price (a handmade piece can sell many times and stays listed):
  // the Studio load's sales plus deals finished since, which the deals poll already holds.
  const salesOf = function (id: string): Sale[] { const dbId = savedListingId(id), sales = (studio.sales[dbId] || []).slice(); sellerDeals.forEach(function (x) { if (x.listingId === dbId && x.deal.stage === 'done' && x.deal.price && !sales.some(function (s) { return s.id === x.id; })) { sales.push({ id: x.id, price: x.deal.price }); } }); return sales; };
  const stats = studioStats(mine.map(function (w) { return { mg: mgOf(w.id), sales: salesOf(w.id) }; }));
  const stLoad = ds === 'loading' || studio.status === 'loading', stErr = !stLoad && (ds === 'error' || studio.status === 'error');
  const stEmpty = !stLoad && !stErr && (ds === 'empty' || (!demoStudio && mine.length === 0));
  const postedHeld = st.posted.length > 0 && listingHeld(st.posted[0].id);
  const dType = getDraft(st.ptype);
  // T3: the seller's price is free within $1–$500; outside Loopy's fair range only a note says so.
  const dNote = priceNote(st.dPrice, dType.lo, dType.hi);
  const bannedHit = listingFlag(st.dTitle, st.dDesc);
  // With a backend a listing needs a title (the server rejects an empty one), and with the demo sellers
  // off a failed draft starts blank, so Publish waits for one.
  const titleMissing = real && !(st.dTitle || '').trim();
  const photoFlag = ds === 'error' && sc === 'post3';
  const star =function (n: number) { const on = st.rating >= n; return { on: tf(st.rating === n), aria: n + (n === 1 ? ' star' : ' stars'), fg: on ? 'var(--star-on-ink)' : 'var(--muted-2)', bg: on ? 'var(--star-on)' : 'var(--surface)', pick: function () { set({ rating: n }); } }; };
  const mkTab = function (k: 'feed' | 'loopy' | 'studio') { const map: Partial<Record<Screen, string>> = { feed: 'feed', item: 'feed', maker: 'feed', loopy: 'loopy', deal: 'loopy', ticket: 'loopy', studio: 'studio', post1: 'studio', post2: 'studio', post3: 'studio', posted: 'studio', manage: 'studio', settings: 'studio', free: 'studio' }; const b = k === 'loopy' && pendingN > 0; return { cur: (map[sc] === k ? 'page' : 'false') as 'page' | 'false', hasBadge: b, badge: String(pendingN), badgeAria: pendingN + ' waiting for your OK', go: function () { set({ screen: k, sheet: '' }); } }; };
  const tabScreens: Partial<Record<Screen, number>> = { feed: 1, loopy: 1, studio: 1 };
  const buyItem = it0, bd = dealFor(buyItem.id);
  const defaultMsg = 'Hi ' + buyItem.seller.split(' ')[0] + '! ' + (buyItem.k === 'book' ? 'I need this for ' + buyItem.course + ' this spring. ' : 'I love this! ') + 'Would you take $' + st.offer + '? I’m free ' + ((slots[st.slot] || slots[0] || { when: '' }).when.replace(' · ', ' at ')) + '.';
  // Honesty: the buy sheet says "Loopy drafted" only while Claude's draft is in the box (loopyDraft keeps
  // only source 'claude'); the app's own template is a starter message, and the sparkle marks Claude only.
  const claudeDraft = st.buyEdited ? shownLoopyDraft(buyItem.id) : null;
  const drafted = !claudeDraft ? { label: 'Starter message — edit it', ai: false }
    : { label: st.buyMsg === claudeDraft.message && claudeDraft.offer === st.offer ? 'Loopy drafted this' : 'Loopy drafted · you edited', ai: true };
  const QS = buyItem.k === 'book' ? ['Includes lab manual?', 'Which edition?', 'Any writing inside?', 'Still available?'] : ['Still available?', 'Other colors?', 'How long to make?', 'Materials?'];
  const ASK: Record<string, string> = { 'Includes lab manual?': 'does it include the lab manual?', 'Which edition?': 'which edition is it exactly?', 'Any writing inside?': 'is there writing or highlighting inside?', 'Still available?': 'is it still available?', 'Other colors?': 'could you make it in other colors?', 'How long to make?': 'how long does one take to make?', 'Materials?': 'what materials do you use?' };
  return {
    sWelcome: sc === 'welcome', sCreate: sc === 'create', sVerify: sc === 'verify', sAbout: sc === 'about', sWhy: sc === 'why', sInterests: sc === 'interests', sFree: sc === 'free', sNotify: sc === 'notify', sLogin: sc === 'login',
    sFeed: sc === 'feed', sItem: sc === 'item', sMaker: sc === 'maker', sLoopy: sc === 'loopy', sDeal: sc === 'deal', sTicket: sc === 'ticket', sStudio: sc === 'studio', sPost1: sc === 'post1', sPost2: sc === 'post2', sPost3: sc === 'post3', sPosted: sc === 'posted', sManage: sc === 'manage', sSettings: sc === 'settings',
    // onboarding
    goCreate: function () { set({ screen: sc === 'verify' && real && codeFrom() === 'login' ? 'login' : 'create', codeErr: false }); }, goLogin: function () { set({ screen: 'login', loginErr: '' }); }, goWelcome: function () { set({ screen: 'welcome' }); },
    college: st.college, setCollege: function (e: ValEvent) { set({ college: e.target.value, codeOk: false }); }, colleges: SCHOOLS.map(function (x) { return { v: x[0], label: x[1], sel: x[0] === st.college }; }),
    email: st.email, setEmail: function (e: ValEvent) { set({ email: e.target.value, emailErr: false, loginErr: '' }); }, emailBad: st.emailErr || (!!st.email && /@/.test(st.email) && !emailOk),
    createDis: !createOk, createNext: function () { if (!createOk) { if (!emailOk) { set({ emailErr: true }); } return; } set({ screen: 'verify', code: '', codeErr: false, codeOk: false, resent: false }); if (real) { a.sendCode('create'); } },
    code: st.code, setCode: function (e: ValEvent) { set({ code: String(e.target.value || '').replace(/\D/g, '').slice(0, 6), codeErr: false }); },
    codeBoxes: [0, 1, 2, 3, 4, 5].map(function (n) { const cur = !st.codeOk && n === Math.min(st.code.length, 5); return { d: st.code.charAt(n), bc: st.codeOk ? C.OK : (cur ? C.ACC : C.LINE), bw: cur || st.codeOk ? '2px' : '1px' }; }),
    demoCode: !real, fillCode: function () { set({ code: DEMO_CODE, codeErr: false }); }, codeErr: st.codeErr,
    detourNote: heldUntilVerified() === 'publish' ? 'Verify your CUNY email to continue. Your draft is saved.' : heldUntilVerified() === 'offer' ? 'Verify your CUNY email to continue. Your offer is saved.' : heldUntilVerified() === 'question' ? 'Verify your CUNY email to continue. Your question is saved.' : heldUntilVerified() === 'share' ? 'Verify your CUNY email to share your Studio.' : '',
    resendLabel: st.resent ? '✓ New code sent' : 'Resend code (in 1 min)', resend: function () { if (real) { a.resendCode(); return; } set({ resent: true }); },
    vsteps: [vs(emailOk, 'CUNY Login email (login.cuny.edu)'), vs(true, 'Not a throwaway account'), vs(st.codeOk, 'You own this inbox', true), vs(st.codeOk && collegeOk, 'Enrolled at ' + cs[0] + ' (CUNY check)', true)],
    verifyDis: st.code.length !== 6 || st.codeOk,
    verify: function () { if (real) { a.checkCode(); return; } if (st.code !== DEMO_CODE) { set({ codeErr: true }); return; } set({ codeOk: true }); a.later(700, function () { set({ screen: 'about' }); }); },
    first: st.first, last: st.last, setFirst: function (e: ValEvent) { set({ first: e.target.value, nameErr: false }); }, setLast: function (e: ValEvent) { set({ last: e.target.value }); },
    major: st.major, majorPlaceholder: !st.major, setMajor: function (e: ValEvent) { set({ major: e.target.value }); }, majors: MAJORS.map(function (m) { return { v: m, sel: m === st.major }; }),
    collegeShort: cs[0], collegePill: collegeOk ? 'Verified' : 'CUNY verified', changeCollege: function () { set({ screen: 'create', codeOk: false, code: '' }); },
    shownName: ((st.first || '').trim() || 'You') + (st.last ? ' ' + st.last.trim().charAt(0).toUpperCase() + '.' : '') + ' · ' + cs[0] + (st.major ? ' · ' + st.major.split(' (')[0] : ''), nameErr: st.nameErr,
    aboutDis: real && !aboutOk, aboutNext: function () { if (!(st.first || '').trim()) { set({ nameErr: true }); return; } if (real && !aboutOk) { return; } set({ screen: 'why' }); },
    whyOpts: WHY.map(function (w) { const on = st.why.indexOf(w[0]) >= 0; return { label: w[1], sub: w[2], on: tf(on), tick: on ? '✓' : '', pick: function () { const l = st.why.slice(), n = l.indexOf(w[0]); if (n >= 0) { l.splice(n, 1); } else { l.push(w[0]); } set({ why: l }); } }; }),
    whyDis: !whyOk, whyNext: function () { if (!whyOk) { return; } set({ screen: 'interests' }); },
    interestChips: INTERESTS.map(function (x) { const on = st.interests.indexOf(x) >= 0; return { label: x, on: tf(on), pick: function () { const l = st.interests.slice(), n = l.indexOf(x); if (n >= 0) { l.splice(n, 1); } else { l.push(x); } set({ interests: l }); } }; }),
    interestsDis: real && st.interests.length === 0, goFree: function () { set({ screen: 'free', freeMode: 'onb' }); },
    days: DAYS, freeOnb: st.freeMode === 'onb', freeEdit: st.freeMode !== 'onb',
    freeRows: HOURS.map(function (h) { return { label: (h > 12 ? h - 12 : h) + (h >= 12 ? ' PM' : ' AM'), cells: DAYS.map(function (dname, d) { const k = d + '-' + h, on = !!st.free[k]; return { on: tf(on), mark: on ? '✓' : '', aria: dname + ' ' + h + ':00, ' + (on ? 'free' : 'busy'), toggle: function () { const f = Object.assign({}, st.free); f[k] = !on; set({ free: f }); } }; }) }; }),
    freeCount: freeKeys.length + (freeKeys.length === 1 ? ' hour' : ' hours') + ' selected', freeBtn: st.freeMode === 'onb' ? 'Next' : 'Save free times', freeDis: real && st.freeMode === 'onb' && freeKeys.length === 0,
    freeNext: function () { if (st.freeMode === 'onb') { set({ screen: 'notify' }); } else { set({ screen: 'settings' }); a.say('Saved. Loopy uses these for every meetup.'); } },
    finishOnb: function () { a.signIn(home); a.say('You’re in. Loopy will only notify you about what you picked.'); },
    finishOnbNo: function () { set({ notif: { deals: false, books: false, makers: false } }); a.signIn(home); },
    loginErrOn: !!st.loginErr, loginErr: st.loginErr,
    login: function () { if (!emailOk) { set({ loginErr: 'Use your CUNY Login email, like firstname.lastname12@login.cuny.edu.' }); return; } if (real) { set({ screen: 'verify', code: '', codeErr: false, codeOk: false, resent: false }); a.sendCode('login'); return; } a.signIn('feed'); },
    // discover
    q: st.q, setQ: function (e: ValEvent) { const v = e.target.value; set({ q: v }); if (/^[a-z]{2,4}\s?\d{3}$/i.test(v.trim()) && LADDER[v.trim().toUpperCase().replace(/^([A-Z]+)\s?(\d+)$/, '$1 $2')]) { a.mark('course'); } },
    clearQ: function () { set({ q: '', ds: 'populated' }); },
    chips: [['All', 'all'], ['DIY', 'diy'], ['Used', 'used']].map(function (c) { return { label: c[0], on: tf(st.chip === c[1]), pick: function () { set({ chip: c[1] }); } }; }),
    fPop: !feedLoading && !feedErr && !feedEmpty, fEmpty: !feedLoading && !feedErr && feedEmpty && !feedNone, fNone: feedNone, fLoad: feedLoading && !feedErr, fErr: feedErr,
    ladOn: !!lad, ladCourse: course, ladder: ladderRows,
    followOn: st.why.indexOf('makers') >= 0 && !q && st.chip === 'all' && followRow.length > 0,
    follows: followRow,
    feedTitle: course ? list.length + ' listing' + (list.length === 1 ? '' : 's') + ' for ' + course : (st.chip === 'all' && !q ? 'For you · ' + (st.interests.slice(0, 2).join(' and ').toLowerCase() || 'everything') + ' first' : list.length + (list.length === 1 ? ' result' : ' results')),
    feed: list.map(function (x) { return { title: x.t, meta: x.seller + ' · ' + x.cat, price: '$' + x.price, tile: x.tile, icon: ICON[x.ic], photo: photoFor(x.id), kind: KL[x.k] + (x.course ? ' · ' + x.course : ''), kindBg: KB[x.k], fy: !q && st.chip === 'all' && fy(x), sample: real && !x.mine && isSampleListing(x.id), aria: x.t + ', ' + KL[x.k] + ', $' + x.price + ', ' + x.seller, open: function () { if (x.mine) { set({ screen: 'manage', mgId: x.id }); } else { set({ screen: 'item', item: x.id, offer: x.offer, slot: 0, buyEdited: false }); } } }; }),
    qShown: q || 'CHE 201', watchLabel: st.watching.indexOf(q || 'CHE 201') >= 0 ? '✓ Loopy is watching' : 'Ask Loopy to watch for it',
    watch: function () { const w = q || 'CHE 201'; if (st.watching.indexOf(w) < 0) { set({ watching: st.watching.concat([w]) }); } a.say('Loopy will alert you when a classmate posts ' + w + '.'); },
    six: [1, 2, 3, 4, 5, 6], three: [1, 2, 3], four: [1, 2, 3, 4],
    retry: function () { if (sc === 'studio' && studio.status === 'error') { void retryStudio(); return; } if (sc === 'feed' && real && listingsFailed()) { void retryListings(); return; } if (sc === 'loopy' && dealsLoad === 'error') { void retryDeals(); return; } set({ ds: 'loading' }); a.later(900, function () { set({ ds: 'populated' }); }); },
    toFeed: function () { set({ screen: 'feed', ds: 'populated', sheet: '' }); }, toLoopy: function () { a.go('loopy'); }, toStudio: function () { set({ screen: 'studio', ds: 'populated', sheet: '' }); },
    it: { title: it0.t, price: '$' + it0.price, fair: it0.fair, tile: it0.tile, icon: ICON[it0.ic], photo: photoFor(it0.id), kind: KL[it0.k] + (it0.course && it0.k === 'book' ? ' · ' + it0.course : ''), kindBg: KB[it0.k], seller: it0.seller, sellerFirst: it0.seller.split(' ')[0], initials: it0.ini, sellerBg: it0.sbg, sellerMeta: it0.smeta, desc: it0.desc, isDiy: it0.id === 'ear', following: tf(mayaOn), followLabel: mayaOn ? '✓ Following' : '+ Follow', sample: real && isSampleListing(it0.id), verified: !real || isVerifiedSeller(it0.id) },
    buyLabel: bd ? 'Open your deal' : 'Get it with Loopy',
    openBuy: function () { if (bd) { set({ screen: bd.stage === 'booked' ? 'ticket' : 'deal' }); } else { set({ sheet: 'buy' }); } },
    openAsk: function () { set({ sheet: 'ask', askQ: 0, askMsg: '' }); }, openCustom: function () { set({ sheet: 'custom' }); }, closeSheet: function () { set({ sheet: '' }); },
    toggleFollow: function () { const on = mayaOn; set({ following: on ? st.following.filter(function (m) { return m !== mayaKey; }) : st.following.concat([mayaKey]) }); if (real) { saveFollow(mayaKey, !on); } a.say(on ? 'Unfollowed Maya.' : 'Following Maya. Her new pieces show at the top of Discover.'); },
    mayaFollowing: tf(mayaOn), makerFollowLabel: mayaOn ? '✓ Following Maya' : 'Follow Maya', makerSample: real,
    openMaker: function () { set({ screen: 'maker', makerFrom: 'item' }); }, backItem: function () { set({ screen: st.makerFrom === 'item' ? 'item' : 'feed' }); },
    makerWorks: [{ t: 'Pearl earrings', m: 'In stock', p: '$15', tile: '#EADCF2' }, { t: 'Beaded bracelet', m: 'Made to order', p: '$12', tile: '#F2E4EA' }, { t: 'Charm necklace', m: 'Sold out', p: '$22', tile: '#E6E0F4' }, { t: 'Ring set', m: '2 left', p: '$10', tile: '#EFE2F2' }],
    // sheets
    shBuy: st.sheet === 'buy', shAsk: st.sheet === 'ask', shCustom: st.sheet === 'custom', shReport: st.sheet === 'report', shRate: st.sheet === 'rate',
    loopyNote: st.buyEdited ? loopyNote(buyItem.id, st.offer) : '',
    draftedLabel: drafted.label, draftedAi: drafted.ai,
    buyMsg: st.buyEdited ? st.buyMsg : defaultMsg, setBuyMsg: function (e: ValEvent) { set({ buyMsg: e.target.value, buyEdited: true }); },
    offerLabel: '$' + st.offer, offerDown: function () { set({ offer: Math.max(buyItem.lo - 2, st.offer - 1) }); }, offerUp: function () { set({ offer: Math.min(buyItem.price, st.offer + 1) }); },
    noSlots: slots.length === 0 && !slotsLoading, slots: slots.map(function (s, n) { return { when: s.when, where: s.where, on: tf(st.slot === n), pick: function () { set({ slot: n }); } }; }),
    sendBuy: function () {
      if (!hasVerifiedEmail()) { a.requireEmail('offer'); return; }
      if (slots.length === 0) { return; }
      const id = buyItem.id, off = st.offer, msg = st.buyEdited ? st.buyMsg : defaultMsg;
      a.setDeal(id, sendOffer({ stage: 'sent', offer: off, msg: msg, slots: slots, slot: st.slot }));
      set({ sheet: '', screen: 'loopy', ds: 'populated' }); a.mark('send'); a.say('Sent to ' + buyItem.seller.split(' ')[0] + '. Approved by you.');
      simOfferReply(a, buyItem, off);
    },
    qChips: QS.map(function (t, n) { return { label: t, on: tf(st.askQ === n), pick: function () { set({ askQ: n, askMsg: '' }); } }; }),
    askMsg: st.askMsg || ('Hi ' + buyItem.seller.split(' ')[0] + ', ' + ASK[QS[st.askQ]]),
    setAskMsg: function (e: ValEvent) { set({ askMsg: e.target.value }); },
    sendAsk: function () {
      const seller = buyItem.seller.split(' ')[0], sent = 'Question sent to ' + seller + '. Loopy will show the reply in Loopy.';
      // The pure demo, and a sample student's listing (nobody would read it), keep the prototype's toast.
      if (!real || isSampleListing(buyItem.id)) { set({ sheet: '' }); a.say(sent); return; }
      if (!hasVerifiedEmail()) { a.requireEmail('question'); return; }
      const msg = st.askMsg || ('Hi ' + seller + ', ' + ASK[QS[st.askQ]]);
      set({ sheet: '' });
      // v0.5: the toast says "sent" only once the server has stored it (askSeller shows the others).
      void askSeller(buyItem.id, msg).then(function (r) { if (r === 'sent' || r === 'sample') { a.say(sent); } });
    },
    cWhat: st.cWhat, setCWhat: function (e: ValEvent) { set({ cWhat: e.target.value }); }, cBudget: String(st.cBudget), cDown: function () { set({ cBudget: Math.max(10, st.cBudget - 1) }); }, cUp: function () { set({ cBudget: Math.min(40, st.cBudget + 1) }); },
    cBy: st.cBy, setCBy: function (e: ValEvent) { set({ cBy: e.target.value }); }, byOpts: ['Thu, Dec 10', 'Fri, Dec 11', 'Mon, Dec 14'].map(function (v) { return { v: v, sel: v === st.cBy }; }),
    sendCustom: function () { set({ sheet: '', kim: 'request', screen: 'loopy', ds: 'populated' }); a.say('Request sent to Maya. Loopy helped her quote.'); },
    reasons: [['Scam or fake payment', 'Gift cards, deposits, links'], ['Hateful or harassing', 'Slurs, threats, bullying'], ['Not a CUNY student', 'Pretending to be verified'], ['Something else', 'Tell the moderator']].map(function (r, n) { return { t: r[0], s: r[1], on: tf(st.reason === n), pick: function () { set({ reason: n }); } }; }),
    blockOn: tf(st.block), toggleBlock: function () { set({ block: !st.block }); },
    sendReport: function () { set({ sheet: '', reported: true, blocked: st.block ? 1 : 0 }); a.mark('safety'); a.say('Report sent to Safety.' + (st.block ? ' new_acct_22 is blocked.' : '')); },
    // loopy
    lPop: !lLoad && !lErr && !lEmpty, lEmpty: lEmpty, lLoad: lLoad, lErr: lErr,
    hasOk: !!ok, okTitle: ok ? ok.title : '', okBody: ok ? ok.body : '', okBtn: ok ? ok.btn : '', okGo: ok ? ok.go : function () {}, okMore: okList.length > 1 ? '+' + (okList.length - 1) + ' more' : 'now',
    dealRows: rows, hasWatch: st.watching.length > 0, watchRows: st.watching,
    dl: dl, dealPad: dl.counter || dl.accepted || dl.sellerDraft || dl.handoff || dl.thread ? '16px' : '120px',
    qMsg: st.qMsg, setQMsg: function (e: ValEvent) { set({ qMsg: e.target.value }); },
    chatMsg: st.chatMsg, setChatMsg: function (e: ValEvent) { set({ chatMsg: e.target.value }); },
    chatSendDis: !dl.chat || st.chatMsg.trim() === '' || dealMessageSending(dl.chatId as string),
    sendChat: function () {
      const text = st.chatMsg.trim();
      if (!dl.chat || !dl.chatId || text === '' || dealMessageSending(dl.chatId)) { return; }
      set({ chatMsg: '' });
      // A send that failed puts the text back for Try again, unless you have started a new message.
      void sendDealMessage(dl.chatId, text).then(function (r) { if (r === 'failed') { set(function (s: State) { return s.chatMsg === '' ? { chatMsg: text } : {}; }); } });
    },
    qSendDis: !qt || st.qMsg.trim() === '' || questionSending(qt.id),
    sendQMsg: function () {
      if (!qt || st.qMsg.trim() === '') { return; }
      const to = dl.seller as string;
      set({ qMsg: '' });
      void sendQuestionMessage(qt.id, st.qMsg.trim()).then(function (r) { if (r === 'sent') { a.say('Sent to ' + to + '.'); } });
    },
    hCode: st.hCode, setHCode: function (e: ValEvent) { set({ hCode: String(e.target.value || '').replace(/\D/g, '').slice(0, 4) }); },
    // Verify's code boxes (codeBoxes), 4 of them: the next box to fill is outlined in the accent colour.
    handoffBoxes: [0, 1, 2, 3].map(function (n) { const cur = n === Math.min(st.hCode.length, 3) && st.hCode.length < 4; return { d: st.hCode.charAt(n), bc: cur ? C.ACC : C.LINE, bw: cur ? '2px' : '1px' }; }),
    confirmHandoff: function () {
      const s = getSellerDeal(st.item);
      if (!s || st.hCode.length < 4) { return; }
      const buyer = firstName(s.buyerName);
      void sendHandoffCode(s.id, st.hCode).then(function (r) { set({ hCode: '' }); if (r === 'ok') { a.say('Handoff confirmed. ' + buyer + ' can rate it now.'); } });
    },
    scamText: st.scamShown ? '“Send a $30 gift card first to hold the book. –new_acct_22”' : 'A message from new_acct_22 asked you to pay by gift card before meeting. That’s a common scam.',
    scamShowLabel: st.scamShown ? 'Hide' : 'Show', showScam: function () { set({ scamShown: !st.scamShown }); a.mark('safety'); },
    openReport: function () { set({ sheet: 'report' }); },
    // B2: the seller's reply controls, and cancelling a deal before the meetup is booked (either side).
    replyOpts: (sd && sd.listing ? ([['accept', 'Accept $' + sd.deal.offer], ['counter', 'Counter'], ['decline', 'Decline']] as [SellerPick, string][]).filter(function (o) { return o[0] !== 'counter' || suggestCounter(sd.deal.offer, (sd.listing as Item).price) !== null; }) : []).map(function (o) { return { label: o[1], on: tf(st.sPick === o[0]), pick: function () { set({ sPick: o[0], sEdited: false }); } }; }),
    setReply: function (e: ValEvent) { set({ sMsg: e.target.value, sEdited: true }); },
    sCounter: st.sCounter ? String(st.sCounter) : '', sCounterWidth: Math.max(1, String(st.sCounter || '').length) + 'ch',
    setCounter: function (e: ValEvent) { const p = parsePrice(e.target.value); if (p !== null) { set({ sCounter: p }); } },
    counterDown: function () { if (sd && sd.listing) { set({ sCounter: Math.max(sd.deal.offer + 1, Math.min(sd.listing.price, st.sCounter - 1)) }); } },
    counterUp: function () { if (sd && sd.listing) { set({ sCounter: Math.min(sd.listing.price, Math.max(sd.deal.offer + 1, st.sCounter + 1)) }); } },
    cancelThis: function () {
      if (sd) { void cancelDeal(sd.id, sd.id); return; }
      const d = st.deals[st.item];
      if (!d || !d.id) { return; }
      a.setDeal(st.item, { stage: 'cancelled', ended: 'buyer' });
      void cancelDeal(st.item, d.id);
    },
    sendOnCampus: function () { set({ offCampusSent: true }); a.mark('safety'); a.say('Sent. The meetup stays on campus.'); },
    acceptCounter: function () { const d = st.deals[st.item]; a.setDeal(st.item, { stage: 'accepted', price: d.counter, counterSeen: true }, 'accept_counter'); a.mark('counter'); a.say('Accepted $' + d.counter + '. Loopy booked the meetup.'); },
    keepOffer: function () { const d = st.deals[st.item], id = st.item; a.setDeal(id, { stage: 'sent', counterSeen: true }, 'keep_offer'); a.mark('counter'); a.say('Loopy told them you’re keeping $' + d.offer + '.'); simKeepOffer(a, id, d.offer); },
    confirmMeet: function () { a.setDeal(st.item, { stage: 'booked' }, 'confirm'); set({ screen: 'ticket' }); a.say('Meetup confirmed.'); },
    sellerSend: function () {
      if (sd && sd.listing) {
        if (sd.deal.stage !== 'sent' || dl.counterErr) { return; }
        const text = (dl.draftText || '').trim(), buyer = firstName(sd.buyerName);
        void sellerReply(sd.id, st.sPick, st.sCounter, text);
        a.mark('reply'); a.say('Sent to ' + buyer + '. Approved by you.');
        return;
      }
      if (st.item === 'leo') { set({ leo: 'replied' }); a.mark('reply'); a.say('Sent to Leo. Approved by you.'); simLeoAccepts(a); }
      else { set({ kim: 'booked' }); a.say('Quote accepted. Loopy booked Thu at the library entrance.'); }
    },
    tk: tk, openRate: function () {
      // v0.5, with a backend: the rating waits for the seller to enter the buyer's code. On a demo seller's
      // Sample listing the buyer's browser plays the seller and enters it (as for the simulated replies).
      const d = dealFor(st.item);
      if (backendConfigured() && d && d.id && !d.handedOff) {
        if (!isSampleListing(st.item)) { a.say('Waiting for ' + tk.seller + ' to enter your code.'); void refreshDeals(); return; }
        if (d.code) { a.setDeal(st.item, { handedOff: true }, 'handoff'); }
      }
      set({ sheet: 'rate', rating: 0 });
    },
    // v0.5.1: on a real booked deal the ticket's link opens the chat; the pure demo and Sample listings
    // keep the prototype's "Ask Loopy to reschedule".
    reschedLabel: tkChat ? 'Can’t make it? Message ' + tkChat.first : (st.resched ? '✓ Loopy asked for a new time' : 'Can’t make it? Ask Loopy to reschedule'),
    resched: function () { if (tkChat) { set({ screen: 'deal', item: tkId }); void loadMessages(tkChat.id); } else { set({ resched: true }); } },
    stars: [1, 2, 3, 4, 5].map(star), noRating: st.rating === 0,
    rateTags: ['On time', 'As described', 'Friendly'].map(function (t) { const on = st.rateTags.indexOf(t) >= 0; return { label: t, on: tf(on), pick: function () { const l = st.rateTags.slice(), n = l.indexOf(t); if (n >= 0) { l.splice(n, 1); } else { l.push(t); } set({ rateTags: l }); } }; }),
    submitRate: function () { a.setDeal(st.item, { stage: 'done', rating: st.rating }, 'rate'); set({ sheet: '', screen: 'loopy', ds: 'populated' }); a.mark('rated'); a.say('Thanks! Deal closed. Your rating is on their Studio.'); },
    // studio
    stPop: !stLoad && !stErr && !stEmpty, stEmpty: stEmpty, stLoad: stLoad, stErr: stErr,
    initials: ((st.first || 'J').charAt(0) + (st.last || '').charAt(0)).toUpperCase(), fullName: (st.first || 'You') + ' ' + (st.last ? st.last.charAt(0) + '.' : ''), majorShort: st.major.split(' (')[0], specialty: demoStudio ? ' · Crochet & textiles' : specialtyText(st.interests),
    nListed: String(mine.filter(function (w) { return !mgOf(w.id).sold; }).length), nSold: demoStudio ? String(8 + mine.filter(function (w) { return mgOf(w.id).sold && w.id !== 'plant'; }).length) : stats.sold, earned: demoStudio ? '$' + (212 + (st.leo === 'booked' ? 22 : 0)) : stats.earned,
    // No-break spaces keep "no rating yet" on one line, like the other stat labels, at 390 px.
    rating: demoStudio ? '4.8' : studio.rating || '–', ratingLabel: demoStudio || studio.rating ? '★ rating' : 'no\u00a0rating\u00a0yet',
    stTabs: ([['Listings', 'listings'], ['Sold', 'sold'], ['Lent', 'lent']] as [string, State['stTab']][]).map(function (c) { return { label: c[0], on: tf(st.stTab === c[1]), pick: function () { set({ stTab: c[1] }); } }; }),
    works: works, worksNone: works.length === 0, worksNoneText: st.stTab === 'lent' ? 'Nothing lent out. Lend a textbook from its listing; Loopy books the return meetup.' : 'Nothing here yet.',
    shareLabel: st.shared ? 'Copied' : 'Share',
    share: function () {
      // The pure demo keeps the prototype's toast.
      if (!real) { set({ shared: true }); a.say('Link copied: studioloop.app/' + (st.first || 'me').toLowerCase()); return; }
      // v0.5: a real link to your public portfolio page (/m/<slug>); it is public, so it needs your CUNY email.
      if (!hasVerifiedEmail()) { a.requireEmail('share'); return; }
      void sharePortfolio().then(function (r) {
        if (!r) { return; }
        if (r.copied) { set({ shared: true }); a.say('Link copied: ' + r.text); } else { a.say('Couldn’t copy. Your link: ' + r.text); }
      });
    },
    // v0.5: Settings' "Stop sharing my Studio", only while your Studio has a link.
    portfolioOn: real && !!getPortfolioSlug(),
    stopSharing: function () { void stopSharingPortfolio().then(function (ok) { if (ok) { set({ shared: false }); a.say('Your Studio link is off.'); } }); },
    toSettings: function () { set({ screen: 'settings', sheet: '' }); }, openDemo: openDemoNote,
    startPost: function () { set({ screen: 'post1', photos: 0, ptype: 'diy', ds: 'populated' }); },
    photoSlots: [0, 1, 2].map(function (n) { const has = st.photos > n, photoUrl = has ? postPhotoUrl(n) : ''; return { add: function () { if (!has && !real) { set({ photos: Math.min(3, st.photos + 1) }); } }, removable: !!photoUrl, remove: function () { removePostPhoto(n); }, removeAria: 'Remove photo ' + (n + 1), cell: { gridRow: 1, gridColumn: n + 1 }, empty: !has, label: has ? 'Photo ' + (n + 1) : (n === st.photos ? 'Add photo' : ''), aria: has ? 'Photo ' + (n + 1) + ' added' : 'Add photo ' + (n + 1), style: photoUrl ? 'border:none;background-color:' + dType.tile + ';background-image:linear-gradient(to top, rgba(0,0,0,0.45), rgba(0,0,0,0) 50%),url("' + photoUrl + '");background-repeat:no-repeat;background-position:center;background-size:cover;justify-content:flex-end;padding-bottom:8px;color:#FFFFFF' : has ? 'border:none;background-color:' + dType.tile + ';background-image:' + ICON[dType.ic] + ';background-repeat:no-repeat;background-position:center 40%;background-size:40px;justify-content:flex-end;padding-bottom:8px;color:#1D1D1F' : '' }; }),
    photoCount: st.photos === 0 ? 'Add at least 1 photo. 3 gives Loopy the best draft.' : st.photos + ' of 3 photos added',
    // DIY Product and Used item only (2026-12-06): a textbook is a used item, and Loopy's draft files it as a Textbook.
    ptypes: ([['DIY Product', 'diy'], ['Used item', 'used']] as [string, Kind][]).map(function (t) { return { label: t[0], on: tf(st.ptype === t[1]), pick: function () { set({ ptype: t[1] }); } }; }),
    noPhotos: st.photos === 0, draft: function () { set({ screen: 'post2', dstep: 0 }); a.runDraft(); },
    // Real-only mode: nothing checks whether photos appear online, so with the demo sellers off neither the
    // drafting step nor the review's Safety line claims it.
    draftSteps: ['Reading your photos', demoOn ? 'Checking photos online (Safety)' : 'Checking the rules (Safety)', 'Pricing from similar CUNY sales', 'Writing title and description'].map(function (t, n) { const dn = st.dstep > n, run = st.dstep === n; return { text: t, bg: dn ? C.OK : (run ? C.ACC : C.S2), fg: dn || run ? 'var(--on-accent)' : C.MUT, mark: dn ? '✓' : (run ? '…' : String(n + 1)) }; }),
    backPhotos: function () { set({ screen: 'post1', ds: 'populated', photos: Math.max(1, st.photos - 1) }); },
    photoFlag: photoFlag, noPhotoFlag: !photoFlag, titleMissing: titleMissing, safetyLine: (demoOn ? '✓ Photos not found online · ' : '') + '✓ Allowed item · ✓ Meetups at BMCC spots only', banned: !!bannedHit, bannedWord: bannedHit ? bannedHit[0] : '', clean: !photoFlag && !bannedHit,
    dTitle: st.dTitle, setTitle: function (e: ValEvent) { const v = e.target.value; set({ dTitle: v }); if (BANNED.test(v)) { a.mark('safety'); } },
    dDesc: st.dDesc, setDesc: function (e: ValEvent) { set({ dDesc: e.target.value }); },
    dKind: KL[st.ptype], dKindBg: KB[st.ptype], dCat: dType.cat, dRange: '$' + dType.lo + '–$' + dType.hi, dWhy: dType.why,
    dPrice: st.dPrice ? String(st.dPrice) : '', dPriceWidth: Math.max(1, String(st.dPrice || '').length) + 'ch', dPriceNote: dNote.text, dPriceErr: dNote.error,
    setPrice: function (e: { target: { value: string } }) { const p = parsePrice(e.target.value); if (p !== null) { set({ dPrice: p }); } },
    priceDown: function () { set({ dPrice: stepPrice(st.dPrice, -1) }); }, priceUp: function () { set({ dPrice: stepPrice(st.dPrice, 1) }); },
    publish: function () { if (bannedHit || dNote.error || titleMissing) { return; } if (real && !hasPostPhoto()) { a.say(NO_PHOTO_TOAST); set({ screen: 'post1' }); return; } if (!hasVerifiedEmail()) { a.requireEmail('publish'); return; } const id = 'p' + (st.posted.length + 1); const m = Object.assign({}, st.mg); m[id] = { price: st.dPrice, mto: st.ptype === 'diy', paused: false, sold: false }; const listing = publishListing({ id: id, k: st.ptype, t: st.dTitle, cat: dType.cat, p: st.dPrice, tile: dType.tile, ic: dType.ic }); set({ posted: [listing].concat(st.posted), mg: m, lastTitle: st.dTitle, screen: 'posted' }); a.mark('post'); },
    lastTitle: st.lastTitle, postedHeading: postedHeld ? 'Sent to Safety review. It goes live once approved.' : 'Live in Discover.',
    postedSub: postedHeld ? '' : '“' + st.lastTitle + '” is in classmates’ feeds now.',
    mg: { title: mw.t, tile: mw.tile, icon: ICON[mw.ic], photo: photoFor(mw.id), kind: KL[mw.k], kindBg: KB[mw.k], views: String(mw.views), saves: String(mw.saves), deals: String(mw.deals), price: String(mm.price), mto: tf(mm.mto), paused: tf(mm.paused), status: mm.sold ? 'Sold' : (mm.paused ? 'Paused' : 'Live'), cls: mm.sold ? 'p-info' : (mm.paused ? 'p-wait' : 'p-ok') },
    mgDown: function () { a.patchMg({ price: Math.max(5, mm.price - 1) }); }, mgUp: function () { a.patchMg({ price: Math.min(PRICE_MAX, mm.price + 1) }); },
    mgMto: function () { a.patchMg({ mto: !mm.mto }); }, mgPause: function () { a.patchMg({ paused: !mm.paused }); },
    mgSave: function () { set({ screen: 'studio' }); a.say(mm.paused ? 'Saved. The listing is hidden from Discover.' : 'Saved. Buyers see the new details now.'); },
    mgSold: function () { a.patchMg({ sold: true }); set({ screen: 'studio', stTab: 'sold' }); a.say('Marked as sold. Nice!'); },
    editFree: function () { set({ screen: 'free', freeMode: 'edit', sheet: '' }); },
    blockedText: st.blocked ? st.blocked + ' blocked · ' + (st.reported ? '1 report sent' : 'no reports') : (st.reported ? '1 report sent' : 'No one blocked'),
    signOut: function () { a.signOut(); },
    // tab bar
    showTabs: st.signed && tabScreens[sc] === 1,
    tabFeed: mkTab('feed'), tabLoopy: mkTab('loopy'), tabStudio: mkTab('studio'),
    // profile photo sheet
    shPhoto: st.sheet === 'photo', openPhoto: function () { set({ sheet: 'photo', photoErr: '' }); },
    hasPhoto: !!st.photo, avatarImg: st.photo ? "url('" + st.photo + "')" : 'none', avatarText: st.photo ? '' : ((st.first || 'J').charAt(0) + (st.last || '').charAt(0)).toUpperCase(),
    avatarAria: st.photo ? 'Change profile photo' : 'Add a profile photo', photoStatus: st.photo ? 'Visible to CUNY students' : 'No photo yet · add one',
    photoErrOn: !!st.photoErr, photoErr: st.photoErr,
    pickPhoto: function (e: FileEvent) {
      const fl = e.target.files && e.target.files[0]; if (!fl) { return; }
      if (!/^image\//.test(fl.type)) { set({ photoErr: 'That file isn’t an image. Pick a JPG or PNG.' }); return; }
      if (fl.size > 5 * 1024 * 1024) { set({ photoErr: 'That photo is over 5 MB. Pick a smaller one.' }); return; }
      const rd = new FileReader(); rd.onload = function () { set({ photo: String(rd.result), sheet: '', photoErr: '' }); a.say('Profile photo updated.'); }; rd.readAsDataURL(fl);
    },
    samplePhoto: function () { set({ photo: SAMPLE_PHOTO, sheet: '', photoErr: '' }); a.say('Profile photo updated.'); },
    removePhoto: function () { set({ photo: '', sheet: '' }); a.say('Photo removed. Your initials show instead.'); },
    // toast
    toastOn: !!st.toast, toast: st.toast, toastError: isErrorToast(st.toast || ''), toastPos: st.signed && tabScreens[sc] === 1 ? '' : 'bottom:auto;top:52px',
    notifs: [notifRow('deals', 'Deal updates', 'Replies, offers, meetup reminders'), notifRow('books', 'Textbook alerts', 'When a copy for your courses is posted'), notifRow('makers', 'Makers you follow', 'New pieces, weekly at most')].map(function (n) { return { t: n.t, s: n.s, on: tf(st.notif[n.k]), toggle: function () { const o = Object.assign({}, st.notif); o[n.k] = !o[n.k]; set({ notif: o }); } }; }),
  };
}

export type View = ReturnType<typeof view>;
