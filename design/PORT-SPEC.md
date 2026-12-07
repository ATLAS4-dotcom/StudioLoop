# StudioLoop port spec

How `design/Final-P0.dc.html` maps to the Next.js codebase. Read with `CLAUDE.md`.

## 1. Architecture: keep the prototype's shape

The prototype is one state machine: a single `state` object, a `screen` field that picks what is shown, and a `renderVals()` function that turns state into view values and handlers. The port keeps that shape on purpose. Fewer translation decisions means less drift.

| Prototype | Port |
|---|---|
| `fresh()` | `initialState()` in `src/lib/state.ts`, same fields, same defaults |
| `this.setState(...)` | `dispatch` / a `set(patch)` helper from a `useReducer` store in `src/lib/store.tsx` (React context) |
| `renderVals()` | `view(state, actions)` in `src/lib/view.ts`: same logic, ported nearly line by line |
| `jump()`, `runDraft()`, `later()`, `say()` | functions in `src/lib/actions.ts`; timers cleared on unmount |
| `ITEMS`, `SCHOOLS`, `MAJORS`, `INTERESTS`, `WHY`, `DRAFTS`, `LADDER`, `SPOTS`, etc. | `src/lib/mock.ts`, copied verbatim |
| Each `<sc-if value="{{ sX }}">` screen | one component in `src/screens/` |
| Each `<sc-if value="{{ shX }}">` sheet | one component in `src/sheets/` |
| Repeated pieces (tab bar, toast, listing card, deal row, stepper, switch) | `src/components/` |

**State shape notes.** `initialState()` matches `fresh()` field for field. Since B1 (code-only sign-in) `pw`, `pw2`, `loginPw` and `forgot` are kept but unused, and `email` starts empty when a backend is configured. One exception is typed but not initialized: `makerFrom?: 'feed' | 'item'`. The prototype sets it in `openMaker` and in the "follows" row handlers, but it is not in `fresh()`, so `initialState()` leaves it unset too.

**One route for now.** `src/app/page.tsx` renders the shell and switches on `state.screen`, exactly like the prototype. Do not split into `/discover`, `/loopy` and `/studio` routes in this phase. Real URLs come in a later phase, once the port matches.

**Backend seam.** Every read or write of app data goes through `src/lib/api.ts` (for example `getListings()`, `sendOffer()`, `publishListing()`, `loadDeals()`). In the port phase those functions returned mock data from `mock.ts`, and the simulated replies (counter-offers, "Leo accepted" and so on) live in `src/lib/sim.ts`. Later, Supabase and the Claude API replace the insides of `api.ts`, and nothing in `screens/` changes.

## 2. Things to drop or adapt

- **Left demo panel (journeys, Restart, state switch):** not rendered. Keep the `done` field in state so nothing breaks.
- **Data-state switch (`ds`):** keep the field. In development, read it from the URL so states stay testable: `?state=empty`, `?state=loading` or `?state=error`. Default is `populated`.
- **Development starting state (stands in for the demo panel):** in development only, `src/app/page.tsx` reads the URL on the server and `src/lib/devStart.ts` builds the starting state, so the server HTML already shows the requested screen. `?screen=<key>` opens a screen (signed in, except for welcome, onboarding and sign-in screens); `?jump=<k>` runs the prototype's own `jump(k)` (the 8 demo journeys); `?state=` is applied last. In production the URL is never read and `/` stays static. The state shape is unchanged.
- **Phone frame:** not rendered. See "Layout shell" in CLAUDE.md.
- **`componentDidUpdate` scroll reset:** keep it. Scroll `.scroll` to the top whenever `screen` changes.
- **Profile photo upload:** keep the `FileReader` behavior as is.

## 3. Screen inventory and references

