# StudioLoop: hard technical questions, answered

These are the fifteen hardest technical questions a judge, professor or student is likely to ask about StudioLoop. Each answer is short and points to the file that backs it up, so you can check it rather than take our word for it. [TECHNICAL.md](TECHNICAL.md) has the longer explanations, and the [README](../README.md) shows how to run everything mentioned here.

## Security

**1. The browser talks to your database directly. What stops a user from writing whatever they want?**
Every table has row-level security, and the API roles start with no privileges at all: the migrations grant back only specific operations, often only specific columns (`supabase/migrations/20261205070100_rls.sql`). Anything that must pass Safety first (new listings, offers, messages) can't be inserted from the browser at all; it goes through a server route that runs Safety and then writes with the secret key (`src/server/listings.ts`, `src/server/deals.ts`). `npm run test:live` checks this against the real project with real signed-in users (`test/live/rls.test.ts`).

**2. Where do your secret keys live, and how do you know they never reach the browser?**
`ANTHROPIC_API_KEY` is read only in `src/server/ai/claude.ts` and `SUPABASE_SECRET_KEY` only in `src/server/supabase.ts`, and both files begin with `import 'server-only'`, which makes the Next.js build fail if browser code ever imports them. The browser gets only the two `NEXT_PUBLIC_` values, which are safe to publish, and `.vercelignore` and `.gitignore` keep `.env.local` out of uploads and commits. Log lines carry only the route, the fallback reason and the HTTP status, never user text or keys, and a test checks the exact log line (`src/server/ai/guard.test.ts`).

**3. An independent review was run on the backend. What did it find, and how do you know it's fixed?**
A reviewer with a fresh context read only the backend diff and our rules (`CLAUDE.md`) and reported 13 findings, the two High ones closed by `supabase/migrations/20261205200000_server_only_ratings_usage.sql`. First, a buyer could set their own deal to "done" through the REST API and then insert a 1-star rating of any seller; browsers now can't insert ratings at all, and the live test "ratings are written only by the server, even on a deal you pushed to done yourself" replays that attack and gets permission denied (42501). Second, any user could insert 5,001 rows into `ai_usage` in one request and trip the global daily AI cap for everyone for 24 hours; now only the server writes usage rows (`src/server/ai/guard.ts`), and the live test "AI usage rows are written only by the server" shows that single and bulk inserts are refused.

**4. Can a seller prompt-inject Safety or Loopy through a listing?**
User text never enters a system prompt: it reaches Claude only inside a tagged block, and a closing tag inside the text is defused so it can't end the block early (`tagged()` in `src/server/ai/output.ts`). Safety's answer is three fixed fields checked by zod, so an injection can at most change a label, and the word list and the database CHECK still apply; all three injection cases in the eval were blocked (`test/eval/safetyCases.ts`). Loopy's draft must pass `checkDraft` (`src/server/ai/loopyTools.ts`), so an injected listing can at worst produce a rejected draft, never a wrong price, a link or an off-campus meetup.

**5. What does another student see about me, and what stays private?**
Your email, real name and onboarding answers can't be read through the API by anyone, including you (column grants in `20261205070100_rls.sql`), and visitors can't even see the auth user id behind a profile. Your free times are readable only by you; the server computes the overlap with a seller and only that overlap leaves it (`src/server/meetup.ts`). Photos sit in a private Storage bucket where each user can read and write only their own folder (`20261205070200_storage.sql`).

**6. "Verified CUNY students": how do you know?**
Sign-in is a real 6-digit code that Supabase emails to a CUNY address (`@login.cuny.edu`, `@cuny.edu`, or a BMCC student address). Someone who browsed anonymously first is converted in place, so what they made stays theirs. The browser can't write its own email: a database trigger takes it from the verified claim in the user's signed token (`20261205210000_email_signin.sql`). Only a BMCC student address proves the college; the other CUNY addresses prove CUNY, and the app says "CUNY verified". The limits: anonymous browsing still exists (per-user limits and a global daily cap bound it), and the sender is a personal Gmail until it moves to a dedicated sender before launch.

## AI design

**7. How do you know Loopy's prices and meetup times aren't hallucinated?**
Claude chooses which tools to call and writes the sentence, but every fact comes from four deterministic tools over data the route loaded once: shared free times at campus spots, library/classmate/bookstore prices, and live listings (`src/server/ai/loopyTools.ts`). `checkDraft` then rejects any draft whose offer differs from the buyer's, whose dollar amounts don't come from the listing or the tools, whose slot wasn't returned by `find_meetup_slots`, or that contains links or phone numbers. Claude gets the list of problems and fixes the draft, with at most 5 rounds in the SDK's tool runner (`src/server/ai/loopy.ts`), and the route never sends anything: the buyer still approves the message.

