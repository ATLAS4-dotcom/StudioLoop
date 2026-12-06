# StudioLoop: the live two-screen demo (v0.4.1)

This is the script for showing StudioLoop v0.4.1 live, on production (https://studioloop-rouge.vercel.app), with two real BMCC students trading one real item in about three minutes. It is written for the people presenting it. Every claim the presenter makes is backed by code, listed in the [appendix](#appendix-every-claim-and-the-code-behind-it). Anything the app doesn't really do is left out and listed under [Not in this demo](#not-in-this-demo).

- **Seller: Ye Hpone Aung (Ye).** Posts an item with Loopy, counters the offer, ends with the item sold in her Studio.
- **Buyer: Thet Oo Maung (Thet).** Finds the item, offers with Loopy, accepts the counter, books the meetup, rates Ye.
- **Presenter:** whoever talks. Either Thet or Ye, or a third teammate.
- **Data:** real accounts, a real item, real photos. The demo sellers are already switched off on production (`show_demo_sellers = false`), so there is no sample data on screen.
- **Version:** v0.4.1 must be live. It is the release that refreshes Discover and Studio by themselves, re-drafts the buy sheet when the offer changes, and labels a message "Loopy drafted this" only when Claude wrote it. On v0.4.0 this script needs reloads.

## Where this comes from

The approved prototype (`design/Final-P0.dc.html`) is a **one-phone** demo: its panel reads "StudioLoop · Final P0 · one phone" and offers eight journeys (`GUIDE`), all played by one student, Jasmine, against scripted sellers. There is no two-phone script in the prototype or the repo. This demo replays those journeys with two real students instead of scripted ones:

| # | Final P0 journey | v0.4.1 | In this demo |
|---|---|---|---|
| 1 | Sign up and get verified | **Changed.** A real 6-digit code emailed to a CUNY address; no passwords, no "From Mail" | Done before the demo; mentioned in one line |
| 2 | Find BIO 210 the cheapest way (library, classmate, bookstore) | **Changed.** With the demo sellers off there is no "Cheapest way" ladder; Loopy compares real StudioLoop copies only | Cut (the ladder). See [Not in this demo](#not-in-this-demo) |
| 3 | Get it with Loopy: approve an offer | **Real.** Claude drafts the message with tools; meetup times from both students' free times; Safety checks it on send | Yes |
| 4 | Handle a counter-offer | **Changed.** The seller is a real student who answers in Loopy (Accept / Counter / Decline), not a scripted reply | Yes |
| 5 | Confirm the meetup, hand off, rate | **Real.** Since v0.5 the seller enters the buyer's real handoff code before the rating | Yes, without the scam card, the off-campus card, Report and reschedule |
| 6 | Reply to a buyer as a seller | **Changed.** A real buyer's offer in the same card the prototype used for Leo | Merged into beat 4 |
| 7 | Post your work with Loopy | **Real.** Photo upload, Claude's draft from the photo, Safety, seller's own price, published with the photo | Yes (opening beat) |
| 8 | See Safety step in | **Real.** The word list and Claude Haiku; Publish is disabled | Not in the 3 minutes; a [Q&A extra](#e-judge-qa-where-the-answers-are) |

## Setup

Two screens side by side, each at 390 px wide (iPhone 14 Pro size), each signed in as a different student:

- **Option 1, one laptop:** two browser windows on https://studioloop-rouge.vercel.app. Thet in his normal Chrome profile, Ye in a second Chrome profile or in Safari. Each window in device mode at 390 × 844, zoom 100%. Two windows of the same Chrome profile share one sign-in, so this doesn't work.
- **Option 2, two phones** under a document camera, each signed in on its own phone.

Left screen: **Thet (buyer)**. Right screen: **Ye (seller)**. Keep that order on every rehearsal.

## A. The 3-minute script

Prices below are an example: Ye lists at **$20**, Thet offers **$15**, Loopy suggests a **$18** counter (halfway, rounded up). Use your own numbers; the offer must be below the asking price, or there is no Counter to show.

| Time | BUYER screen (Thet) | SELLER screen (Ye) | Presenter says |
|---|---|---|---|
| 0:00 | Discover, signed in | Studio, signed in | "Two real BMCC students, both signed in with a code sent to their CUNY email. Ye sells, Thet buys." |
| 0:10 | (waits) | **Post with Loopy** → picks the kind (Used item, Textbook or DIY Product) → taps the first photo slot and picks her photo → **Let Loopy draft it** | "Ye takes one photo. Loopy reads it and drafts the listing." |
| 0:20 | | Drafting: "Reading your photos", "Checking the rules (Safety)", then the review screen | "Claude writes the title and description from the photo; Safety checks the text." |
| 0:35 | | Review: reads the title and description, sees "Safety checks passed", types her own price in the price field → **Publish to Discover** → "Live in Discover." | "Loopy suggests a fair range, but Ye sets the price. Publishing runs Safety again on the server." |
| 0:50 | Clicks into his window: Discover shows Ye's item with her photo (within 15 s while Discover is open, at once when the window gets focus) → taps it: item page with "CUNY verified" and "BMCC · New seller" | | "There's Ye's item on Thet's Discover, no refresh: her real photo, a verified CUNY email, a new seller." |
| 1:05 | **Get it with Loopy**: the label reads "Loopy drafted this" once Claude's draft is in, with a line under it (like "Found 2 shared times") → taps − to $15 | | "Thet wants to offer less than the asking price." |
| 1:15 | The message goes back to the app's starter text ("Starter message — edit it") and, a few seconds later, Claude's draft at $15 replaces it, labelled "Loopy drafted this" again → picks a meetup time → **Approve & send** → "Sent to Ye. Approved by you." | | "Loopy redrafts for the new offer, with tools: the price and the meetup time come from code, not from the model. Nothing is sent until Thet approves." |
| 1:40 | | **View in your Studio** (the Posted screen has no tab bar) → **Loopy** tab → "Needs your OK": "Thet offered $15 for your …", "Suggested: “…”" → **Review reply** | "No notifications yet: Ye opens Loopy, which checks for new deals." |
| 1:50 | | The pill reads "Suggested reply". Picks **Counter** (Loopy prefills $18; the note says "Fair range $lo–$hi. Loopy suggests $18."), edits the message if she likes → **Approve & send** → "Sent to Thet. Approved by you." | "Ye counters. Loopy suggests a number and a reply, and she approves it." |
| 2:05 | Clicks into his window: the card "Ye … countered $18" appears (at once on focus, else within 15 s) → **Review offer** → **Accept $18** → "Accepted $18. Loopy booked the meetup." → **Confirm meetup** → the meetup ticket: "You’re meeting Ye." | | "Thet accepts. The meetup is a time they're both free, at a BMCC spot." |
| 2:25 | Ticket: the date, time and place → **We handed it off** → 5 stars → **Submit rating** | Taps **Loopy**: her row's pill reads Meetup, then "Done ★5" | "They meet on campus, pay in person, and Thet rates Ye. The deal is closed." |
| 2:45 | | Taps **Studio** → **Sold** tab: the item, "sold" 1, "earned" $18, her ★ rating | "And Ye's Studio counts the sale at the agreed price, without a refresh." |
| 3:00 | | | End. |

Notes for the script:

- **The label tells the truth.** "Loopy drafted this" (with the sparkle) appears only while Claude's draft is in the box; once Thet edits it, "Loopy drafted · you edited"; the app's own template reads "Starter message — edit it". So say "Loopy drafted" only when the label says so. If Claude doesn't answer, send the starter message and say "the app's starter message".
- **Changing the offer redrafts.** Loopy is asked again 0.6 s after the offer stops changing, one request at a time, and only the draft for the latest offer is shown. Claude takes a few seconds. If Thet has typed in the message, Loopy leaves his words alone.
- **No reloads.** While Discover is open it reloads its listings every 15 s. On every screen the app checks your deals (every 15 s on Discover, Studio, Loopy, a deal or the ticket), and a deal that changes stage reloads Discover and Studio, which is how the sale reaches Ye's Studio. Opening a screen loads what it shows, and clicking into a window (it gets focus) or switching back to its tab reloads everything at once: that's the presenter's move when a screen should update now.
- **Seller's suggestions are the app's, not Claude's.** Ye's card says "Suggested: “…”" and her pill "Suggested reply": those drafts come from code (`sellerDraft`), so don't call them Claude's.
- **The meetup is never today.** Times start tomorrow (Mon–Fri, 10 AM–3 PM). Ye enters the code from Thet's ticket on her phone (Confirm handoff), then Thet taps "We handed it off" and rates; if the item is in the room, hand it over for real.
- **Running long?** Don't stop on the item page at 0:50: tap the card and go straight to Get it with Loopy.

Things on screen **not to read aloud or claim**, because v0.4.1 doesn't do them (the text is the prototype's and the UI is frozen):

- "Use your own photos: Safety checks them online." (Add photos): nothing checks photos online.
- "Pricing from similar CUNY sales" (drafting step): the range comes from real listings only when there are at least three comparable ones; until then it is Claude's estimate.
- "Loopy tells you when someone wants it." (Posted) and "Loopy reminds you 1 hour before." (ticket): there are no notifications.
- "daytime, staffed" (accepted card): not checked by anything.
- "They got it too." (toast after Confirm meetup): Ye sees it when her Loopy refreshes, not as a notification.

## B. Pre-demo checklist

### The night before

- [ ] **Both accounts signed in, in the right window.** Thet on the left, Ye on the right. Sign in with the emailed code now, not on stage (codes can take a minute to arrive).
- [ ] **"About this demo" dismissed** on both windows. It opens by itself once per account per browser; closing it is remembered.
- [ ] **Free times overlap.** Both students share at least one weekday hour between 10 AM and 3 PM (Studio → Settings → free times). The buy sheet offers at most two shared times, dated from tomorrow on. With no overlap the sheet says "You and Ye share no free hours yet." and Send is disabled.
- [ ] **Thet's interests** include "Used items" (or "Textbooks" for a book) if you want Ye's card to show "For you". DIY listings never get the badge.
- [ ] **Ye's demo item is NOT posted.** Posting is part of the demo. Its photo is saved where the file picker opens (laptop) or in the camera roll (phone).
- [ ] **One backup item is live**, posted by Ye with a photo, in case the live post is held or fails. Thet must have no deal on it.
- [ ] **No open deals left from rehearsal** on either account (Loopy shows none, or only Done / Cancelled ones), and Ye's Studio is clean. See [F. Reset](#f-reset-after-a-rehearsal).
- [ ] **What else is on Discover.** Production shows every real student's live listing. Look at Thet's Discover once and make sure nothing there is a surprise.
- [ ] **AI limits.** Per account: 6 listing drafts a minute and 30 a day, 60 Loopy drafts a day. Each rehearsal uses one of each, so a few rehearsals are fine; twenty are not.
- [ ] **Backup recording.** Screen-record one full rehearsal (both windows, 3 minutes) and keep it on the laptop's desktop.

### 10 minutes before

- [ ] Both windows on https://studioloop-rouge.vercel.app at 390 px, zoom 100%, side by side.
- [ ] Network: venue Wi-Fi works (open both windows and reload); a phone hotspot is ready as backup.
- [ ] Thet on **Discover**, Ye on **Studio**. Reload both once.
- [ ] Do Not Disturb on; close other tabs, chat apps and password-manager popups.
- [ ] The backup video is one click away.

## C. Known limits, and what to say

| Limit | What to say |
|---|---|
| **No push or email notifications, and no live push.** The app polls: the other side's move shows within 15 s on Discover, Studio, Loopy, a deal or the ticket (within a minute on other screens), and at once when a screen opens or the window gets focus. | "No notifications yet: the app checks every 15 seconds, and right away when you come back to it." |
| **No bookstore or library prices.** With the demo sellers off, Loopy uses real StudioLoop data only: other students' copies and past StudioLoop sales. | "We only show prices we can stand behind: real StudioLoop listings and sales." |
| **Payment happens in person.** Cash or Zelle at the meetup; nothing is paid in the app. | "StudioLoop sets up the meetup on campus; they pay in person." |
| **The fair range is Claude's estimate until there are three comparable listings.** | "As the market grows, the range comes from real listings." |
| **No moderator screen.** A listing Safety holds waits until an admin approves or removes it with `npm run moderate`; the seller isn't told. | "A person decides on every listing Safety isn't sure about." |

"About this demo" (Studio → Settings → About this demo) lists everything still simulated; with the switch off it shows the real-only list.

## D. Failure plan

| Step | What can go wrong | What you see | What to do |
|---|---|---|---|
| Publish (0:35) | The photo didn't upload | Toast "Your photo didn’t upload. Add it again." and back to Add photos | Pick the photo again, then Let Loopy draft it and publish |
| Draft (0:20) | Claude times out or fails (12 s limit) | Review screen with a blank title and description, and "Loopy couldn’t draft this one. Write the title and description yourself." | Ye types a short title and one line of description. Say: "When Claude can't answer, the app says so and Ye writes it." Publish needs a title. |
| Publish (0:35) | Safety holds the listing | "Sent to Safety review. It goes live once approved." | Switch to the **backup item**: Thet opens it instead. Say: "Safety held it; nothing questionable goes public unchecked." |
| Publish (0:35) | A banned word in the text | "Safety: not allowed" and Publish disabled | Edit the word out. |
| Discover (0:50) | Ye's item isn't there | Discover without it | Click into Thet's window again or wait 15 s; if still missing, reload once, then use the backup item. |
| Offer (1:15) | Claude's draft doesn't come within ~20 s | "Starter message — edit it" and the template | Say "the app's starter message", edit it if you like, Approve & send. |
| Offer (1:15) | Safety holds the message | Toast "Loopy held this message: it breaks the Safety rules." | The offer still goes through without the message. Carry on. |
| Offer (1:40) | The offer wasn't stored (item just reserved, an open offer already exists, or the server unreachable after a retry) | Thet: "Couldn’t save. Try again." and back to the item page with "Get it with Loopy" | Send it again. If Ye's Loopy still shows nothing, tap Studio, then Loopy. |
| Any deal step | The server refused or couldn't save (it retries once by itself) | "Couldn’t save. Try again." | The app reloads the deal and shows the stage the database holds. Repeat the step if it didn't happen; reload the window if the screen looks stuck. |
| Meetup (1:15) | No shared free time | "You and Ye share no free hours yet." | Edit my free times → add a shared hour → Save → back to the item. Fix this in the checklist so it never happens live. |
| Anything | Network down, site down, or more than one failure | | Play the **backup recording** and narrate it with the same lines. |

## E. Judge Q&A: where the answers are

| Beat | Likely question | Answer in |
|---|---|---|
| Sign-in | "How do you know they're CUNY students?" | [QA-PREP](QA-PREP.md) #6; [TECHNICAL: Sign-in with an emailed code](TECHNICAL.md#sign-in-with-an-emailed-code) |
| Post | "What stops someone posting something banned, or injecting the prompt?" | QA-PREP #4, #11; [TECHNICAL §6](TECHNICAL.md#6-safety-in-layers) |
| Post | "What if Claude is down?" | QA-PREP #8; [TECHNICAL §4](TECHNICAL.md#4-the-ai-routes-and-their-guard) |
| Post | "Why Haiku for Safety, Opus for drafts?" | QA-PREP #9 |
| Offer | "Are Loopy's prices and times hallucinated?" | QA-PREP #7; [TECHNICAL §5](TECHNICAL.md#5-loopys-agent-tool-loop) |
| Offer | "Who sees my free times?" | QA-PREP #5 |
| Counter / accept | "Can a user skip steps or fake a sale?" | QA-PREP #1, #3; [TECHNICAL: Deals](TECHNICAL.md#deals-every-step-checked-by-the-database) |
| Rating | "Can someone forge a rating?" | QA-PREP #3 |
| Sold | "What's real and what's simulated?" | QA-PREP #13; [TECHNICAL §7](TECHNICAL.md#7-real-and-simulated) |
| Any | "What about your API bill?" | QA-PREP #10 |
| Any | "How do you test it?" | QA-PREP #12; [TECHNICAL §8](TECHNICAL.md#8-tests) |
| Any | "What's next / what breaks at scale?" | QA-PREP #15; [TECHNICAL §9](TECHNICAL.md#9-known-gaps) |
| Extra | "Show Safety" | On a new post's review screen, type "vape" into the title: "Safety: not allowed" and Publish is disabled. Don't publish; tap back. |

## F. Reset after a rehearsal

Each full rehearsal leaves a **sold** listing, a finished deal and a 5-star rating of Ye on production. Those change what the next run shows ("sold", "earned", Ye's rating, "New seller"), so clean up before the real demo.

**In the app (no approval needed, it's what any student can do):**

1. Any deal not yet booked (Waiting, Counter, Accepted): open it → **Cancel this deal**.
2. Any booked deal (Meetup): a booked deal can't be cancelled. Finish it: Thet opens the ticket → We handed it off → rate.
3. A live rehearsal listing nobody bought: Ye → Studio → the listing → Pause (or leave it as the backup item).

**On production (each deletion needs Thet's OK first; this document never runs them):**

1. Preview what the two accounts own (read only). Run in the Supabase SQL editor of the production project, with the two CUNY emails filled in there, never committed:
   ```sql
   -- Read only. Replace the two emails in the editor; don't save them in the repo.
   with demo as (
     select id, display_name from public.profiles
     where cuny_email in ('<ye-email>', '<thet-email>')
   )
   select 'listing' as what, l.id, l.title, l.status::text as state, l.created_at
     from public.listings l join demo on demo.id = l.seller_id
   union all
   select 'deal', d.id::text, l.title, d.stage || coalesce(' / ' || d.ended, ''), d.created_at
     from public.deals d join public.listings l on l.id = d.listing_id
     where d.buyer_id in (select id from demo) or d.seller_id in (select id from demo)
   union all
   select 'rating', r.id::text, r.stars::text || ' stars', '', r.created_at
     from public.ratings r where r.ratee_id in (select id from demo)
   order by created_at;
   ```
2. Note the rehearsal listing ids and their photo paths:
   ```sql
   select listing_id, path from public.listing_photos where listing_id in ('<rehearsal listing ids>');
   ```
3. With Thet's OK: delete the rehearsal listings. Their deals, messages, ratings and photo rows go with them (foreign keys `on delete cascade`):
   ```sql
   delete from public.listings where id in ('<rehearsal listing ids>');
   ```
4. With the same OK: delete those photo files in Storage → `listing-photos` (files don't cascade).
5. Keep the backup item. Check the preview query again: only the backup item should be left, with no open deals.

## Not in this demo

These are in the prototype or on screen but aren't real in v0.4.1, so the demo never shows or claims them:

- **The "photos found online" check.** Nothing checks photos online (Add photos still says it; don't repeat it).
- **The "Cheapest way" ladder** (library reserve, classmate copy, bookstore) and every bookstore or library price ("under the bookstore").
- **The scam card, the off-campus card, Report and block.** They belong to the sample deal; reports reach nobody yet.
- **Custom orders and Maya's quote.** Sample people only.
- **Following a real maker.** The Follow button exists only on Maya's sample item, so "New from makers you follow" can't show Ye.
- **A real seller's maker Studio page.** Only Maya's sample Studio exists.
- **Notifications**, "Loopy is watching" alerts, meetup reminders.
- **Rescheduling** ("Can’t make it? Ask Loopy to reschedule" changes only the label).
- **Views and saves** on listings (always 0).
- **A moderator screen.** Held listings are approved or removed with `npm run moderate` (an admin tool), and the seller isn't told the outcome.
- **The seller rating the buyer.** Only buyers rate, as in the prototype.

## Appendix: every claim and the code behind it

Functions are named rather than line numbers, so this stays true as the files change. All paths are as of v0.4.1.

| Claim | Where it is implemented |
|---|---|
| Sign-in is a 6-digit code emailed to a CUNY address; no passwords | `sendCode`, `checkCode` in `src/lib/actions.ts`; `requestCode`, `verifyCode` in `src/lib/api.ts`; `src/lib/account.ts` |
| "CUNY verified" only for a seller with a verified email | `it.verified` in `src/lib/view.ts`; `isVerifiedSeller` in `src/lib/api.ts`; `email_verified` in `supabase/migrations/20261205230000_email_verified.sql` |
| "New seller" for a real seller with no ratings | `sellerMeta` in `src/lib/algo/rows.ts` |
| Demo sellers hidden by a database row, no deploy | `demoSellersOn` in `src/lib/api.ts`; `supabase/migrations/20261205220000_follows_demo_switch.sql`, `20261207000000_demo_switch_profiles.sql` |
| The photo uploads to private storage and shows on the listing | `pickPostPhoto`, `photoFor` in `src/lib/api.ts`; `tileStyle` in `src/lib/algo/photos.ts`; `supabase/migrations/20261205070200_storage.sql` |
| Claude drafts the listing from the photo; on failure, a blank draft and "Loopy couldn’t draft this one…" | `runDraft` in `src/lib/actions.ts`; `requestDraft`, `getDraft`, `NO_DRAFT_WHY` in `src/lib/api.ts`; `src/server/ai/draft.ts`; `src/app/api/draft/route.ts` |
| Drafting step reads "Checking the rules (Safety)" with the switch off | `draftSteps` in `src/lib/view.ts` |
| Safety checks the text while typing, and again on Publish | `listingFlag` in `src/lib/api.ts`; `src/server/ai/safety.ts`; `src/server/listings.ts` |
| A listing Safety holds stays out of Discover; Posted says "Sent to Safety review…" | `src/server/listings.ts`; `listingHeld` in `src/lib/api.ts`; `postedHeading` in `src/lib/view.ts`; `supabase/migrations/20261205130000_listing_review.sql` |
| The seller sets the price ($1–$500); the fair range is only advice | `setPrice`, `dPriceNote` in `src/lib/view.ts`; `stepPrice`, `priceNote` in `src/lib/algo/price.ts` |
| The fair range comes from 3+ comparable real listings, else Claude's estimate | `priceRange`, `MIN_COMPS` in `src/lib/algo/priceRange.ts`; `src/server/pricing.ts` |
| Publish needs a title and an uploaded photo | `titleMissing`, `publish` in `src/lib/view.ts`; `hasPostPhoto`, `NO_PHOTO_TOAST` in `src/lib/api.ts` |
| Discover and Studio reload by themselves: Discover every 15 s while open, both when a deal changes stage, when their screen opens and when the window gets focus; one load at a time | `refreshPlan`, `pollMs` in `src/lib/refresh.ts`; the refresh effect in `src/app/App.tsx`; `oneAtATime`, `loadListings`, `loadStudio` in `src/lib/api.ts` |
| The buy sheet opens at the asking price | `suggested_offer` in `src/server/listings.ts`; `offer` in `rowToItem`, `src/lib/algo/rows.ts` |
| No Counter when the offer meets the asking price | `suggestCounter` in `src/lib/algo/dealFlow.ts`; `replyOpts` in `src/lib/view.ts` |
| Changing the offer redrafts after 0.6 s, one request at a time, latest offer wins; the buyer's own words are kept | `createRedrafter`, `onOfferChange`, `mayShowDraft` in `src/lib/loopyRedraft.ts`; the buy-sheet effects in `src/app/App.tsx`; `loopyDraft` (cached per listing and offer) in `src/lib/api.ts` |
| "Loopy drafted this" only for Claude's draft; "Loopy drafted · you edited" after an edit; "Starter message — edit it" for the template; the seller's "Suggested reply" | `draftedLabel`, `draftedAi`, `draftLabel` in `src/lib/view.ts`; `src/lib/honesty.view.test.ts` |
| Loopy drafts with tools; prices and slots come from code | `src/server/ai/loopy.ts` (`LOOPY_SYSTEM_REAL_ONLY`); `checkDraft` in `src/server/ai/loopyTools.ts` |
| The line under "Loopy drafted this" is built from tool results, only for Claude's draft | `toolNote` in `src/server/ai/loopyTools.ts`; `loopyNote` in `src/lib/api.ts` |
| Real-only `cheapest_path`: other students' copies and past StudioLoop sales only | `realCheapestPath` in `src/lib/algo/bookMatch.ts`; `realBookData` in `src/server/ai/loopy.ts` |
| Meetup times are both students' shared free hours, at BMCC spots, from tomorrow, at most two | `loadSlots`, `getSlots` in `src/lib/api.ts`; `src/app/api/slots/route.ts`; `src/server/meetup.ts`; `overlapSlots`, `weekDates` in `src/lib/algo/slots.ts` |
| Nothing is sent until Approve & send; Safety checks the offer's message | `sendBuy` in `src/lib/view.ts`; `sendOffer` in `src/lib/api.ts`; `src/server/deals.ts` |
| A held message: the toast, and the offer goes through without it | `HELD_TOAST` in `src/lib/api.ts`; `held` in `src/server/deals.ts` |
| An offer the server didn't store leaves the screen with "Couldn’t save. Try again." | `dropFailedOffer`, `sendOffer` in `src/lib/api.ts` |
| Deals refresh every 15 s on Discover, Studio, Loopy, a deal or the ticket, 60 s elsewhere, at once when Loopy, a deal or the ticket opens and when the window gets focus; a deal that changes stage reloads Discover and Studio | `refreshPlan`, `pollMs` in `src/lib/refresh.ts`; `refreshDeals` in `src/lib/api.ts` |
| A failed deal step shows "Couldn’t save. Try again." after one retry, then reloads the deals | `dealAction`, `postWithRetry`, `FOLLOW_FAILED_TOAST` in `src/lib/api.ts` |
| The seller sees the offer in "Needs your OK" with Loopy's draft | `okList`, `replyDraft` in `src/lib/view.ts`; `getSellerDeals`, `loadDeals` in `src/lib/api.ts` |
| Loopy's counter is halfway, rounded up, between the offer and the asking price, and bounded by them | `suggestCounter`, `validCounter`, `sellerDraft` in `src/lib/algo/dealFlow.ts` |
| The seller's reply goes through Safety and a database-checked step | `sellerSend` in `src/lib/view.ts`; `sellerReply`, `dealAction` in `src/lib/api.ts`; `src/server/dealActions.ts`; `public.deal_step()`, `private.deal_guard()` in `supabase/migrations/20261208000000_deal_flow.sql` |
| Accept the counter, confirm the meetup, rate | `acceptCounter`, `confirmMeet`, `submitRate` in `src/lib/view.ts`; `setDeal` in `src/lib/actions.ts`; `saveDeal` in `src/lib/api.ts` |
| Booking reserves the item and cancels other offers; the rating marks it sold | `deal_step` and the listing triggers in `supabase/migrations/20261208000000_deal_flow.sql` |
| The rating is written by the server, not the browser | `public.deal_step()` (`'rate'`); `supabase/migrations/20261205200000_server_only_ratings_usage.sql` |
| No date check on "We handed it off" | `public.deal_step()` and `private.deal_guard()` in `supabase/migrations/20261208000000_deal_flow.sql` (no `meet_on` condition) |
| A booked deal can't be cancelled | `canCancel` in `src/lib/algo/dealFlow.ts`; `private.deal_guard()` |
| One open offer per buyer per listing; none on a reserved or sold item | Unique index `deals_one_open_per_buyer` and `private.deal_guard()` in `supabase/migrations/20261208000000_deal_flow.sql`; `src/server/deals.ts` |
| Seller row pills: Offer, Replied, Meetup, Done ★n | `sellerStatus` in `src/lib/algo/dealFlow.ts` |
| Studio shows the sale without a reload; Sold tab, sold count, earned at the agreed price, average rating | `loadStudio`, `savedStatus` in `src/lib/api.ts`; `mgOf`, `dealPrice` in `src/lib/view.ts`; `studioStats`, `rowToStudioWork`, `averageRating` in `src/lib/algo/studio.ts` |
| The ticket names the real seller after the booking takes the listing out of Discover | `dealListings` kept by `fetchListings` in `src/lib/api.ts`; `tk` in `src/lib/view.ts` |
| The handoff code: only the buyer reads it, the seller enters it (5 tries), no rating before it | `public.deal_codes`, `deal_step('handoff')` and `private.deal_guard()` in `supabase/migrations/20261209000000_handoff_code.sql`; `sendHandoffCode` in `src/lib/api.ts`; `test/live/dealFlow.test.ts` |
| Questions reach the seller after Safety; held ones only their sender sees; seller replies in Loopy | `public.questions`, `public.question_messages` in `supabase/migrations/20261210000000_questions.sql`; `postQuestion` in `src/server/questions.ts`; `askSeller`, `sendQuestionMessage` in `src/lib/api.ts`; `test/live/questions.test.ts` |
| Share copies a real link to a public, read-only portfolio page; Stop sharing turns it off | `portfolio_slug` in `supabase/migrations/20261211000000_portfolio_link.sql`; `portfolioLink`, `loadPortfolio` in `src/server/portfolio.ts`; `src/app/m/[slug]/page.tsx`; `test/live/portfolio.test.ts` |
| A held listing is approved or removed by a person, with Safety's reason logged | `public.listing_reviews` in `supabase/migrations/20261212000000_listing_reviews.sql`; the log write in `src/server/listings.ts`; `scripts/moderate.mts`; `test/live/moderate.test.ts` |
| "About this demo" opens once per account and lists the simulated parts | `src/app/AboutDemo.tsx`; `shouldShowDemoNote`, `demoNoteItems` in `src/lib/demoNote.ts` |
| AI rate limits per account | `LIMITS` in `src/server/ai/guard.ts` |
| Deadlines: draft 12 s, Loopy 20 s | `DEADLINE_MS` in `src/server/ai/guard.ts` |
| "For you" ranks by tags; a new listing's tags come from its kind | `fy` in `src/lib/view.ts`; `KIND_TAGS` in `src/server/listings.ts` |
| Follow exists only on Maya's sample item | `it.isDiy` in `src/lib/view.ts`; `src/screens/ItemDetail.tsx` |
| Deleting a listing removes its deals, messages, ratings and photo rows; Storage files stay | `on delete cascade` in `supabase/migrations/20261205070000_schema.sql` |