| # | Screen key | Component | Reference PNGs |
|---|---|---|---|
| 1 | `welcome` | `Welcome` | 01 |
| 2 | `create` | `CreateAccount` | 02, 03 |
| 3 | `verify` | `VerifyEmail` | 04, 05, 06 |
| 4 | `about` | `AboutYou` | 07 |
| 5 | `why` | `WhatBringsYou` | 08 |
| 6 | `interests` | `Interests` | 09 |
| 7 | `free` | `FreeTimes` (onboarding + edit mode) | 10, 45 |
| 8 | `notify` | `Notifications` | 11 |
| 9 | `login` | `SignIn` | 46 |
| 10 | `feed` | `Discover` (populated, empty, loading, error, course search, type filter: All, DIY, Used since v0.5.1) | 12, 13-*, 14, 15 |
| 11 | `item` | `ItemDetail` (DIY and textbook) | 16, 20 |
| 12 | `maker` | `MakerStudio` | 17 |
| 13 | `loopy` | `LoopyInbox` (populated, empty, loading, error) | 22, 30, 31-* |
| 14 | `deal` | `Deal` (waiting, counter, accepted, safety, seller reply) | 23–26, 32 |
| 15 | `ticket` | `MeetupTicket` | 28 |
| 16 | `studio` | `Studio` (populated, empty, loading, error) | 40, 41-* |
| 17 | `post1` | `PostPhotos` | 33, 34 |
| 18 | `post2` | `PostDrafting` | 35 |
| 19 | `post3` | `PostReview` (clean, photo flagged, banned word) | 36, 37, 38 |
| 20 | `posted` | `Posted` | 39 |
| 21 | `manage` | `ManageListing` | 43 |
| 22 | `settings` | `Settings` | 44 |

| Sheet key | Component | Reference |
|---|---|---|
| `buy` | `BuySheet` | 19 |
| `ask` | `AskSheet` | 21 |
| `custom` | `CustomOrderSheet` | 18 |
| `report` | `ReportSheet` | 27 |
| `rate` | `RateSheet` | 29 |
| `photo` | `PhotoSheet` | 42 |

Reference PNGs include the black phone frame. The port has no frame, so compare what is inside it.

## 4. Slices (one per session, commit after each)

| Slice | Scope | Done when |
|---|---|---|
| 0 | Shell, store, `state.ts`, `mock.ts`, `api.ts` stubs, `icons.tsx`, `shell.css`, tab bar, toast, sheet container | App renders the Welcome screen inside the shell; `npm run build` passes |
| 1 | Onboarding: welcome, create, verify, about, why, interests, free, notify, login | Full sign-up and sign-in work; matches PNGs 01–11 and 46 |
| 2 | Discover: feed, search, course ladder, type filter (Academics until v0.5.1), item, maker, buy/ask/custom sheets | Matches 12–21; all 4 data states work via `?state=` |
| 3 | Loopy: inbox, deals (counter, accept, safety, report, seller reply, custom quote), ticket, rating | Matches 22–32; simulated replies arrive like the prototype |
| 4 | Studio: studio, post flow, Safety flags, posted, manage, settings, photo upload, sign out | Matches 33–45 |
| 5 | Full walkthrough | All journeys below pass with no console errors |

## 5. Acceptance journeys (run after slice 5)

1. Sign up: college → CUNY email → the emailed 6-digit code (with no backend: "From Mail") → about → why → interests → free times → notifications → Discover.
2. Search "BIO 210" → cheapest-way ladder → Andre's copy.
3. Get it with Loopy → Approve & send → Andre counters $34 → Accept.
4. Show the hidden scam → Report → Confirm meetup → handoff → 5-star rating → Done.
5. Reply to Leo's offer (seller) → Leo accepts.
6. Post with Loopy → photos → type → draft → publish → appears in Studio and Discover.
7. Type "vape" in a draft title → Safety blocks Publish.
8. Studio → profile photo upload → Settings → free times → Sign out → Sign in with an emailed code → your account comes back.

## 6. Backend seams (backend phase)

The port is frozen. The backend plugs in only at these seams, so screens and `view()` keep their shape.

