// Simulated replies from the other side of a deal. This phase only: the prototype fakes them with timers.
// Ported from design/Final-P0.dc.html with the same delays and conditions. Later, real replies replace these.

import type { Item } from './mock';
import type { Actions } from './actions';
import { dealOutcome } from './api';

/**
 * The prototype's simulated seller reply after sendBuy: 2.2 s later the seller counters ($1 more,
 * capped at the price) or accepts.
 * Backend rule: if Safety held your message (api.ts dealOutcome), the seller never saw it, so no reply comes.
 * @param a The actions.
 * @param buyItem The listing.
 * @param off Your offer.
 */
export function simOfferReply(a: Actions, buyItem: Item, off: number) {
  const id = buyItem.id;
  a.later(2200, function () { void dealOutcome(id).then(function (held) { if (!held) { reply(); } }); });
  const reply = function () { const d = a.get().deals[id]; if (d && d.stage === 'sent') { if (off < buyItem.price - 1) { a.setDeal(id, { stage: 'counter', counter: Math.min(buyItem.price, off + 1) }); a.say(buyItem.seller.split(' ')[0] + ' countered $' + Math.min(buyItem.price, off + 1) + '.'); } else { a.setDeal(id, { stage: 'accepted', price: off }); a.say(buyItem.seller.split(' ')[0] + ' accepted. Confirm the meetup.'); } } };
}

/**
 * The prototype's simulated reply after keepOffer: 1.8 s later the seller accepts your offer.
 * @param a The actions.
 * @param id The listing id.
 * @param offer The offer you kept.
 */
export function simKeepOffer(a: Actions, id: string, offer: number) {
  a.later(1800, function () { a.setDeal(id, { stage: 'accepted', price: offer }); a.say('They accepted $' + offer + '. Confirm the meetup.'); });
}

/**
 * The prototype's simulated reply after sellerSend: 2 s after you approve Loopy's reply, Leo accepts $22.
 * @param a The actions.
 */
export function simLeoAccepts(a: Actions) {
  a.later(2000, function () { a.set({ leo: 'booked' }); a.say('Leo accepted $22. Meetup Thu 2:30 PM at Fiterman.'); });
}
