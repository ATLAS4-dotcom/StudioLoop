# StudioLoop: rules for Claude Code

StudioLoop is a campus marketplace for CUNY students: Discover (find), Loopy (deals + AI helper), Studio (your work). Stack: Next.js App Router + TypeScript, Supabase (Postgres, Auth, Storage), Claude API.

## Source of truth

1. `design/Final-P0.dc.html`: the approved prototype. Every screen, string, class name and behavior comes from here.
2. `design/screens/*.png`: reference screenshots (390 px wide). The port must match them.
3. `design/PORT-SPEC.md`: how the prototype maps to this codebase, and the order of work.

If this file and the prototype disagree, the prototype wins. If something is unclear, ask. Do not guess.

## Current phase: backend (hackathon)

The UI port (slices 0–5) is done and frozen. The UI rules below still apply to every screen, sheet, class and string. Backend work goes only through the seams listed in PORT-SPEC.md §6: `src/lib/api.ts`, `src/lib/sim.ts`, `src/lib/actions.ts`, effects in `src/app/App.tsx`, `src/lib/supabase/`, `src/server/`, `src/app/api/`, `supabase/`, `scripts/`.

Approved exceptions to the frozen UI (nothing else): an invisible file input over each photo slot in `PostPhotos.tsx` (copied from the profile photo input); six lines in `view.ts` (`dType = getDraft(…)`, `bannedHit = listingFlag(…)`, `loopyNote: …`, the `photoSlots` style showing the chosen file cover-fit with a subtle bottom gradient and a white “Photo N” label, placeholder only when no file was chosen, `posts` leaving out listings Safety holds for review, and `postedHeading` with `postedSub`); the Posted screen's heading reads “Sent to Safety review. It goes live once approved.” instead of “Live in Discover.”, and its sub-line is empty (`postedSub`; it read “Loopy tells you when Safety approves it.” until v0.5.1, but nothing notifies the seller), for a held listing only; Studio from real data (`view.ts` studio section, `Studio.tsx` reads `{v.specialty}`, `{v.rating}` and `{v.ratingLabel}`): only your own listings, real listed/sold/earned, your average rating or “–” over “no rating yet”, the specialty from your onboarding interests, the empty, loading and error states driven by the load, and an “In review” tag (`pill p-wait`, via an optional `metaCls` on `ListingCard`) in place of the stock line for a listing Safety holds; the prototype's sample Studio only when no backend is configured; one line under the buy sheet's label in `BuySheet.tsx` (class `meta`, built from Loopy's tool results, only when Claude drafted the message); honest draft labels (v0.4.1): the buy sheet's label reads “Loopy drafted this” only while Claude's draft (source `'claude'`) is in the box, “Loopy drafted · you edited” once the buyer edits it, and “Starter message — edit it” for the app's template (also in the pure demo), with the sparkle only on Claude's draft (`draftedLabel`, `draftedAi` in `view.ts`); the app's own suggestions never say “Loopy drafted”: the seller's pill reads “Suggested reply” (no sparkle), the inbox card's body “Suggested: “…””, the off-campus card's line “Suggested: “I can only meet on campus. The booked spot works for me.””, the ask sheet's label “Suggested question” (no sparkle), and the line under your sent messages “Sent with Loopy · approved by you” (`src/lib/honesty.view.test.ts`); Discover's seller line reads “New seller” for a real seller nobody has rated yet (`sellerMeta`); the shell’s “About this demo” card (T4, it replaced the Demo mode pill: `AboutDemo` with the list rewritten from what the code still simulates, opening by itself once per account after onboarding and remembered per account id in localStorage, and a Settings row “About this demo” with › at the end of the Settings list that opens it); four toasts, “Loopy held this message: it breaks the Safety rules.”, “Safety is reviewing this listing. It goes live once approved.”, “We couldn’t send the code. Try again in a minute.” and “Couldn’t save. Try again.” (`FOLLOW_FAILED_TOAST`: a Follow or Unfollow that failed after one retry, with the button flipped back); failure toasts (B8, issue #4, `isErrorToast()` in `src/lib/toasts.ts`): the held-message, send-failed, no-photo and follow-failed toasts show a light-red circled “!” (`AlertIcon`, `.toast-error` in `shell.css`) in place of the ✓ and use `role="alert"`, same dark toast, size and position; every other toast is unchanged; real sign-in (B1), which is code-only: no password field, “Suggest a strong password”, password rules, Confirm password or match line on Create, and no password field, “Use saved password” or “Forgot password?” on Sign in; “From Mail: 481 029” on Verify only when no backend is configured (`demoCode`); the About you pill reads `{v.collegePill}` (“Verified” for a BMCC student address or with no backend, “CUNY verified” otherwise), and Verify’s “Enrolled at … (CUNY check)” step ticks only for a proved college; the email starts empty when a backend is configured; the `view.ts` handlers `createNext`, `verify`, `resend`, `login`, `signOut` and `goCreate` call the sign-in functions in `api.ts`/`actions.ts`; with a backend only (the pure demo stays the prototype): onboarding starts empty and Next is disabled (`aboutDis`, `whyDis`, `interestsDis`, `freeDis`) until About you has a first name and a major, What brings you a goal, and Interests and Free times a pick (“Skip for now” stays), with a disabled first major option “Choose your major” (`majorPlaceholder`); a white “Sample” badge (`.fy` moved to the tile’s top-right, `ListingCard`’s optional `sample`) on a demo seller’s Discover card, a `pill p-wait` “Sample” in place of “CUNY verified” on a demo seller’s item page (`it.sample`) and next to “Maya L.” on her Studio (`makerSample`); “CUNY verified” on the item page only for a seller with a verified email (`it.verified`), otherwise no pill; “New from makers you follow” lists only followed makers (`follows`) and is hidden when there are none; Discover’s loading skeleton until the first load, and with no listings at all (and no search) a `state glass` card “Nothing here yet.” / “Be the first: post something with Loopy from your Studio.” (`fNone`); Publish and the buy sheet’s Send go to Create for a session without a verified email and finish after Verify (`requireEmail`), with one `meta` line above the email field while it waits (`detourNote`): “Verify your CUNY email to continue. Your draft is saved.” or, for an offer, “Verify your CUNY email to continue. Your offer is saved.” Listing photos (T1, with a backend): a listing's tile on Discover and Studio cards (`ListingCard`'s optional `photo`), the item page and Manage shows its first photo cover-fit (`tileStyle()` in `src/lib/algo/photos.ts`, `photoFor()` in `api.ts`), and keeps its colour and icon only when it has none (sample listings); a slot on Add photos fills only when a file is chosen; Publish without an uploaded photo goes back to Add photos with the toast “Your photo didn’t upload. Add it again.” (`NO_PHOTO_TOAST`). Removing a photo (T2): each slot on Add photos with a chosen file has a ✕ button (`slot-remove` in `shell.css`, `aria-label` “Remove photo N”, a 44px target in the slot's top-right corner, sharing its grid cell) that removes the photo (`removePostPhoto()`); the file input is cleared after each pick so the same file can be chosen again. Seller's price (T3): on the review screen the stepper's output holds a whole-dollar text field (`price-input` in `shell.css`, `aria-label` “Price in dollars”, a dashed underline, width by digit count) and −/+ stop only at $1 and $500 (`stepPrice()`, `PRICE_MAX` in `src/lib/algo/price.ts`), not at the fair range; outside the range one `meta` line under Loopy’s reason reads “Above Loopy’s fair range ($lo–$hi)” or “Below Loopy’s fair range ($lo–$hi)” (`dPriceNote`); an empty or out-of-limits price shows “Enter a whole-dollar price from $1 to $500.” in the danger colour and disables Publish (`dPriceErr`); Manage’s + stops at $500. Real-only mode (Phase 1, v0.3.0; `demoSellersOn()` in `api.ts` reads `app_settings.show_demo_sellers` with Discover’s load, off until read): with a backend, Discover shows its error state (`fErr`, Try again calls `retryListings()`) when its first load fails, instead of the prototype’s ITEMS, and a listing or Manage work that is gone shows blank instead of Andre’s book or the sample hat. Loopy’s inbox shows Leo’s offer, Leo’s and Nia’s rows, Maya’s custom order and quote, and the scam and off-campus messages only while `demoSellersOn()`, so its badge counts only real deals; with a backend it uses the prototype’s own loading, error (Try again calls `retryDeals()`) and “No deals yet” states, driven by the deals load (`getDealsStatus()`), and leaves out a deal whose listing isn’t loaded. Simulated seller replies (`sim.ts`) answer only a demo seller’s Sample listing, in both modes; an offer to a real student stays “Waiting”. Post flow with the demo sellers off: with no Claude draft, the review screen opens with a blank title and description and the line “Loopy couldn’t draft this one. Write the title and description yourself.” (`getDraft()`, `NO_DRAFT_WHY`); the second drafting step reads “Checking the rules (Safety)” and the Safety card’s line reads “✓ Allowed item · ✓ Meetups at BMCC spots only” (`safetyLine` in `PostReview.tsx`), because nothing checks photos online; with a backend, Publish is disabled while the title is blank (`titleMissing`). “About this demo” follows the switch (`demoNoteItems()` in `demoNote.ts`): with the demo sellers off its list drops the lines about Leo’s and Maya’s messages, the sample students, custom orders and the “photos found online” check, and (since B2, when sellers answer real offers and meetup times are real) lists no seller-reply or meetup-time line; neither list mentions the handoff code since v0.5 (the seller enters the buyer's real code). The bookstore prices and library reserves (`LADDER`, `public.books`) are unverified prototype numbers, so they are demo data: with the demo sellers off, Discover’s course search shows no “Cheapest way” ladder (`ladOn`), a textbook counter has no “under the bookstore” note (`storeNote`), About drops “Bookstore prices and library reserves.”, `pricingData()` returns no store price (no “Bookstore sells it new” line or cap), and Loopy gets no books data and a prompt without the bookstore saving (`LOOPY_SYSTEM_REAL_ONLY`); its `cheapest_path` uses real StudioLoop data only (`realCheapestPath()` in `src/lib/algo/bookMatch.ts`): other real students' live copies of the same book (an ISBN in the title or description, else same course + similar title + same edition), cheapest first, never yours or a demo seller's, a fair range from at least two past done deals (else the listing's own), and when nobody sells it “No CUNY student is selling this yet.” with a pointer to “Ask Loopy to watch for it”; a draft may cite those prices and say “It’s the cheapest copy on StudioLoop.” only when it is. Real meetup times (B2, with a backend): the buy sheet's slots come from both students' real free times (`/api/slots`, `loadSlots()`/`getSlots()` in `api.ts`, `slotsFor(free, listingId)` in `actions.ts`), each dated with the next date of its weekday from tomorrow on in New York time (`weekDates()` in `src/lib/algo/slots.ts`), soonest first, in the prototype's label format; until they load neither the slots nor the “share no free hours yet” card shows and Send does nothing; the offer stores its slot by key and date (`slot_key`, `meet_on`), and a deal shows the slot stored with it (blank rather than the prototype's “Wed, Dec 9 · 12:30 PM” when it has none). Real deals (B2, with a backend): an offer on your listing shows in Loopy as the prototype's Leo row and “Needs your OK” card with the real buyer (“Ana offered $20 for your desk lamp” / “Suggested: “…”” / “Review reply”; rows “Desk lamp · $20 offer” / “Ana P. · you’re selling”, pills Offer, Replied, Meetup, Done ★n) and counts in the badge; the seller's deal screen is Leo's (head, sub “You’re selling · listed $N”, real messages) whose sticky card keeps the pill (“Suggested reply” since v0.4.1), the note and “Approve & send”, and adds Accept / Counter / Decline chips (`chips`, `chip` with `aria-pressed`, group “Your reply”; “Accept $N”, “Counter”, “Decline”; no Counter when the offer meets the asking price), for Counter a stepper with a whole-dollar field (`price-input`, “Counter in dollars”, label “Your counter · offer $N · listed $N”) prefilled with Loopy's suggestion halfway between offer and asking price and bounded by them, and the editable message (`ta`, label “Message”, Loopy's drafts “Hi Ana! Could you do $22?”, “Deal at $20. Tue 12:30 PM at the library entrance, 2nd floor works.” and “Thanks, Ana, but I can’t take this offer.”, `sellerDraft()` in `src/lib/algo/dealFlow.ts`); its note reads “Fair range $lo–$hi. Loopy suggests $N.”, “Accepting books a meetup in your shared free time.”, “Declining closes this offer. Ana can make a new one.” or, in the danger colour with Approve & send disabled, “Counter between $N and $N.”; nothing is sent until Approve & send (toast “Sent to Ana. Approved by you.”) and Safety checks the message first; after booking the seller's screen shows one `sys` line with a pin, the slot (“Tue, Dec 8 · 12:30 PM · Library entrance, 2nd floor”). On a real student's deal the buyer's screen shows only real messages (never the prototype's made-up seller lines), and both sides get a `link` “Cancel this deal” before booking; a closed deal shows one `sys` line (“Sold to another student”, “No answer in 72 h, so this offer expired.”, “You cancelled this deal.”, “Ana cancelled this deal.”, “Ana declined your offer.”, “You declined this offer.”) and the pill Declined, Expired, Sold or Cancelled; a refused or failed step shows “Couldn’t save. Try again.” and the stage the database holds; so does an offer the server didn’t store (the item was just reserved or sold, an open offer exists, or the server stayed unreachable), which then leaves Loopy and the item page shows “Get it with Loopy” again; Studio's earned counts a deal's agreed price. A real handoff code (v0.5, with a backend; the pure demo keeps 4827): the ticket's `.code` boxes and aria-label show the buyer's code from `public.deal_codes` (`tk.digits`, `tk.codeLabel`); “We handed it off” before the seller has entered it shows the toast “Waiting for Ana to enter your code.” and opens no rating (on a demo seller's Sample listing the buyer's browser enters it, as for the simulated replies); after booking the seller's deal screen has a sticky card (`dl.handoff`) “Enter Ana’s handoff code”, Verify's `codebox` boxes, 4 of them (`handoffBoxes`), over a hidden numeric input (label “Handoff code from Ana”, `hCode`), the `meta` line “Ana shows it on their ticket when you meet. Safety logs the handoff.”, in the danger colour “That code doesn’t match. N tries left.” (“1 try left.”) or “Too many wrong codes. Safety locked this handoff.” (`handoffErr`), and a `btn` “Confirm handoff” disabled until 4 digits; the right code shows the toast “Handoff confirmed. Ana can rate it now.” and, in place of the card, one `sys` line “Handoff confirmed. Waiting for Ana’s rating.” (`handoffDone`). Discover’s filter chips (v0.5.1): All, DIY and Used, with no Academics chip and no “Academics · books and supplies” heading; Used shows used items and textbooks (`inChip` in `view.ts`), a textbook keeps its “Textbook · BIO 210” label, and the post flow keeps its Textbook choice (it turns on the course code and the cheapest-copy check). Honest copy (v0.5.1, `src/lib/honesty.copy.test.ts`): Discover’s sub-line reads “Made and passed on by CUNY students. Meet on campus.”, Add photos’ “Loopy reads them to write your listing. Use your own photos of the item.”, the ticket’s line “Bring $N. Check the item before you pay.” (no “Loopy reminds you 1 hour before.”), the waiting line “Waiting for Ana.” (no “Loopy nudges after 24 h.”), the accepted card’s line “Library entrance, 2nd floor · you’re both free” (no “daytime, staffed”), the Confirm meetup toast “Meetup confirmed.” (no “They got it too.”) and the Posted sub-line ““Desk lamp” is in classmates’ feeds now.” (no “Loopy tells you when someone wants it.”), because the app sends no reminders, nudges or notifications, checks no photos online and doesn’t know whether a spot is staffed. The chat after booking (v0.5.1, with a backend, a real booked deal only; `docs/superpowers/specs/2026-12-06-deal-chat-design.md`): the deal screen of either side shows, under the messages and status lines (not sticky, so the seller’s handoff card keeps the bottom), the question thread’s composer markup without its `sticky` wrapper (`dl.chat`): `flabel` “Message”, a `ta`, the `meta` line “Safety checks it before Ana sees it.” and a `btn` “Send” (`chatMsg`, `chatSendDis`, `sendChat`), disabled for blank text or while one is on its way; a chat message (`messages.chat`) has no “Sent with Loopy · approved by you” note; the ticket’s link reads “Can’t make it? Message Ana” and opens the deal (`tkChat`; the pure demo and Sample listings keep “Can’t make it? Ask Loopy to reschedule”); a booked deal where the other student wrote since you last opened it (`latestChatFromOther()`, `chatSeen.ts` in localStorage per account) reads “New message” (`pill p-info`) in Loopy’s list and counts in the badge; a send that fails shows the error toast “Couldn’t send. Try again.” (`CHAT_FAILED_TOAST`) and a held one `HELD_TOAST`; an open deal polls every 5 s. Listing photos on deal tiles (2026-12-06, with a backend): the thumb of each deal or question row in Loopy (`DealRow`’s optional `photo`) and of the deal screen’s header (`dl.photo`) shows the listing’s first photo cover-fit (`tileStyle()`, `photoFor()`), and keeps its colour and icon when it has none; `loadDeals()` loads the photos of deal listings Discover doesn’t load (reserved, sold, your own).

### Never
- Never restyle, rename classes, or "improve" layout, spacing, colors or copy.
- Never add Tailwind, a UI library, an icon library, or any dependency outside the allowlist below without asking.
- Never edit `src/app/studioloop.css`. Overrides needed for the app shell go in `src/app/shell.css` only, with a comment saying why.
- Never rewrite text. Copy every string verbatim, including curly quotes (’ “ ”), the middot (·) and the en dash (–).
- Never add features, screens or states that are not in the prototype, except the approved exceptions above.
- Never change the state shape without updating PORT-SPEC.md and telling me.
- Never print, log or commit secret values. Refer to env vars by name only.

### Always
- Keep the same element structure, `className`s, inline styles (converted to React style objects), `aria-*` attributes and `role`s as the prototype.
- Copy SVG icons exactly into `src/components/icons.tsx`.
- Work in the task order of the approved backend plan. Plan first and wait for my approval before starting new work.
- Before every commit: `npm run lint`, `npm test` and `npm run build` pass.
- If a task touches the UI, run `npm run dev`, open the affected screens at 390 px wide, and compare them with their reference PNGs. List any difference before saying the task is done.
- One commit per task, in Conventional Commits form (`feat(ai): …`, `test(safety): …`, `chore: …`). The body says what changed and why.

### Dependencies (allowlist)
`@supabase/supabase-js`, `@supabase/ssr`, `@anthropic-ai/sdk`, `zod`, `vitest` (dev). The Supabase CLI runs through `npx supabase …` and is not a project dependency.

### Secrets and environment
- Exactly four variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `ANTHROPIC_API_KEY`.
- Values live only in `.env.local` (gitignored) and in Vercel project settings. `.env.example` lists the names with no values.
- `ANTHROPIC_API_KEY` and `SUPABASE_SECRET_KEY` are read only on the server, in files under `src/server/` that begin with `import 'server-only'`. Never prefix them `NEXT_PUBLIC_`.
- The browser gets only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

### Environments
- **Dev**: Supabase project `studioloop-dev` (ref `ygacqgvdesbteppeulnq`). `.env.local` points at it and the Supabase CLI is linked to it (`npx supabase link --project-ref ygacqgvdesbteppeulnq`). All local work runs here: `npm run dev`, `npm test`, `npm run test:live`, every `npx supabase db push --remote`.
- **Production**: Supabase project `yuzgsoemkvbowikkomsw`, reached by the app only through Vercel's env vars. Never put its values in `.env.local`.
- A production push is always explicit: `./scripts/supabase-prod.sh dry-run`, show the user the output, and only after they approve it in that conversation, `CONFIRM_PROD=yuzgsoemkvbowikkomsw ./scripts/supabase-prod.sh apply`. The script links production for that one command and relinks dev afterwards. Never run `supabase link` to production by hand.
- New migrations go to dev first (dry-run, check the target ref is dev, `--yes`, then `npm run test:live`; dev pushes need no approval), and to production only after the user has tested on dev and approved the production dry-run.
- `test/live` refuses to run when `NEXT_PUBLIC_SUPABASE_URL` is production's (`test/live/target.ts`).
- A migration that changes existing rows gets a read-only preview, `scripts/prod-checks/<migration>.sql` (row counts, rows a new CHECK would reject). The production dry-run prints it, so the user sees the counts before approving.

### Deploying
- A push to `main` is only a backup. `vercel.json` turns off Git deploys for `main`, so nothing goes live from a push.
- A release goes in this order, and none of it is skipped:
  1. Production migrations the release needs, only through `./scripts/supabase-prod.sh` (dry-run, Thet's OK, apply), before any deploy that needs them.
  2. On dev: `npm test`, `npm run build` and `npm run test:live` pass.
  3. `vercel deploy --prod --skip-domain`: a staged production build with the Production env vars. `studioloop-rouge.vercel.app` does not move.
  4. The reviewer checks that deployment URL.
  5. Thet gives the OK.
  6. `vercel promote <url>`: that exact build goes live.
- Never run `vercel deploy --prod` (with or without `--skip-domain`) or `vercel promote` without Thet's OK in that conversation.
- The staged build talks to the production database: whatever the reviewer does there is real data.
- Deployment URLs are behind Vercel SSO protection: the reviewer needs access to the Vercel team, or a share link from the dashboard.

#### Branches and pull requests
- `main` holds reviewed work only. Never commit features directly to `main`.
- Each chunk of work gets a branch named `type/short-topic` (`feat/`, `fix/`, `docs/`, `chore/`).
- Commit each task on the branch and push the branch. Every pushed branch gets a Vercel Preview deployment (only `main` is turned off); report its URL. Previews use the Preview env vars (dev Supabase), which Thet manages in the dashboard: never touch env vars or keys. If a preview has no backend, say so and check on localhost.
- Open a PR into `main` with `gh pr create`. The body says what changed, why, the tests run and the preview URL.
- Merge only after the reviewer has checked it and Thet approves.
- After a production promote, tag `main` `v0.MINOR.0` (B1 = `v0.2.0`) and push the tag.

### Email (sign-in codes)
- Sign-in is a 6-digit code from Supabase Auth (email OTP); there are no passwords. Both projects send through custom SMTP, set in the Supabase dashboard by the user (Authentication → Emails → SMTP Settings). SMTP credentials never go in the repo, `.env.local` or Vercel.
- The sender is currently the user's personal Gmail (sender name "StudioLoop", app password). **It must move to a dedicated account or Resend with a domain before any real launch.**
- The Magic Link, Confirm signup and Change Email Address templates contain `{{ .Token }}` and no link: Microsoft 365 link scanners open links in email and would use up a one-time link.

### Database
- Schema changes only as new files in `supabase/migrations/`, applied with `npx supabase db push --remote` (dev; production via `scripts/supabase-prod.sh`). Never edit an applied migration.
- Every table: RLS enabled and a policy per allowed operation, in the same migration. Write `(select auth.uid())` and always give a `TO` role.
- `supabase/seed.sql` is generated from `src/lib/mock.ts` by `npm run gen:seed` (`src/lib/algo/seed.ts`). Do not edit it by hand.
- `npm run test:live` checks RLS against the linked dev project. Run it after every migration.
- The demo sellers are hidden or shown by a row, not an env var: `update public.app_settings set show_demo_sellers = false where id = 1;` (RLS reads it). It is `false` (off) on production and `true` on dev; changing it in production is a production change, so ask first.

### AI
- Model IDs live in `src/server/ai/models.ts`: Opus 5.5 for `/api/draft` and `/api/loopy`, Haiku 5.5 for `/api/safety`. Exact IDs, no date suffixes.
- Every Claude call has a deadline, a zod-validated output and a `stop_reason` check. On timeout, refusal, API error or invalid output, the route returns the prototype's simulated behaviour with `source: 'fallback'`. The demo must never break.
- Do not use the beta `fallbacks` option.
- User text reaches Claude only as data inside a tagged block in the user turn, never in the system prompt.
- Every AI route checks the session, then the per-user rate limit (`ai_usage`), before calling Claude.

## Readability

This repository is open source, written for professors and students to read and learn from.
- Every new file starts with a 2–4 line header comment: what it is for and how it fits the architecture.
- Every exported function gets a JSDoc comment: purpose, params, return value, and any safety or security reason behind it.
- Comments explain WHY (design choices, security reasons, tradeoffs), not what a line does.
- Plain, descriptive names. No clever one-liners when a clear 3-line version exists.
- Don't add comments to the ported screens in `src/screens` and `src/sheets` (the UI is frozen).
- Applies to backend code: `src/server/**`, `src/app/api/**`, the logic files in `src/lib/`, `supabase/migrations/**`, `scripts/**`, `test/**`.

## Known issues & fixes

Append an entry whenever you solve a problem that came up twice or would cost the next session time. Format: **Symptom** → cause → fix.

- **`npm install -D vitest@5` fails with ERESOLVE** → vitest 5 needs `@types/node` ≥ 22; the project pins `^20` → use vitest 4.1.x, which accepts `@types/node` 20.
- **Vitest throws on `import 'server-only'`** → only Next.js resolves that import → `vitest.config.mts` aliases it to `test/stubs/server-only.ts`.
- **`.env.example` is not committed** → `.gitignore` ignores `.env*` → `.gitignore` has `!.env.example`.
- **Postgres regex `\b` never matches a word boundary** → in Postgres `\b` is a backspace → use `\y` in SQL copies of `BANNED`.
- **Opus 5.5 returns 400 for `tool_choice: {type: "tool"}` or `thinking: {type: "disabled"}`** → forced tool use and disabled thinking were removed → use `output_config.format` for JSON and lower `effort` for speed.
- **A changed `NEXT_PUBLIC_*` value has no effect on Vercel** → inlined at build time → redeploy.
- **Supabase project paused** → free-tier inactivity → unpause it in the dashboard before a demo.
- **`npx supabase db push` tries 127.0.0.1:54322** → CLI 3.x targets the local stack by default → add `--remote` (the linked project).
- **`db push --remote` changes the wrong project** → it targets whatever `supabase/.temp/project-ref` says, and before B1 that was production → keep the CLI linked to dev; production only through `scripts/supabase-prod.sh`. The CLI labels every hosted project "production" in its output: check the ref, not the label.
- **`db push` fails with HostedMutationConsentRequiredError** → the CLI asks for consent in agent mode → dry-run first (`--dry-run`) and check the ref; on dev rerun with `--yes`; on production only through `scripts/supabase-prod.sh` after the user approves.
- **`select('*')` on `profiles` fails with 42501** → API roles have column-level grants only → always name the columns; private columns are never readable through the API.
- **`signInAnonymously()` returns `anonymous_provider_disabled`** → the Auth setting is off for this project → Dashboard → Authentication → Sign In / Providers → Allow anonymous sign-ins → Save. `npm run test:live` checks it.
- **Seed out of date after editing `mock.ts`** → `supabase/seed.sql` is generated → `npm run gen:seed`, then `npx supabase db push --remote --include-seed`. `npm test` fails while they differ.
- **`next dev` exits with "Another next dev server is already running"** → Next.js 16 allows one dev server per folder → use the running one, or test a production build with `npm run build && npx next start -p 3100`.
- **A `vercel deploy` preview runs as the demo with no backend** → the four env vars are scoped to Production only → stage with `vercel deploy --prod --skip-domain` instead (see Deploying).
- **`vercel link` adds `VERCEL_OIDC_TOKEN` to `.env.local`** → the CLI's default → harmless and gitignored; leave it.
- **Secrets uploaded by `vercel deploy`** → the CLI uploads the working folder → `.vercelignore` excludes `.env*`. Env values live in the Vercel project (Production); add them with `vercel env add NAME production`, piping the value in, never typing it into a command line.
- **AI text runs past a frozen field (title, description, buy-sheet message)** → the prototype's fields show about 3 lines at 390 px and the UI can't change → give the prompt a character limit sized to the field (title < 40, description and Loopy message < 150) and check it in the browser.
- **A child component's effect reads old state through `get()`** → `store.tsx` updates the ref behind `get()` in its own effect, which runs after the child's → in an effect, read the rendered `state` (list the fields in the deps), not `get()`.
- **A real seller's card says "★ 5.0 · 0 items sold"** → `profiles.rating` and `sold_count` start at 5.0 and 0 and are only seeded for demo sellers → never show them for a non-demo profile; use the `ratings` table (`averageRating()`, `withReputation()`), and “New seller” when there are none.
- **Test profiles pile up in dev after UI checks** → `?jump=` and the prototype's defaults sign up as jasmine.rivera31 in the dev project → for UI checks, onboard with a `claude.checkNN@login.cuny.edu` email, then delete it yourself (dev is test data only; never the user's own accounts, and never anything on production without the user's OK): remove its Storage files first (they don't cascade), then `auth.admin.deleteUser` (cascades to profile, listings, deals, photo rows).
- **playwright-cli: `getByRole('button', { name: 'Next' })` clicks nothing in dev** → it also matches “Open Next.js Dev Tools” → pass `exact: true`.
- **playwright-cli: every command hangs after clicking a photo slot** → the native file chooser is open → close the browser and reopen; to add a photo without a file, `eval "document.querySelector('.slot').click()"`.
- **A toast is gone before you can check it** → toasts last 2.8 s → check the outcome that stays (the database row, the Posted heading) instead.
- **A test sees another test's api.ts cache** → listings, Studio and Safety caches are module state → `vi.resetModules()` and `await import('./api')` per test (see `studio.view.test.ts`).
- **A Safety route test fails with "system prompt must not contain …"** → the policy text used a word from a test listing, so the "user text never reaches the system prompt" check matched it → keep policy examples different from the test inputs.
- **Signing in again shows Jasmine R. and the prototype interests** → only with no backend (the pure demo): its sign-in is simulated and restores the prototype's state. With a backend, sign-in restores your saved account (`restoreAccount()`), and onboarding starts empty → expected in the pure demo only. (Production's anonymous "Jasmine R." profile dates from a build before onboarding started empty.)
- **`npx supabase migration new` names the file with the current time, which can sort before migrations already applied** (they were named ahead of time) → `db push` refuses an out-of-order file → rename it to a timestamp after the latest one in `supabase/migrations/`, before it is applied anywhere.
- **Live tests need sign-in codes but must not send email** → `admin.auth.admin.generateLink({ type: 'magiclink', email })` returns `properties.email_otp`; `verifyOtp({ type: 'email' })` accepts it. No email is sent (`test/live/auth.test.ts`).
- **A signed-out client gets 42501, not `[]`, on `free_times`** → without a session it is the `anon` role, which has no grant on the table → assert the error code.
- **Hiding rows of one table makes another table's hidden rows reappear** → a policy's subquery runs under the caller's RLS, so `not exists (select … from profiles where is_demo)` turns true once demo profiles are hidden → share the rule through a `security definer` helper in the `private` schema (`private.hidden_demo_ids()`, migration 20261207000000), granted `usage`/`execute` to the API roles so policies can call it.
- **A new line of text wraps in a frozen layout at 390 px** → the CSS can't change and the words are given → keep the words; join them with no-break spaces (`\u00a0`) so the line stays whole, and check it in the browser.