| Seam | Role |
|---|---|
| `src/lib/api.ts` | Stays synchronous. Reads browser-only caches that start as the mock data, so the server HTML and the first client render match. Async loaders fill the caches after mount, then call `set({})` to re-render (`loadListings()` and `loadStudio()` run one at a time through `oneAtATime()`; a failed Studio refresh keeps the Studio on screen): Discover from `listing_cards` (live, not your own), your deals after sign-in, your Studio after sign-in (`loadStudio()`: your own listings, deals on them and ratings you received; `getStudio()` is `demo` with no backend, else `loading`, `error` or `ready`; `retryStudio()` behind Try again). Writes return at once and persist in the background: offers through `/api/deals`, every later deal step through `/api/deals/action` (B2: `saveDeal(id, patch, step)`, `sellerReply()`, `cancelDeal()`, `dealAction()`; the browser cannot update deals), publishing through `/api/listings` (Safety first; a listing in review is held back from Discover), Manage edits as direct updates of the columns RLS allows. B2 deals: `loadDeals()` loads both sides (buying deals into `st.deals`, selling deals into `getSellerDeals()`/`getSellerDeal()`, keyed by deal id), the listings Discover leaves out (reserved, sold, your own) behind `getListing()` (a deal's listing that a Discover reload drops is kept there too), and shows an offer past 72 h as expired on read (`stageOnRead()`); `loadMessages()`/`getDealMessages()` give each deal its real messages; `refreshDeals()` puts the database's word back on screen (polling, and after every step). Buy-sheet slots: `loadSlots()`/`getSlots()` from `/api/slots`. |
| Demo switch (real-only mode) | `demoSellersOn()` in `api.ts`: `app_settings.show_demo_sellers`, read with Discover's load (true with no backend; with one, false until read or when the read fails). RLS hides the demo sellers' profiles and listings (`private.hidden_demo_ids()`); this flag hides the browser-side samples RLS can't reach. `getDealsStatus()`/`retryDeals()` give Loopy the same loading and error states as Studio. |
| `src/lib/sim.ts` | Simulated counterparty replies, listed under "About this demo". Backend rules: no seller reply after Safety held your message (`dealOutcome()` from `api.ts`), and replies come only on a demo seller's Sample listing (`isSampleListing()`); a real student's listing never gets one (its seller answers from their own Loopy inbox). A simulated step names itself (`setDeal(id, patch, 'counter' | 'accept')`) and is saved as the demo seller's, which the database allows for demo sellers only. |
| `src/lib/actions.ts` | `runDraft` calls `/api/draft`; `setDeal(id, patch, step?)` also calls `saveDeal()`, which sends the step (if any) to the server, and `patchMg` calls `saveListing()`; a listing loaded from the database starts from its saved row (`studioMg()`). `slotsFor(free, listingId)`: with a backend the server's overlap (`getSlots()`), else the prototype's `SELLER_FREE`. |
| `src/app/App.tsx` effects | Registers `api.ts`'s listener (`setApiListener`: `get`, `rerender` = `set({})`, `toast` = `say`), start-up loads, Discover's first load, the deals and Studio loads after the first account save (Studio's error state if the save ends with no profile), the Loopy call when the buy sheet opens and again when the offer changes (v0.4.1: `createRedrafter` in `src/lib/loopyRedraft.ts`, debounced 600 ms, one request in flight, the latest offer wins, the buyer's own words never replaced; an untouched draft goes back to the template until the new one arrives), the "About this demo" card (`AboutDemo`, with the account it remembers its dismissal for), the buy sheet's slots (`loadSlots()` on an item page or the buy sheet) and the refresh effect (v0.4.1, rules in `src/lib/refresh.ts`): a screen opening loads what it shows (Loopy, a deal or the ticket `refreshDeals()`, Discover `loadListings()`, Studio `loadStudio()`), the poll runs every 15 s on Discover, Studio, Loopy, a deal and the ticket (deals, plus Discover's listings while it is open) and every 60 s elsewhere, focus or visibility reloads all three, and nothing runs while the page is hidden. A deal that changes stage reloads Discover and Studio (`refreshDeals()`). The review screen's Safety check is debounced inside `listingFlag()`. |
| `src/app/AboutDemo.tsx` + `src/lib/demoNote.ts` + `shell.css` | "About this demo" (T4), which replaced the Demo mode pill: a card near the top of the phone, under the sheet scrim, listing what is simulated and what is real. It opens by itself once per account after onboarding (the dismissal is kept in localStorage per account id) and from Studio → Settings → About this demo. Its open flag is shell UI state, not `State`. |
| `src/lib/supabase/` | Browser Supabase client (publishable key only); `backendConfigured()` for real vs. pure-demo behaviour. |
| Sign-in (B1) | `src/lib/account.ts` (`sendCodeWith`, `checkCodeWith`, `sessionEmailWith`) behind `api.ts` (`requestCode`, `resendCode`, `verifyCode`, `restoreAccount`, `signOutAccount`) and `actions.ts` (`sendCode`, `resendCode`, `checkCode`, `resumeSession`, `signOut`). An anonymous user is converted in place (`updateUser` → `email_change` code); otherwise `signInWithOtp`. `GET /api/account` returns your own onboarding answers and free times after a sign-in. Publishing and offering need a verified CUNY email: `hasVerifiedEmail()` in `api.ts`, `requireEmail()` in `actions.ts` (held with `holdUntilVerified()`, finished by `checkCode` via `takeAfterVerify()`), and `401 email_required` from `/api/listings` and `/api/deals`. |
| Follows and sample students | With a backend, `st.following` holds profile ids (`public.follows`): `loadFollows()` after the first account save, `saveFollow()` from the Follow buttons, `followedMakers()` for the Discover row. `isSampleListing()` and `isVerifiedSeller()` come from the Discover load; `fallbackListing()` stands in when Discover is empty. A database switch, `app_settings.show_demo_sellers`, hides the demo sellers for everyone through RLS. |
| `src/server/` | Server-only code (`import 'server-only'`): Supabase server and admin clients, Claude client, AI guard, tool handlers. |
| `src/app/api/*/route.ts` | `/api/draft`, `/api/safety`, `/api/loopy`, `/api/deals`, `/api/deals/action` (B2), `/api/slots` (B2), `/api/listings`, `/api/account`. |
| `src/lib/algo/` | Pure, tested logic shared by browser and server: free-time overlap, price range, cheapest path, row mapping. |
| `supabase/` | Migrations and the generated `seed.sql`. |

