// Simulated replies from the other side of a deal. This phase only: the prototype fakes them with timers.
// Ported from design/Final-P0.dc.html with the same delays and conditions. Later, real replies replace these.
// Real-only mode: they answer only for the demo sellers' Sample listings. A real student's listing never
// gets a reply they did not give: a real seller answers in their own Loopy inbox (B2). With a backend a
// simulated step is saved as the demo seller's (the database allows that for demo sellers only).

import type { Item } from './mock';
import type { Actions } from './actions';
import { dealOutcome, isSampleListing } from './api';

/**
 * The prototype's simulated seller reply after sendBuy: 2.2 s later the seller counters ($1 more,
 * capped at the price) or accepts.
 * Backend rules: if Safety held your message (api.ts dealOutcome), the seller never saw it, so no reply
 * comes; and only a demo seller's Sample listing gets a simulated reply.
 * @param a The actions.
 * @param buyItem The listing.
 * @param off Your offer.
 */
export function simOfferReply(a: Actions, buyItem: Item, off: number) {
  const id = buyItem.id;
  if (!isSampleListing(id)) return;
  a.later(2200, function () { void dealOutcome(id).then(function (held) { if (!held) { reply(); } }); });
  const reply = function () { const d = a.get().deals[id]; if (d && d.stage === 'sent') { if (off < buyItem.price - 1) { a.setDeal(id, { stage: 'counter', counter: Math.min(buyItem.price, off + 1) }, 'counter'); a.say(buyItem.seller.split(' ')[0] + ' countered $' + Math.min(buyItem.price, off + 1) + '.'); } else { a.setDeal(id, { stage: 'accepted', price: off }, 'accept'); a.say(buyItem.seller.split(' ')[0] + ' accepted. Confirm the meetup.'); } } };
}

/**
 * The prototype's simulated reply after keepOffer: 1.8 s later the seller accepts your offer.
 * Only on a demo seller's Sample listing (a real seller's counter would be real, and theirs to answer).
 * @param a The actions.
 * @param id The listing id.
 * @param offer The offer you kept.
 */
export function simKeepOffer(a: Actions, id: string, offer: number) {
  if (!isSampleListing(id)) return;
  a.later(1800, function () { a.setDeal(id, { stage: 'accepted', price: offer }, 'accept'); a.say('They accepted $' + offer + '. Confirm the meetup.'); });
}

/**
 * The prototype's simulated reply after sellerSend: 2 s after you approve Loopy's reply, Leo accepts $22.
 * @param a The actions.
 */
export function simLeoAccepts(a: Actions) {
  a.later(2000, function () { a.set({ leo: 'booked' }); a.say('Leo accepted $22. Meetup Thu 2:30 PM at Fiterman.'); });
}
