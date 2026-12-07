# Deal chat after booking: design

Status: draft for Thet's approval (2026-12-06). Branch `feat/deal-chat`, stacked on PR #17.

## Intent
Once Loopy has booked the meetup, the buyer and the seller need to reach each other: "running 10 min late", "can't make it today", "does it come with the lab manual?". Today they can't: after booking, the deal screen has no way to write, and the ticket's "Can’t make it? Ask Loopy to reschedule" does nothing.

The chat should feel like a messenger (WhatsApp, Instagram, Messenger) but look like StudioLoop. It must keep the app's rules: Safety checks every message, nothing goes out unless the student taps Send, and meetups stay on campus.

## Goals
- Free-text messages between the two students of a **booked** deal, until the deal closes (rated, cancelled or sold).
- Every message goes through Safety first. A blocked message is held, and only its sender sees it, exactly like today's deal messages.
- The other student finds new messages: an open chat refreshes every 5 s, and the Loopy deals list marks a deal with a new message.

## Non-goals
- No push or email notifications. The app has none, and Thet chose option A.
- No Realtime connection, typing indicators, read receipts, photos or attachments.
- No chat before booking. Offers, counters and replies keep their Loopy-drafted flow.

## Anti-goals
- A message that skips Safety.
- Personal contact details encouraged off-platform. Safety's existing rules already cover scams and off-campus pressure.
- A new look. Only existing classes and patterns are used.

## Approaches considered
- **A. Polling, 5 s on an open chat, plus a "New message" pill (picked by Thet).** It uses the existing 15 s refresh loop and the existing `messages` table. It's small.
- **B. Supabase Realtime.** Instant while the app is open, but it adds a live connection to maintain.
- **C. B plus email per message.** The only option that reaches a closed app, but the biggest job, and the mailer is a personal Gmail with sending limits.

## Design

### Where the chat lives
- **Buyer:** the ticket's link "Can’t make it? Ask Loopy to reschedule" becomes **"Can’t make it? Message Ye"** and opens the deal screen. "Ask Loopy to reschedule" only flipped to "✓ Loopy asked for a new time" and did nothing, so it goes away. The Loopy row of a booked deal still opens the ticket.
- **Seller:** the booked deal screen already shows the thread, the pin line with the slot, and the sticky "Enter Thet’s handoff code" card.
- **Both:** the composer sits in the scrolling column, right under the last message and the status lines, not sticky. The seller's handoff card keeps the sticky spot, and the composer never covers the thread.

### The composer
It's the same markup as the question thread's composer (`glass` card, `field` with `flabel` "Message", a `ta` textarea, a `meta` line and a `btn` Send), without the `sticky` wrapper:

```
┌──────────────────────────────────────┐
│ MESSAGE                              │
│ ┌──────────────────────────────────┐ │
│ │ Running 10 min late, sorry!      │ │
│ └──────────────────────────────────┘ │
│ Safety checks it before Ye sees it.  │
│ [              Send              ]   │
└──────────────────────────────────────┘
```

- **Send** is disabled while the box is empty or a send is in flight.
- After a send, the box clears and the message appears as a `bubble me`, with no "Sent with Loopy · approved by you" note, because Loopy didn't write it.
- The other student's messages are `bubble them`.

### Strings, exactly (for approval)
| Where | Text |
|---|---|
| Ticket link (replaces "Can’t make it? Ask Loopy to reschedule" and "✓ Loopy asked for a new time") | "Can’t make it? Message Ye" |
| Composer label | "Message" |
| Composer note | "Safety checks it before Ye sees it." |
| Composer button | "Send" |
| Loopy deals row pill, when the other student wrote since you last opened the deal | "New message" (`pill p-info`) |
| Error toast, send failed (error variant, red "!") | "Couldn’t send. Try again." |
| Held by Safety | the existing toast "Loopy held this message: it breaks the Safety rules." |

### "New message"
- The browser remembers, per deal, when you last opened it, in `localStorage` per account, the same pattern as "About this demo". No database change.
- A booked deal whose latest message is from the other student and newer than that time shows the "New message" pill in place of its stage pill, and counts in the Loopy badge.
- It clears when you open the deal.
- Because it lives in one browser, the pill can show again on another device.

### Server
- `/api/deals/action` takes a new action, `message`, with `message` (1–1000 characters, already in the schema). It doesn't call `deal_step` (no stage changes), so no migration is needed.
- The route checks, in this order:
  1. the session;
  2. that you're the deal's buyer or seller (the RLS-scoped read it already does);
  3. that the deal is `booked`, otherwise 409 `not_booked`;
  4. Safety `classify(…, 'message', 'deals')`, the same per-user AI rate limit as today;
  5. then it inserts the row into `messages` (`held` when blocked).
- The reply is `{ held, category }`. The browser adds the message at once, and the next refresh confirms it.

### Refresh
- `pollMs('deal')` goes from 15 s to 5 s. The ticket, Loopy, Discover and Studio stay at 15 s.
- Each tick already reloads the open deal's messages (`refreshDeals` → `loadMessages(open)`).

## Tests
- **Route:** signed out (401); not your deal (404); not booked (409); blocked text is held; the message is stored with Safety's verdict; user text reaches Safety only inside the tagged block.
- **View:** the composer shows only when booked; Send disabled when empty; the ticket link opens the deal; "New message" shows and clears; held and failed toasts.
- **`refresh.test.ts`:** 5 s on the deal screen.
- **Live, on dev:** a non-participant can't read the messages (already covered); the buyer and seller each see the other's message.
- **UI at 390 px:** the buyer's and seller's booked deal screens, compared with 25-deal-accepted.png and 32-deal-seller-reply.png, with differences listed.

## Docs
- `CLAUDE.md` approved exceptions, and `PORT-SPEC.md` §6, plus the state shape (`chatMsg` text and a per-deal sending flag).
- `TECHNICAL.md` messages section.
- `DEMO.md`.

## Left to the builder
- The state field names.
- Where `lastSeen` is stored (a small module next to `demoNote.ts`).
- The exact test file split.