**State shape.** `following` keeps its type (`string[]`); with a backend it holds profile ids instead of `'maya'`. Draft results, safety verdicts, photo files, meetup slots, your selling deals and deal messages live in `api.ts` caches, not in `State`. B2 changed it in three places: `DealStage` gains `'declined'` and `'cancelled'`; `Deal` gains the optional `id` (the row id, for `/api/deals/action`) and `ended` (`'buyer' | 'seller' | 'expired' | 'sold'`, how a cancelled deal ended); and `State` gains the seller's reply on a real offer, `sPick` (`'accept' | 'counter' | 'decline'`, initially `'counter'`), `sMsg` and `sEdited` (Loopy's editable draft, like `buyMsg`/`buyEdited`) and `sCounter` (the counter, initially 0). v0.5 (handoff code): `Deal` gains the optional `code` (the buyer's 4 digits, read only by the buyer), `handedOff` (the seller entered it) and `handoffTries` (wrong codes so far; 5 lock the handoff), each set only when present; `State` gains `hCode` (the code the seller is typing, initially `''`). v0.5.1 (chat after booking): `State` gains `chatMsg` (the chat message being written, initially `''`); chat messages, their times and when you last saw each chat live in `api.ts` and `chatSeen.ts` (localStorage), not in `State`.

**Approved UI exceptions:** an invisible file input over each `.slot` in `PostPhotos` (same pattern as the profile photo input); `view.ts` reads `dType` from `getDraft()`, `bannedHit` from `listingFlag()` and `loopyNote` from `loopyNote()`; each filled photo slot shows the chosen file (`postPhotoUrl()`, cover-fit, a subtle bottom gradient, white label) and keeps the prototype's placeholder only when no file was chosen; one `meta` line under “Loopy drafted this” in `BuySheet` (what Loopy's tools found, only when Claude drafted the message); Discover's seller line reads “New seller” for a real seller with no ratings (demo sellers keep the seed); Discover leaves out a just-published listing that Safety holds for review (`listingHeld()`), and the Posted screen's heading for it reads “Sent to Safety review. It goes live once approved.” (`postedHeading`) with an empty sub-line (`postedSub`; since v0.5.1, because nothing notifies the seller); Studio shows real data: your own listings, listed/sold/earned from them, your average rating or “–” over “no rating yet”, the specialty from your interests (`specialty`, `rating`, `ratingLabel` in `Studio.tsx`), the empty state when you have no listings, and an “In review” tag (`pill p-wait`, `ListingCard`'s optional `metaCls`) on a listing Safety holds; the shell’s “About this demo” card (T4, it replaced the Demo mode pill: `AboutDemo` with the list rewritten from what the code still simulates, opening by itself once per account after onboarding and remembered per account id in localStorage, and a Settings row “About this demo” with › at the end of the Settings list that opens it); the held-message toast, the review toast (“Safety is reviewing this listing. It goes live once approved.”) and the send-failed toast (“We couldn’t send the code. Try again in a minute.”). Failure toasts (B8, issue #4): `toastError` in `view.ts` (`isErrorToast()`, `src/lib/toasts.ts`) marks the held-message, send-failed, no-photo and follow-failed toasts; `Toast.tsx` then shows `AlertIcon` (a light-red circled “!”, `.toast-error` in `shell.css`) instead of the ✓, with `role="alert"` and `aria-live="assertive"`; same dark toast, size and position. Real handoff code (v0.5, with a backend): the ticket shows the buyer's code (`tk.digits`, `tk.codeLabel`), “We handed it off” waits for the seller (toast “Waiting for Ana to enter your code.”), and the seller's booked deal screen has a sticky “Enter Ana’s handoff code” card (Verify's `codebox` boxes, “Confirm handoff”, the tries line) that becomes the `sys` line “Handoff confirmed. Waiting for Ana’s rating.”; see CLAUDE.md for every string. The pure demo keeps 4827. Real sign-in (B1): code-only, so Create loses its password field, “Suggest a strong password”, the rules list, Confirm password and the match line, and Sign in loses its password field, “Use saved password” and “Forgot password?”; Verify shows “From Mail: 481 029” only with no backend (`demoCode`); About you's college pill is `collegePill` (“Verified” for a BMCC student address or with no backend, “CUNY verified” otherwise) and Verify's enrollment step ticks only for a proved college; with a backend the email field starts empty. Real accounts and sample students (with a backend only; the pure demo is the prototype): onboarding starts with no answers, and Next stays disabled (`aboutDis`, `whyDis`, `interestsDis`, `freeDis`) until About you has a first name and a major (a disabled first option “Choose your major”, `majorPlaceholder`), What brings you has a goal, and Interests and Free times have a pick (“Skip for now” stays); a demo seller's Discover card has a white “Sample” badge (`.fy` at the tile's top-right, `ListingCard`'s optional `sample`), their item page shows a `pill p-wait` “Sample” where “CUNY verified” was (`it.sample`), and Maya's Studio has one next to “Maya L.” (`makerSample`); a real seller's item page shows “CUNY verified” only when their email is verified (`it.verified`, from `profiles.email_verified`), otherwise no pill; “New from makers you follow” lists only makers you follow (`follows`, “First · N new” with their newest listing's tile) and is hidden when there are none; Discover shows its loading skeleton until the first load, and with no listings at all (and no search) a `state glass` card: “Nothing here yet.” / “Be the first: post something with Loopy from your Studio.” (`fNone`); Publish and the buy sheet's Send take a session without a verified email to Create first, keep the draft or offer, and finish it after Verify (`requireEmail`); while it waits, Create shows one `meta` line above the email field (`detourNote`): “Verify your CUNY email to continue. Your draft is saved.” or “…Your offer is saved.” for an offer. Listing photos (T1, with a backend): a listing's tile on Discover and Studio cards (`ListingCard`'s optional `photo`), the item page and Manage shows its first photo cover-fit (`tileStyle()` in `src/lib/algo/photos.ts`, `photoFor()` in `api.ts`), and keeps its colour and icon only when it has none (sample listings); a slot on Add photos fills only when a file is chosen; Publish without an uploaded photo goes back to Add photos with the toast “Your photo didn’t upload. Add it again.” (`NO_PHOTO_TOAST`). Removing a photo (T2): each slot on Add photos with a chosen file has a ✕ button (`slot-remove` in `shell.css`, `aria-label` “Remove photo N”, a 44px target in the slot's top-right corner, sharing its grid cell) that removes the photo (`removePostPhoto()`); the file input is cleared after each pick so the same file can be chosen again. Seller's price (T3): on the review screen the stepper's output holds a whole-dollar text field (`price-input` in `shell.css`, `aria-label` “Price in dollars”, a dashed underline, width by digit count) and −/+ stop only at $1 and $500 (`stepPrice()`, `PRICE_MAX` in `src/lib/algo/price.ts`), not at the fair range; outside the range one `meta` line under Loopy’s reason reads “Above Loopy’s fair range ($lo–$hi)” or “Below Loopy’s fair range ($lo–$hi)” (`dPriceNote`); an empty or out-of-limits price shows “Enter a whole-dollar price from $1 to $500.” in the danger colour and disables Publish (`dPriceErr`); Manage’s + stops at $500. Real-only mode (Phase 1): with a backend, Discover's error state follows the load (`listingsFailed()`, Try again → `retryListings()`), never the prototype's ITEMS, and a missing listing or Manage work is a blank stand-in (`fallbackListing()`), never a sample person. Loopy's sample people (Leo, Nia, Maya's custom order) show only while `demoSellersOn()`; with a backend the inbox's loading, error and empty states follow `getDealsStatus()`, and the badge counts only real deals. With the demo sellers off, a post with no Claude draft starts blank (`getDraft()`, `NO_DRAFT_WHY`), and neither the drafting step nor the Safety line (`safetyLine`) claims a photos-online check; with a backend, Publish waits for a title (`titleMissing`). "About this demo"'s list follows the switch (`demoNoteItems()`): with the demo sellers off it names no sample people and lists no seller-reply or meetup-time line (since B2 sellers answer real offers and meetup times come from both students' free hours). The bookstore and library numbers (`LADDER`, `public.books`) are unverified prototype data: with the demo sellers off, no course ladder, no "under the bookstore" note, no store price in `pricingData()`, and Loopy runs without books data (`LOOPY_SYSTEM_REAL_ONLY`); its `cheapest_path` uses real StudioLoop copies and sales only (`realCheapestPath()`). Real deals (B2): the seller answers in Loopy with Accept / Counter / Decline and an editable draft; see CLAUDE.md for the full list. Honest draft labels (v0.4.1): the buy sheet's label reads “Loopy drafted this” (with the sparkle) only while Claude's draft is in the box, “Loopy drafted · you edited” after the buyer edits it, and “Starter message — edit it” for the app's template (`draftedLabel`, `draftedAi`); the app's own suggestions read “Suggested reply” (the seller's pill), “Suggested: “…”” (the inbox card and the off-campus card), “Suggested question” (the ask sheet), and the line under your sent messages reads “Sent with Loopy · approved by you”. Chat after booking (v0.5.1): a composer on a real booked deal for both sides, the ticket link “Can’t make it? Message Ana”, Loopy’s “New message” pill and the toast “Couldn’t send. Try again.”; see CLAUDE.md for every string.
