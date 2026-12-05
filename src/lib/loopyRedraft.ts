// Re-drafting the buy sheet's message when the buyer changes the offer (v0.4.1).
// Loopy's message states one offer, so a new offer needs a new draft. Each draft is one Opus call
// (up to 20 s, rate-limited per student), so the stepper must not start one per tap: requests are
// debounced, at most one is in flight, and only a draft for the latest offer is ever shown.
// App.tsx owns the scheduler and the store; the rules about the buyer's own text live here, as pure
// functions, so they can be tested without React.

/** How long the offer must stay still before Loopy is asked again. */
export const REDRAFT_DELAY_MS = 600;

/** One draft request: the listing (by its key in State and its id) and the offer. */
export type DraftRequest = { item: string; listingId: string; offer: number };

type Timer = ReturnType<typeof setTimeout>;

/**
 * A debounced, one-at-a-time drafter where the last request wins.
 * @param opts.run Asks Loopy for a draft (api.ts loopyDraft); resolves to null on fallback.
 * @param opts.apply Shows a draft; called only for the latest request, after its own checks.
 * @param opts.delayMs The debounce, REDRAFT_DELAY_MS by default.
 * @param opts.timers setTimeout and clearTimeout (injectable for tests).
 * @returns request(req, delay?) to ask for a draft, and cancel() to drop what is pending.
 * Why one in flight: a second request while one runs would cost a second Opus call whose answer may
 * already be stale; the latest wanted request is sent when the running one ends.
 */
export function createRedrafter<D>(opts: {
  run: (req: DraftRequest) => Promise<D | null>;
  apply: (req: DraftRequest, draft: D) => void;
  delayMs?: number;
  timers?: { set: (fn: () => void, ms: number) => Timer; clear: (t: Timer) => void };
}) {
  const delayMs = opts.delayMs ?? REDRAFT_DELAY_MS;
  const timers = opts.timers ?? { set: (fn: () => void, ms: number) => setTimeout(fn, ms), clear: (t: Timer) => clearTimeout(t) };
  let wanted: DraftRequest | null = null;
  let timer: Timer | null = null;
  let running: DraftRequest | null = null;

  const same = (a: DraftRequest | null, b: DraftRequest | null) => !!a && !!b && a.listingId === b.listingId && a.offer === b.offer && a.item === b.item;

  function fire(): void {
    timer = null;
    if (running || !wanted) return; // sent when the running request ends
    const req = wanted;
    running = req;
    void opts.run(req).then(
      (draft) => finish(req, draft),
      () => finish(req, null),
    );
  }

  function finish(req: DraftRequest, draft: D | null): void {
    running = null;
    if (draft !== null && same(req, wanted)) {
      wanted = null;
      opts.apply(req, draft);
      return;
    }
    // The buyer moved on while this one ran: send the latest now, unless its debounce is still running.
    if (wanted && !same(req, wanted) && timer === null) fire();
  }

  return {
    /**
     * Asks for a draft after the offer has stayed still for the delay (0 sends it at once).
     * @param req The listing and offer.
     * @param delay Override for this request, e.g. 0 when the sheet opens.
     */
    request(req: DraftRequest, delay: number = delayMs): void {
      wanted = req;
      if (timer !== null) timers.clear(timer);
      timer = delay <= 0 ? null : timers.set(fire, delay);
      if (delay <= 0) fire();
    },
    /** Drops the pending request; a running one finishes but is not shown. */
    cancel(): void {
      wanted = null;
      if (timer !== null) timers.clear(timer);
      timer = null;
    },
  };
}

/** What the sheet holds, as far as the re-draft rules care. */
export type SheetText = { buyEdited: boolean; buyMsg: string };

/**
 * Whether the message box holds the buyer's own words: they typed in it (over the template or over
 * Loopy's draft). Loopy's untouched draft and the untouched template are not the buyer's.
 * @param sheet buyEdited and buyMsg from State.
 * @param shownMessage The text of Loopy's draft shown for this listing, or null.
 */
export function buyerWroteIt(sheet: SheetText, shownMessage: string | null): boolean {
  return sheet.buyEdited && sheet.buyMsg !== shownMessage;
}

/**
 * What to do when the buyer changes the offer.
 * @param sheet buyEdited and buyMsg from State.
 * @param shown Loopy's draft shown for this listing (its message and offer), or null.
 * @param offer The new offer.
 * @returns revert: put the template back (Loopy's untouched draft names the old offer); redraft: ask
 *   Loopy for the new offer. The buyer's own words are never replaced, so neither happens then.
 */
export function onOfferChange(sheet: SheetText, shown: { message: string; offer: number } | null, offer: number): { revert: boolean; redraft: boolean } {
  if (buyerWroteIt(sheet, shown ? shown.message : null)) return { revert: false, redraft: false };
  const revert = !!shown && shown.offer !== offer && sheet.buyEdited;
  return { revert, redraft: !shown || shown.offer !== offer };
}

/**
 * Whether a draft that just arrived may be shown.
 * @param now The sheet now: open or not, the offer, the text.
 * @param shownMessage The text of Loopy's draft currently shown for this listing, or null.
 * @param draftOffer The offer the draft was written for.
 */
export function mayShowDraft(now: SheetText & { sheet: string; offer: number }, shownMessage: string | null, draftOffer: number): boolean {
  return now.sheet === 'buy' && now.offer === draftOffer && !buyerWroteIt(now, shownMessage);
}
