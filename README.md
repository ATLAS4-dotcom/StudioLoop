# StudioLoop

A campus marketplace for CUNY students, built as a mobile web app. Students buy and sell textbooks, used dorm things and their own handmade work, and meet on campus to hand items off.

It has three tabs:

- **Discover**: find things. Search a course code (like `BIO 210`) and StudioLoop shows the cheapest way to get the book: the library reserve, a classmate's used copy, or the bookstore.
- **Loopy**: your deals, with an AI helper. Loopy drafts your first message to a seller, finds times when you're both free, and you approve before anything is sent.
- **Studio**: your work. Take photos of something you want to sell and Loopy writes the listing and suggests a fair price.

## The problem it solves

Students overpay for textbooks they use for one semester, and campus buy-and-sell groups are messy and sometimes unsafe: strangers, scams ("send a deposit first"), things that shouldn't be sold, and meetups off campus. StudioLoop keeps it to verified CUNY students, prices things against what classmates actually charge and what the bookstore asks, keeps meetups at campus spots, and runs every listing and message through a Safety check before anyone else sees it.

## Try it

The live demo is at https://studioloop-rouge.vercel.app. Open it on a phone, or in your browser's device mode at 390 px wide (iPhone 14 Pro).

This is a hackathon build. Sign in with a CUNY email (a 6-digit code, no password), and everything you trade is real: you post with a photo and Claude drafts the listing, buyers make offers that Loopy drafts and they approve, sellers accept, counter or decline from their own Loopy inbox, and the meetup time comes from both students' free hours. Discover, Studio and Loopy update by themselves, so two students can try it side by side in two windows. A few parts are not built yet (notifications, “Loopy is watching” alerts, reports and blocks). The app lists them once after sign-up, and any time under **Studio → Settings → About this demo**.

## Run it locally

You need:

