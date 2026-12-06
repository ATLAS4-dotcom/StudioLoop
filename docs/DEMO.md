# StudioLoop: the live two-screen demo (v0.4.0)

This is the script for showing StudioLoop v0.4.0 live, on production (https://studioloop-rouge.vercel.app), with two real BMCC students trading one real item in about three minutes. It is written for the people presenting it. Every claim the presenter makes is backed by code, listed in the [appendix](#appendix-every-claim-and-the-code-behind-it). Anything the app doesn't really do is left out and listed under [Not in this demo](#not-in-this-demo).

- **Seller: Ye Hpone Aung (Ye).** Posts an item with Loopy, counters the offer, ends with the item sold in her Studio.
- **Buyer: Thet Oo Maung (Thet).** Finds the item, offers with Loopy, accepts the counter, books the meetup, rates Ye.
- **Presenter:** whoever talks. Either Thet or Ye, or a third teammate.
- **Data:** real accounts, a real item, real photos, and the demo sellers switched off (`show_demo_sellers = false`), so there is no sample data on screen.

## Where this comes from

The approved prototype (`design/Final-P0.dc.html`) is a **one-phone** demo: its panel reads "StudioLoop · Final P0 · one phone" and offers eight journeys (`GUIDE`), all played by one student, Jasmine, against scripted sellers. There is no two-phone script in the prototype or the repo. This demo replays those journeys with two real students instead of scripted ones:

| # | Final P0 journey | v0.4.0 | In this demo |
|---|---|---|---|
| 1 | Sign up and get verified | **Changed.** A real 6-digit code emailed to a CUNY address; no passwords, no "From Mail" | Done before the demo; mentioned in one line |
| 2 | Find BIO 210 the cheapest way (library, classmate, bookstore) | **Changed.** With the demo sellers off there is no "Cheapest way" ladder; Loopy compares real StudioLoop copies only | Cut (the ladder). See [Not in this demo](#not-in-this-demo) |
| 3 | Get it with Loopy: approve an offer | **Real.** Claude drafts the message with tools; meetup times from both students' free times; Safety checks it on send | Yes |
| 4 | Handle a counter-offer | **Changed.** The seller is a real student who answers in Loopy (Accept / Counter / Decline), not a scripted reply | Yes |
| 5 | Confirm the meetup, hand off, rate | **Real**, except the handoff code (a fixed number nobody can enter yet) | Yes, without the scam card, the off-campus card, Report and reschedule |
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
| 0:50 | **Reloads the page** → Discover shows Ye's item with her photo → taps it: item page with "CUNY verified" and "BMCC · New seller" | | "Thet refreshes. There's Ye's item with her real photo, from a verified CUNY email, a new seller." |
| 1:05 | **Get it with Loopy** → taps − to $15 → **Cancel** → **Get it with Loopy** again | | "Thet wants to offer less than the asking price." |
| 1:15 | Waits for the line under "Loopy drafted this" (like "Compared 3 listings · found 2 shared times") → picks a meetup time → **Approve & send** → "Sent to Ye. Approved by you." | | "Loopy drafted the message with tools: the price and the meetup time come from code, not from the model. Nothing is sent until Thet approves." |
| 1:40 | | Taps the **Loopy** tab (from the Posted screen) → "Needs your OK": "Thet offered $15 for your …" → **Review reply** | "No notifications yet: Ye opens Loopy, which checks for new deals." |
| 1:50 | | Picks **Counter** (Loopy prefills $18; the note says "Fair range $lo–$hi. Loopy suggests $18."), edits the message if she likes → **Approve & send** → "Sent to Thet. Approved by you." | "Ye counters. Loopy suggests a number and drafts the reply, and she approves it." |
| 2:05 | Still on Loopy: the card "Ye … countered $18" appears (to force it now, tap **Discover**, then **Loopy**) → **Review offer** → **Accept $18** → "Accepted $18. Loopy booked the meetup." → **Confirm meetup** → the meetup ticket | | "Thet accepts. The meetup is a time they're both free, at a BMCC spot." |
| 2:25 | Ticket: the date, time and place → **We handed it off** → 5 stars → **Submit rating** | Taps **Studio**, then **Loopy**: her row's pill reads Meetup, then "Done ★5" | "They meet on campus, pay in person, and Thet rates Ye. The deal is closed." |
| 2:45 | | **Reloads the page** → Studio → **Sold** tab: the item, "sold" 1, "earned" $18, her ★ rating | "And Ye's Studio counts the sale at the agreed price." |
| 3:00 | | | End. |

Notes for the script:

- **Say "Loopy drafted" only when the line under "Loopy drafted this" is showing.** The label itself is fixed text on every buy sheet; the line under it appears only when Claude wrote the message (`loopyNote`, `toolNote`). Without it, the message is the app's template: say "Loopy's template" and send it anyway.
- **Why Cancel and reopen at 1:05:** the buy sheet opens at the asking price, and changing the offer puts an untouched Loopy draft back to the template. Reopening the sheet at the new offer asks Loopy again. If you rehearse and this feels slow, the alternative is to send the template at $15 and say "Loopy's template".
- **The two reloads (0:50 and 2:45) are needed in v0.4.0.** Discover and Studio load when the page loads; only Loopy refreshes by itself.
- **How to make Loopy check right now:** open the Loopy tab *from Discover or Studio*. Moving between Loopy, a deal and the ticket doesn't trigger a check; there, the next one comes within 15 s.
- **The meetup is never today.** Times start tomorrow (Mon–Fri, 10 AM–3 PM). Thet tapping "We handed it off" on stage stands in for the real handoff; if the item is in the room, hand it over for real.
- **Running long?** Don't stop on the item page at 0:50: tap the card and go straight to Get it with Loopy.

Things on screen **not to read aloud or claim**, because v0.4.0 doesn't do them (the text is the prototype's and the UI is frozen):

- "Use your own photos: Safety checks them online." (Add photos): nothing checks photos online.
- "Pricing from similar CUNY sales" (drafting step): the range comes from real listings only when there are at least three comparable ones; until then it is Claude's estimate.
- "Loopy tells you when someone wants it." (Posted) and "Loopy reminds you 1 hour before." (ticket): there are no notifications.
- "Ye enters this code to confirm the handoff. Safety logs it…" (ticket): nobody can enter the code yet.
- "daytime, staffed" (accepted card): not checked by anything.
- "They got it too." (toast after Confirm meetup): Ye sees it when her Loopy refreshes, not as a notification.

## B. Pre-demo checklist

### The night before

- [ ] **Demo switch off on production.** Check it (read only):
  ```sql
  select show_demo_sellers from public.app_settings where id = 1;
  ```
  If it says `true`, turning it off is a production change: only with Thet's OK, then `update public.app_settings set show_demo_sellers = false where id = 1;`. It takes effect on the next page load; no deploy.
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
| **No push or email notifications.** The other side's move shows in Loopy within 15 s while Loopy, a deal or the ticket is open (within a minute on other tabs), and at once when you open Loopy from Discover or Studio. | "No notifications yet: Loopy checks for new deals every 15 seconds while it's open, and right away when you open it." |
| **Discover and Studio don't refresh by themselves in v0.4.0.** | "Thet refreshes to see the new listing." (No excuse needed.) |
| **The handoff code can't be entered yet.** The ticket shows a fixed code; the deal finishes when the buyer confirms the handoff and rates. | "The code is the next step; today the buyer confirms the handoff." |
| **No bookstore or library prices.** With the demo sellers off, Loopy uses real StudioLoop data only: other students' copies and past StudioLoop sales. | "We only show prices we can stand behind: real StudioLoop listings and sales." |
| **Payment happens in person.** Cash or Zelle at the meetup; nothing is paid in the app. | "StudioLoop sets up the meetup on campus; they pay in person." |
| **The fair range is Claude's estimate until there are three comparable listings.** | "As the market grows, the range comes from real listings." |
| **No moderator yet.** A listing Safety holds stays in review. | "Held listings wait for a moderator screen, which is next." |

"About this demo" (Studio → Settings → About this demo) lists everything still simulated; with the switch off it shows the real-only list.

## D. Failure plan

| Step | What can go wrong | What you see | What to do |
|---|---|---|---|
| Publish (0:35) | The photo didn't upload | Toast "Your photo didn’t upload. Add it again." and back to Add photos | Pick the photo again, then Let Loopy draft it and publish |
| Draft (0:20) | Claude times out or fails (12 s limit) | Review screen with a blank title and description, and "Loopy couldn’t draft this one. Write the title and description yourself." | Ye types a short title and one line of description. Say: "When Claude can't answer, the app says so and Ye writes it." Publish needs a title. |
| Publish (0:35) | Safety holds the listing | "Sent to Safety review. It goes live once approved." | Switch to the **backup item**: Thet reloads and opens it instead. Say: "Safety held it; nothing questionable goes public unchecked." |
| Publish (0:35) | A banned word in the text | "Safety: not allowed" and Publish disabled | Edit the word out. |
| Discover (0:50) | Ye's item isn't there | Discover without it | Reload once more; if still missing, use the backup item. |
| Offer (1:15) | No line under "Loopy drafted this" after ~20 s | The template message | Say "Loopy's template", edit it if you like, Approve & send. |
| Offer (1:15) | Safety holds the message | Toast "Loopy held this message: it breaks the Safety rules." | The offer still goes through without the message. Carry on. |
| Offer (1:40) | Ye's Loopy shows no offer | No "Needs your OK" card after opening Loopy | Tap Studio, then Loopy, once more. Then Thet reloads: if his deal is gone, the offer wasn't stored (v0.4.0 keeps showing "Waiting" when the send fails). Send it again. |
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
| Offer | "Are Loopy's prices and times hallucinated?" | QA-PREP #7 (see the flag below); [TECHNICAL §5](TECHNICAL.md#5-loopys-agent-tool-loop) |
| Offer | "Who sees my free times?" | QA-PREP #5 |
| Counter / accept | "Can a user skip steps or fake a sale?" | QA-PREP #1, #3; [TECHNICAL: Deals](TECHNICAL.md#deals-every-step-checked-by-the-database) |
| Rating | "Can someone forge a rating?" | QA-PREP #3 |
| Sold | "What's real and what's simulated?" | [TECHNICAL §7](TECHNICAL.md#7-real-and-simulated) (QA-PREP #13 is outdated, below) |
| Any | "What about your API bill?" | QA-PREP #10 |
| Any | "How do you test it?" | [TECHNICAL §8](TECHNICAL.md#8-tests) (QA-PREP #12 is outdated, below) |
| Any | "What's next / what breaks at scale?" | [TECHNICAL §9](TECHNICAL.md#9-known-gaps) (QA-PREP #15 is outdated, below) |
| Extra | "Show Safety" | On a new post's review screen, type "vape" into the title: "Safety: not allowed" and Publish is disabled. Don't publish; tap back. |

**QA-PREP answers that B2 and real-only mode made outdated.** Don't read these as written; use the source given:

- **#7** lists "library/classmate/bookstore prices" among Loopy's facts. With the demo sellers off, `cheapest_path` uses only real StudioLoop copies and sales, and no bookstore or library number (TECHNICAL §5).
- **#12** says 229 tests and 20 live tests. Now 468 tests in `npm test` and 71 in `npm run test:live` (TECHNICAL §8).
- **#13** says seller replies are simulated and lists sample students and bookstore prices. Since B2, real students answer offers themselves, and with the switch off there are no sample students or bookstore prices on screen (TECHNICAL §7; "About this demo").
- **#15** calls B2 "the next phase" and says "today a deal participant can set any stage". B2 shipped in v0.4.0: the database checks every deal step (`20261208000000_deal_flow.sql`), ratings are written by the server, and seller replies are real.

Also out of date, outside the Q&A: the README's "Try it" ("sellers' replies are scripted, and the other students on Discover are sample data") and the last paragraph of `design/PORT-SPEC.md` §6 ("sellers can't answer offers yet").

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

These are in the prototype or on screen but aren't real in v0.4.0, so the demo never shows or claims them:

- **The "photos found online" check.** Nothing checks photos online (Add photos still says it; don't repeat it).
- **The "Cheapest way" ladder** (library reserve, classmate copy, bookstore) and every bookstore or library price ("under the bookstore").
- **The scam card, the off-campus card, Report and block.** They belong to the sample deal; reports reach nobody yet.
- **Custom orders and Maya's quote.** Sample people only.
- **Following a real maker.** The Follow button exists only on Maya's sample item, so "New from makers you follow" can't show Ye.
- **A real seller's maker Studio page.** Only Maya's sample Studio exists.
- **Questions to sellers.** "Ask Ye a question" sends nothing.
- **Notifications**, "Loopy is watching" alerts, meetup reminders, **Share** links.
- **Entering the handoff code**, and **rescheduling** ("Can’t make it? Ask Loopy to reschedule" changes only the label).
- **Views and saves** on listings (always 0).
- **Moderator approval** of held listings.
- **The seller rating the buyer.** Only buyers rate, as in the prototype.

## Appendix: every claim and the code behind it

Functions are named rather than line numbers, so this stays true as the files change. All paths are as of v0.4.0.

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
| Discover loads on page load (hence the reload) | `loadListings` calls in `src/app/App.tsx` |
| The buy sheet opens at the asking price | `suggested_offer` in `src/server/listings.ts`; `offer` in `rowToItem`, `src/lib/algo/rows.ts` |
| No Counter when the offer meets the asking price | `suggestCounter` in `src/lib/algo/dealFlow.ts`; `replyOpts` in `src/lib/view.ts` |
| Changing the offer reverts an untouched Loopy draft; reopening asks again | The buy-sheet effects in `src/app/App.tsx`; `loopyDraft` (cached per listing and offer) in `src/lib/api.ts` |
| Loopy drafts with tools; prices and slots come from code | `src/server/ai/loopy.ts` (`LOOPY_SYSTEM_REAL_ONLY`); `checkDraft` in `src/server/ai/loopyTools.ts` |
| The line under "Loopy drafted this" is built from tool results, only for Claude's draft | `toolNote` in `src/server/ai/loopyTools.ts`; `loopyNote` in `src/lib/api.ts` |
| Real-only `cheapest_path`: other students' copies and past StudioLoop sales only | `realCheapestPath` in `src/lib/algo/bookMatch.ts`; `realBookData` in `src/server/ai/loopy.ts` |
| Meetup times are both students' shared free hours, at BMCC spots, from tomorrow, at most two | `loadSlots`, `getSlots` in `src/lib/api.ts`; `src/app/api/slots/route.ts`; `src/server/meetup.ts`; `overlapSlots`, `weekDates` in `src/lib/algo/slots.ts` |
| Nothing is sent until Approve & send; Safety checks the offer's message | `sendBuy` in `src/lib/view.ts`; `sendOffer` in `src/lib/api.ts`; `src/server/deals.ts` |
| A held message: the toast, and the offer goes through without it | `HELD_TOAST` in `src/lib/api.ts`; `held` in `src/server/deals.ts` |
| A failed offer keeps showing "Waiting" (v0.4.0) | `sendOffer` in `src/lib/api.ts` |
| Loopy refreshes every 15 s while Loopy, a deal or the ticket is open, 60 s elsewhere, and at once when one of them opens from another tab | The polling effect in `src/app/App.tsx` (its `dealsOpen` dependency); `refreshDeals` in `src/lib/api.ts` |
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
| Studio loads on page load (hence the reload); Sold tab, sold count, earned at the agreed price, average rating | `loadStudio` calls in `src/app/App.tsx`; `loadStudio` in `src/lib/api.ts`; `studioStats`, `rowToStudioWork`, `averageRating` in `src/lib/algo/studio.ts`; `dealPrice` in `src/lib/view.ts` |
| The handoff code is fixed and can't be entered | `src/screens/MeetupTicket.tsx`; "About this demo" in `src/lib/demoNote.ts` |
| "About this demo" opens once per account and lists the simulated parts | `src/app/AboutDemo.tsx`; `shouldShowDemoNote`, `demoNoteItems` in `src/lib/demoNote.ts` |
| AI rate limits per account | `LIMITS` in `src/server/ai/guard.ts` |
| Deadlines: draft 12 s, Loopy 20 s | `DEADLINE_MS` in `src/server/ai/guard.ts` |
| "For you" ranks by tags; a new listing's tags come from its kind | `fy` in `src/lib/view.ts`; `KIND_TAGS` in `src/server/listings.ts` |
| Follow exists only on Maya's sample item | `it.isDiy` in `src/lib/view.ts`; `src/screens/ItemDetail.tsx` |
| Deleting a listing removes its deals, messages, ratings and photo rows; Storage files stay | `on delete cascade` in `supabase/migrations/20261205070000_schema.sql` |