**8. What happens when Claude is slow, down, or refuses?**
Every call goes through `runClaude` (`src/server/ai/guard.ts`), which aborts it at a per-route deadline (Safety 4 s, deals and listings 5 s, drafts 12 s, Loopy 20 s) and turns a timeout, refusal, API error or output that fails the `stop_reason`, JSON and zod checks into a `source: 'fallback'` result, so drafts and Loopy show the prototype's own text; Safety's two cases are in `src/server/listings.ts` and `src/server/deals.ts`, and the route tests script each failure through the real SDK (`test/helpers/fakes.ts`). When AI review can't run, listings are held for review instead of published. Messages fall back to the word list, a deliberate tradeoff for private 1:1 messages.

**9. Why Haiku for Safety but Opus for drafts and Loopy? What about cost and latency?**
Safety runs on every listing edit (700 ms after typing stops) and every message, so it uses Haiku 5.5 at low effort with no thinking and a 256-token cap, inside a 4-second deadline (`src/server/ai/models.ts`, `src/server/ai/safety.ts`). Opus 5.5 is used only where quality decides money, the listing a seller publishes and the offer a buyer sends, and both run where nobody waits on them: behind the drafting animation, or while the buy sheet already shows the prototype's message. Photos are shrunk in the browser before upload, which cuts image tokens (`shrink` in `src/lib/api.ts`).

**10. What stops someone from running up your API bill?**
Every AI route checks the session and then the rate limit before calling Claude (per user, per route, per minute and per day, plus a global cap of 5,000 calls a day), logs each call before counting it so a parallel burst can't slip under, and fails closed if usage can't be read, while over the global cap offers and listings are still saved without Claude (`src/server/ai/guard.ts`). When AI review can't run, listings are held for review instead of published. Messages fall back to the word list, a deliberate tradeoff for private 1:1 messages.

## Evaluation and testing

**11. How good is Safety, and how do you know?**
The S1 eval runs 44 hand-labelled listings and messages through the real classifier (`npm run eval:safety`, cases in `test/eval/safetyCases.ts`). The pipeline stops 100% of what should be stopped (recall) with 97% precision and gets 98% of verdicts exactly right, while the prototype's word list alone catches only 10% (`test/eval/safety-report.md`). Its one miss is a false positive from the word list ("a beer label I designed"), and 44 team-written cases are a regression check, not proof: every case Safety gets wrong in testing is added to the set.

**12. How do you test code whose output isn't deterministic?**
We test the deterministic code around the model: the tests script Claude's HTTP replies through the real Anthropic SDK, so the tool runner, the schema checks and every fallback run exactly as in production, without network calls (`test/helpers/fakes.ts`, `src/app/api/loopy/route.test.ts`). The model's own judgement is measured separately by the live Safety eval. In total, 229 unit and route tests run in under a second, plus 20 live RLS tests against the real database (`npm run test:live`).

## Process and scope

**13. What in the demo is real, and what is simulated?**
Real: your account, free times, photo uploads, Claude's listing drafts and Loopy's messages, every Safety check, the listings you publish, your Studio, and your deals and messages, all saved in Supabase. Simulated: seller replies (`src/lib/sim.ts`), the sample students on Discover (marked "Sample"), bookstore prices, and notifications. "About this demo" in the app lists both (`src/app/AboutDemo.tsx`, under Studio → Settings), and a simulated reply is never saved to a real student's deal (`saveDeal` in `src/lib/api.ts`).

**14. The UI is a frozen port of a prototype. How did you add a backend without it drifting?**
The prototype (`design/Final-P0.dc.html`) is the source of truth, and every screen is a near line-by-line port that only displays what `src/lib/view.ts` returns. Backend work was allowed only at named seams (`design/PORT-SPEC.md` §6: `api.ts`, `sim.ts`, `actions.ts`, `App.tsx` effects, server routes), and the few visible changes are an explicit, approved list in `CLAUDE.md`. `CLAUDE.md` requires every task that touches the UI to be checked in the browser at 390 px against the reference screenshots in `design/screens/`, and the independent review found no markup drift in `src/screens` or `src/sheets`.

**15. What breaks first at scale, and what's next?**
Discover loads every live listing in one query, and the global usage count filters `ai_usage` by time alone, which its only index (user, route, time) doesn't cover, so both need paging or a new index as the tables grow (`loadListings` in `src/lib/api.ts`, `takeQuota` in `src/server/ai/guard.ts`). The next phase, B2, makes trading between real students safe: server-checked deal stage transitions (today a deal participant can set any stage), ratings written by the server when a deal reaches "done" (today nothing writes them), real seller replies instead of `sim.ts`, and the meetup slot sent by key. After that comes a moderator screen, because "review" verdicts are stored but nobody acts on them yet.
