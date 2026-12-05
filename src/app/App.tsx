'use client';

// The prototype's phone, without the frame, the status bar or the left demo panel.
// Switches on state.screen exactly like design/Final-P0.dc.html (one route for now).

import { useEffect, useEffectEvent, useMemo, useRef } from 'react';
import { StoreProvider, useStore } from '@/lib/store';
import { makeActions } from '@/lib/actions';
import { view } from '@/lib/view';
import {
  currentProfileId, fallbackListing, loadDeals, loadSlots, refreshDeals, loadFollows, loadListings, loadStudio, loopyDraft, pendingFollows, resetPost, setApiListener, showLoopyDraft, shownLoopyDraft, syncAccount,
} from '@/lib/api';
import { mergeFollows } from '@/lib/followQueue';
import type { State } from '@/lib/state';
import { TabBar } from '@/components/TabBar';
import { Toast } from '@/components/Toast';
import { Welcome } from '@/screens/Welcome';
import { CreateAccount } from '@/screens/CreateAccount';
import { VerifyEmail } from '@/screens/VerifyEmail';
import { AboutYou } from '@/screens/AboutYou';
import { WhatBringsYou } from '@/screens/WhatBringsYou';
import { Interests } from '@/screens/Interests';
import { FreeTimes } from '@/screens/FreeTimes';
import { Notifications } from '@/screens/Notifications';
import { SignIn } from '@/screens/SignIn';
import { Discover } from '@/screens/Discover';
import { ItemDetail } from '@/screens/ItemDetail';
import { MakerStudio } from '@/screens/MakerStudio';
import { LoopyInbox } from '@/screens/LoopyInbox';
import { Deal } from '@/screens/Deal';
import { MeetupTicket } from '@/screens/MeetupTicket';
import { Studio } from '@/screens/Studio';
import { PostPhotos } from '@/screens/PostPhotos';
import { PostDrafting } from '@/screens/PostDrafting';
import { PostReview } from '@/screens/PostReview';
import { Posted } from '@/screens/Posted';
import { ManageListing } from '@/screens/ManageListing';
import { Settings } from '@/screens/Settings';
import { BuySheet } from '@/sheets/BuySheet';
import { AboutDemo } from './AboutDemo';
import { backendConfigured } from '@/lib/supabase/configured';
import { AskSheet } from '@/sheets/AskSheet';
import { CustomOrderSheet } from '@/sheets/CustomOrderSheet';
import { ReportSheet } from '@/sheets/ReportSheet';
import { PhotoSheet } from '@/sheets/PhotoSheet';
import { RateSheet } from '@/sheets/RateSheet';

// preview: the app was opened from a development start URL, so the account sync only reads (see syncAccount).
/** The listing whose meetup slots the screen needs (item page or buy sheet, signed in), or ''. */
function signedItemFor(s: State): string {
  if (!backendConfigured() || !s.signed) return '';
  return s.screen === 'item' || s.sheet === 'buy' ? s.item : '';
}

