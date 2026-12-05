// The pure rules behind the deal screens (B2): Loopy's suggested counter, the seller's editable reply
// drafts, the status pills and the system lines for a closed deal. The database enforces the steps
// themselves (migration 20261208000000); this file only decides what the screens show and suggest.

import type { DealStage, Slot } from '../state';

/** How a cancelled deal ended: who cancelled it, or the system (no answer in 72 h, item booked by another). */
export type DealEnded = 'buyer' | 'seller' | 'expired' | 'sold';

/** The seller's three answers to an offer. */
export type SellerPick = 'accept' | 'counter' | 'decline';

const OPEN: DealStage[] = ['sent', 'counter', 'accepted'];

/**
 * Loopy's suggested counter: halfway between the offer and the asking price, rounded up (the prototype's
 * $34 on Andre's $35 book for a $33 offer, $22 on Leo's $24 hat for $20).
 * @param offer The buyer's offer.
 * @param price The asking price.
 * @returns The suggestion, or null when the offer already meets the asking price (nothing to counter).
 */
export function suggestCounter(offer: number, price: number): number | null {
  if (offer >= price) return null;
  return Math.min(price, Math.max(offer + 1, Math.ceil((offer + price) / 2)));
}

/**
 * The answer Loopy preselects for the seller.
 * @param offer The buyer's offer.
 * @param price The asking price.
 * @param kept Whether the buyer already turned down a counter and kept their offer (then countering
 *   again would only loop, so Loopy suggests accepting).
 */
export function defaultPick(offer: number, price: number, kept: boolean): SellerPick {
  return kept || suggestCounter(offer, price) === null ? 'accept' : 'counter';
}

/**
 * Whether a counter is one the database accepts: above the offer, at most the asking price.
 * @param counter The seller's counter (0 when the field is empty).
 * @param offer The buyer's offer.
 * @param price The asking price.
 */
export function validCounter(counter: number, offer: number, price: number): boolean {
  return Number.isInteger(counter) && counter > offer && counter <= price;
}

/**
 * The day and time of a slot as the prototype's accept line says it ("Wed 12:30 PM").
 * @param when A slot label like "Wed, Dec 9 · 12:30 PM".
 */
export function shortWhen(when: string): string {
  const [day, time] = when.split(' · ');
  return day.split(',')[0] + ' ' + (time ?? '');
}

/**
 * Loopy's draft of the seller's reply, which the seller can edit before anything is sent.
 * @param pick Accept, counter or decline.
 * @param buyerFirst The buyer's first name.
 * @param amount The offer (accept) or the counter (counter).
 * @param slot The meetup slot the buyer picked, if any (an accept names it).
 * @returns The message text.
 */
export function sellerDraft(pick: SellerPick, buyerFirst: string, amount: number, slot?: Slot | null): string {
  if (pick === 'counter') return 'Hi ' + buyerFirst + '! Could you do $' + amount + '?';
  if (pick === 'decline') return 'Thanks, ' + buyerFirst + ', but I can’t take this offer.';
  const meet = slot && slot.when ? ' ' + shortWhen(slot.when) + ' at the ' + slot.where.toLowerCase() + ' works.' : '';
  return 'Deal at $' + amount + '.' + meet;
}

/**
 * Whether a deal may still be cancelled (by either side): only before the meetup is booked.
 * @param stage The deal's stage.
 */
export function canCancel(stage: DealStage): boolean {
  return OPEN.includes(stage);
}

/**
 * The stage to show for a deal read from the database: an offer or counter past its 72 hours is
 * shown as expired even before the server has closed it (expiry is checked on read).
 * @param stage The stored stage.
 * @param ended The stored reason, for a cancelled deal.
 * @param expiresAt The stored expiry (ISO), for an open offer or counter.
 * @param now The current time in ms.
 * @returns The stage and reason to show.
 */
export function stageOnRead(stage: DealStage, ended: DealEnded | null | undefined, expiresAt: string | null | undefined, now: number): { stage: DealStage; ended?: DealEnded } {
  if ((stage === 'sent' || stage === 'counter') && expiresAt && Date.parse(expiresAt) <= now) return { stage: 'cancelled', ended: 'expired' };
  return ended ? { stage, ended } : { stage };
}

/**
 * The system line under a closed deal, for the buyer or the seller.
 * @param stage 'declined' or 'cancelled' (anything else has none).
 * @param ended How a cancelled deal ended.
 * @param me Which side is reading.
 * @param other The other person's first name.
 * @returns The line, or '' for an open or finished deal.
 */
export function closedLine(stage: DealStage, ended: DealEnded | undefined, me: 'buyer' | 'seller', other: string): string {
  if (stage === 'declined') return me === 'seller' ? 'You declined this offer.' : other + ' declined your offer.';
  if (stage !== 'cancelled') return '';
  if (ended === 'sold') return 'Sold to another student';
  if (ended === 'expired') return 'No answer in 72 h, so this offer expired.';
  return ended === me ? 'You cancelled this deal.' : other + ' cancelled this deal.';
}

/**
 * The status pill of a deal you are selling (the prototype's Leo row: Offer, Replied, Meetup).
 * @param stage The stage to show.
 * @param ended How a cancelled deal ended.
 * @param rating The buyer's stars, once done.
 * @returns [label, pill class].
 */
export function sellerStatus(stage: DealStage, ended: DealEnded | undefined, rating?: number): [string, string] {
  if (stage === 'sent') return ['Offer', 'p-wait'];
  if (stage === 'counter' || stage === 'accepted') return ['Replied', 'p-ok'];
  if (stage === 'booked') return ['Meetup', 'p-ok'];
  if (stage === 'done') return ['Done ★' + (rating || 5), 'p-ok'];
  return [closedStatus(stage, ended), 'p-wait'];
}

/**
 * The pill of a closed deal, on either side.
 * @param stage 'declined' or 'cancelled'.
 * @param ended How a cancelled deal ended.
 */
export function closedStatus(stage: DealStage, ended: DealEnded | undefined): string {
  if (stage === 'declined') return 'Declined';
  if (ended === 'expired') return 'Expired';
  if (ended === 'sold') return 'Sold';
  return 'Cancelled';
}