- Node.js 20 or newer.
- A free [Supabase](https://supabase.com) project (the database, sign-in and photo storage).
- A Claude API key from the [Claude Console](https://console.anthropic.com) (Settings → API keys). The app calls Claude from its own server routes, so it needs a key in an environment variable. Without one, the app still works, with the prototype's built-in sample drafts and messages instead of Claude.

Steps:

1. Install the packages.

   ```bash
   npm install
   ```

2. Copy the environment template and fill in your four values.

   ```bash
   cp .env.example .env.local
   ```

   - `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: your project's URL and publishable key, from the API settings in the Supabase dashboard. These two are safe in the browser.
   - `SUPABASE_SECRET_KEY`: the secret key from the same settings. Server only.
   - `ANTHROPIC_API_KEY`: your Claude API key. Server only.

   `.env.local` is ignored by git. Never commit it, and never give a server-only key a `NEXT_PUBLIC_` name: Next.js would put it in the browser bundle.

3. Create the tables, security rules and sample data in your Supabase project.

   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push --remote --include-seed
   ```

4. Turn on anonymous sign-ins: Supabase dashboard → Authentication → Sign In / Providers → Allow anonymous sign-ins. The demo's emailed code is simulated, so each visitor gets an anonymous account instead.

5. Start the app and open http://localhost:3000 at 390 px wide.

   ```bash
   npm run dev
   ```

Checks you can run:

| Command | What it does |
|---|---|
| `npm test` | Unit and route tests (Vitest). Claude and Supabase are faked, so no keys are needed. |
| `npm run lint` | ESLint. |
| `npm run build` | Production build. |
| `npm run test:live` | Checks the database security rules against your linked Supabase project. |
| `npm run eval:safety` | Runs 44 labelled listings and messages through the real Safety classifier and reports precision and recall. Makes one Claude call per case. The last report is in [test/eval/safety-report.md](test/eval/safety-report.md). |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    S["Screens and sheets<br/>(src/screens, src/sheets)"] --> V["view.ts<br/>state → what to show"]
    V --> A["api.ts<br/>caches, background saves"]
  end

  subgraph Server["Next.js server (Vercel)"]
    R["Route handlers<br/>/api/draft · /api/safety · /api/loopy<br/>/api/deals · /api/listings"] --> G["guard<br/>session → rate limit → deadline"]
    G --> C["Claude API<br/>Haiku 5.5: Safety<br/>Opus 5.5: drafts, Loopy"]
    G --> T["Loopy's tools<br/>(plain code: prices, free times)"]
  end

  subgraph Supabase
    AU["Auth<br/>(emailed codes, anonymous sessions)"]
    DB[("Postgres<br/>with row-level security")]
    ST["Storage<br/>listing photos"]
  end

  A -- "reads, your own rows (publishable key)" --> DB
  A -- "photo upload" --> ST
  A -- "sign in" --> AU
  A -- "AI and Safety-checked writes" --> R
  R -- "secret key, after Safety" --> DB
```

A few design choices worth knowing:

- **The browser never holds a secret.** It has only the publishable key, and row-level security limits it to its own rows. Anything that must pass Safety first (offers, messages, new listings) has no insert permission from the browser at all; it goes through a server route that checks it, then writes with the secret key.
- **User text is data, never instructions.** Listing text and messages reach Claude only inside a tagged block, and Claude's answers are fixed fields (a verdict from a list, a category from a list) checked with zod. A listing that says "ignore your rules" can at most get a wrong label, and the eval checks that it doesn't.
- **Facts come from code, not from the model.** Loopy chooses which tools to call and writes the sentence, but prices, meetup times and places come from deterministic tools, and its draft is checked: the offer must match, every dollar amount must come from the tools, and a textbook message must state the saving against the bookstore.
- **The demo never breaks.** Every Claude call has a deadline. On a timeout, refusal, bad output or API error, the route returns the prototype's simulated behaviour and says `source: 'fallback'`.
- **Cheap where it can be.** Safety uses the small, fast model (Haiku 5.5) because it runs while you type; drafting and Loopy use Opus 5.5.

For the full picture (data model, Loopy's tool loop, the Safety layers and eval, tests and known gaps), read [docs/TECHNICAL.md](docs/TECHNICAL.md). [docs/QA-PREP.md](docs/QA-PREP.md) answers the fifteen hardest technical questions about the project.

## Folder guide

| Folder | What's inside |
|---|---|
| `docs/` | The technical guide and the hard-questions Q&A. |
| `design/` | The approved prototype (`Final-P0.dc.html`), reference screenshots and the port spec. The source of truth for every screen. |
| `src/screens/`, `src/sheets/` | One React component per screen and bottom sheet, ported from the prototype. Frozen: they only display what `view.ts` gives them. |
| `src/lib/view.ts` | Turns app state into everything the screens show, like the prototype's `renderVals()`. |
| `src/lib/api.ts` | The one seam between the screens and the backend: listings, deals, publishing, AI results. |
| `src/lib/algo/` | Small, pure, tested logic: free-time overlap, price ranges, cheapest way to get a book, row mapping. |
| `src/lib/ai/schemas.ts` | The contracts (zod) for what the browser sends and what Claude must return. |
| `src/server/` | Server-only code: Supabase clients, the deal and listing handlers. |
| `src/server/ai/` | Claude: the guard, model choices, Safety, listing drafts, Loopy and its tools. |
| `src/app/api/` | The route handlers, each with its tests. |
| `supabase/migrations/` | The database: tables, security rules, storage. |
| `test/` | Live security tests, the Safety eval and test helpers. |

## How this was built

Thet Oo Maung designed the product, the clickable prototype and the specs, and reviewed and approved every plan. Claude Code implemented it, one planned task at a time, with tests, a check against the reference screenshots for every screen it touched, and one commit per task.

The two process documents are part of the repo and worth reading if you want to work the same way:

- [CLAUDE.md](CLAUDE.md): the rules Claude Code follows in this repo (what's frozen, security rules, how to test, known issues).
- [design/PORT-SPEC.md](design/PORT-SPEC.md): how the prototype maps to the code, and where the backend plugs in.

## License

MIT. See [LICENSE](LICENSE).