function Phone({ preview }: { preview: boolean }) {
  const { state, get, set, later, clearTimers } = useStore();
  const a = useMemo(() => makeActions({ get, set, later, clearTimers }), [get, set, later, clearTimers]);
  const v = view(state, a);
  const scrollRef = useRef<HTMLDivElement>(null);

  // componentDidUpdate in the prototype: scroll .scroll to the top whenever screen changes.
  useEffect(() => {
    if (scrollRef.current) { scrollRef.current.scrollTop = 0; }
  }, [state.screen]);

  // Backend: async results (a Safety verdict, a held message) reach the screen through api.ts's listener.
  useEffect(() => {
    setApiListener({ get, set, rerender: () => set({}), toast: a.say });
    return () => setApiListener(null);
  }, [get, set, a]);

  // Backend: Discover starts on the prototype's ITEMS (same first render as the server) and then
  // switches to the live listings from Supabase.
  useEffect(() => {
    void loadListings();
  }, []);

  // Backend B1: a reload with a signed-in email session skips Welcome and restores the saved account.
  useEffect(() => {
    a.resumeSession();
  }, [a]);

  // Backend: a new post (Add photos with none yet) starts with no photo files and no draft.
  const { screen, photos } = state;
  useEffect(() => {
    if (screen === 'post1' && photos === 0) resetPost();
  }, [screen, photos]);

  // Backend: when the buy sheet opens with the prototype's untouched message, Loopy drafts a better one.
  // It replaces the message only if nothing changed meanwhile (same sheet, same offer, not edited) and its
  // meetup slot is one the sheet shows; otherwise the buyer keeps what they see. Nothing is sent here.
  const { sheet, item } = state;
  // The offer and message as rendered when the sheet opens. Read through an effect event, not get():
  // get() lags inside a child's effect (CLAUDE.md known issues), and listing offer as a dependency
  // would start a new Opus call for every step of the offer stepper.
  const loopyStart = useEffectEvent(() => (state.buyEdited ? null : { item: state.item, offer: state.offer }));
  useEffect(() => {
    if (sheet !== 'buy') return;
    const start = loopyStart();
    if (!start) return;
    const listing = a.item(start.item) || fallbackListing();
    let current = true;
    void loopyDraft(listing.id, start.offer).then((draft) => {
      const now = get();
      if (!current || !draft || now.sheet !== 'buy' || now.buyEdited || now.offer !== draft.offer) return;
      const slotIndex = draft.slot_key === null ? now.slot : a.slotsFor(now.free, start.item).findIndex((s) => s.key === draft.slot_key);
      if (slotIndex < 0) return;
      showLoopyDraft(listing.id, draft);
      set({ buyMsg: draft.message, buyEdited: true, slot: slotIndex });
    });
    return () => { current = false; };
  }, [sheet, item, get, set, a]);

  // Backend B2: the meetup slots you share with the seller come from the server (both calendars are
  // private), loaded when an item page or the buy sheet opens and again after you edit your free times.
  const slotsFor = signedItemFor(state);
  const { free: freeGrid } = state;
  useEffect(() => {
    if (slotsFor) void loadSlots(slotsFor);
  }, [slotsFor, freeGrid]);

  // Backend B2: offers, counters and answers from the other side arrive by polling (no Realtime yet):
  // on opening Loopy or a deal, then every 15 s while one is open, else every 60 s so the tab's badge
  // stays right; never while the page is hidden, and once more when it comes back.
  const { screen: openScreen, signed: signedIn } = state;
  const dealsOpen = openScreen === 'loopy' || openScreen === 'deal' || openScreen === 'ticket';
  useEffect(() => {
    if (!backendConfigured() || !signedIn) return;
    const tick = () => { if (document.visibilityState === 'visible' && currentProfileId()) void refreshDeals(); };
    if (dealsOpen) tick();
    const timer = setInterval(tick, dealsOpen ? 15_000 : 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, [signedIn, dealsOpen]);

  // Backend: Loopy's message states one offer (and, for a textbook, the saving at that offer). When the
  // buyer changes the offer, an untouched Loopy message goes back to the prototype's template, which
  // follows the offer, so the sheet never sends a message about another price.
  // Reads the rendered state, not get(): the store updates get() in its own effect, which runs after this one.
  const { offer, buyEdited, buyMsg } = state;
  useEffect(() => {
    if (sheet !== 'buy') return;
    const listing = a.item(item) || fallbackListing();
    const shown = shownLoopyDraft(listing.id);
    if (!shown || shown.offer === offer) return;
    showLoopyDraft(listing.id, null);
    if (buyEdited && buyMsg === shown.message) set({ buyEdited: false });
  }, [sheet, item, offer, buyEdited, buyMsg, set, a]);

  // Backend: once signed in, save the profile and free times (debounced). Onboarding answers and
  // later edits (Settings → free times) all land here; nothing in the screens changes.
  // The first save for a profile also loads its deals (merged under any made this session), your Studio
  // (your own listings and ratings), and reloads Discover without your own listings. A save that ends
  // with no profile leaves Studio and Loopy on their error states, with Try again. Opened from a development start URL
  // (preview), it never writes the profile or free times: it only looks up the signed-in student's profile.
  const { signed, first, last, major, college, email, why, interests, notif, free } = state;
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    // After Sign out, the same account signing in again must load its deals and Studio again.
    if (!signed) { loadedFor.current = null; return; }
    const t = setTimeout(() => {
      void syncAccount(get(), { readOnly: preview }).then(async () => {
        const id = currentProfileId();
        if (!id) { void loadStudio(); void loadDeals(); return; }
        if (loadedFor.current === id) return;
        loadedFor.current = id;
        void loadListings();
        void loadStudio();
        const deals = await loadDeals();
        if (deals) set((s) => ({ deals: { ...deals, ...s.deals } }));
        // Taps made before the profile existed were written by the sync above (saveFollow queues them);
        // show the saved follows, with any tap still on its way on top, so neither a Follow nor an
        // Unfollow made during this load is undone on screen.
        const saved = await loadFollows();
        if (!saved) return;
        set({ following: mergeFollows(saved, pendingFollows()) });
      });
    }, 800);
    return () => clearTimeout(t);
  }, [signed, first, last, major, college, email, why, interests, notif, free, preview, get, set]);

  return (
    <div className="sl p0 app-root">
      <div className="phone app-phone" id="p0-phone">
        <AboutDemo signed={state.signed} screen={state.screen} sheet={state.sheet} accountId={backendConfigured() ? currentProfileId() : 'demo'} />
        <div className="scroll" ref={scrollRef}>
          {/* ===== ONBOARDING ===== */}
          {v.sWelcome && <Welcome v={v} />}
          {v.sCreate && <CreateAccount v={v} />}
          {v.sVerify && <VerifyEmail v={v} />}
          {v.sAbout && <AboutYou v={v} />}
          {v.sWhy && <WhatBringsYou v={v} />}
          {v.sInterests && <Interests v={v} />}
          {v.sFree && <FreeTimes v={v} />}
          {v.sNotify && <Notifications v={v} />}
          {v.sLogin && <SignIn v={v} />}
          {/* ===== DISCOVER ===== */}
          {v.sFeed && <Discover v={v} />}
          {v.sItem && <ItemDetail v={v} />}
          {v.sMaker && <MakerStudio v={v} />}
          {/* ===== LOOPY ===== */}
          {v.sLoopy && <LoopyInbox v={v} />}
          {v.sDeal && <Deal v={v} />}
          {v.sTicket && <MeetupTicket v={v} />}
          {/* ===== STUDIO ===== */}
          {v.sStudio && <Studio v={v} />}
          {v.sPost1 && <PostPhotos v={v} />}
          {v.sPost2 && <PostDrafting v={v} />}
          {v.sPost3 && <PostReview v={v} />}
          {v.sPosted && <Posted v={v} />}
          {v.sManage && <ManageListing v={v} />}
          {v.sSettings && <Settings v={v} />}
        </div>
        {v.showTabs && <TabBar v={v} />}
        {v.toastOn && <Toast v={v} />}
        {v.shBuy && <BuySheet v={v} />}
        {v.shAsk && <AskSheet v={v} />}
        {v.shCustom && <CustomOrderSheet v={v} />}
        {v.shReport && <ReportSheet v={v} />}
        {v.shPhoto && <PhotoSheet v={v} />}
        {v.shRate && <RateSheet v={v} />}
      </div>
    </div>
  );
}

// init: development-only starting state (?screen= / ?jump= / ?state=), built by page.tsx. Undefined otherwise.
export function App({ init }: { init?: State }) {
  return (
    <StoreProvider init={init}>
      <Phone preview={init !== undefined} />
    </StoreProvider>
  );
}