## Translating the prototype's template

| Prototype | React |
|---|---|
| `<sc-if value="{{ x }}">…</sc-if>` | `{x && (…)}` |
| `<sc-for list="{{ items }}" as="it">…</sc-for>` | `{items.map((it, i) => (… key={i}))}` |
| `{{ x }}` | `{x}` |
| `onClick="{{ fn }}"` / `onChange="{{ fn }}"` | `onClick={fn}` / `onChange={fn}` |
| `class="a b"` | `className="a b"` |
| `style="gap:16px;padding:16px"` | `style={{ gap: 16, padding: 16 }}` (or a string-to-object helper) |
| `disabled="{{ x }}"` | `disabled={x}` |
| `aria-pressed="{{ x }}"` (string "true"/"false") | `aria-pressed={x === 'true'}` |
| `hint-placeholder-*` attributes | ignore them |
| `<textarea value="{{ x }}">` | controlled `<textarea value={x} onChange=…>` |
| `class Component extends DCLogic` | a `useReducer` store + a pure `view(state)` function (see PORT-SPEC.md) |

## Layout shell

The CSS assumes everything sits inside `.phone` inside `.sl.p0`. Render the app as:

```tsx
<div className="sl p0 app-root">
  <div className="phone app-phone">…screens, tab bar, toast, sheets…</div>
</div>
```

`shell.css` makes `.app-phone` fill the viewport: width 100%, max-width 430px, height 100dvh, margin 0 auto, no border, no border radius. Do not render the left demo panel or the phone's black frame.

## Commands
- `npm run dev`: local server at http://localhost:3000
- `npm run build`: must pass before every commit
- `npm test`: Vitest, once (`npm run test:watch` to watch)
- `npm run lint`: ESLint
- `npx supabase db push --remote`: apply new migrations to the linked dev project (dry-run first)
- `./scripts/supabase-prod.sh dry-run|apply`: the only way to push migrations to production (see Environments)
- `npm run gen:seed`: regenerate `supabase/seed.sql`
- `npm run test:live`: live RLS and sign-in checks against the dev project
- `npm run cleanup:photos`: lists listing photos nobody will see (unlinked rows and files without a row, older than 24 h; never a demo seller's); add `-- --apply` to delete them. Dev only, run by hand.
- `npm run eval:safety`: live Safety eval (one Haiku call per case in `test/eval/safetyCases.ts`); writes `test/eval/safety-report.md`
- `vercel deploy --prod --skip-domain`, then `vercel promote <url>`: stage a build of Vercel project `studioloop` and put it live (production: https://studioloop-rouge.vercel.app). Only as described under Deploying, never without Thet's OK.
- Test in Chrome DevTools device mode, iPhone 14 Pro (390 × 844).
