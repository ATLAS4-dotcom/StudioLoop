// Simulated replies from the other side of a deal. This phase only: the prototype fakes them with timers.
// Ported from design/Final-P0.dc.html with the same delays and conditions. Later, real replies replace these.

import type { Item } from './mock';
import type { Actions } from './actions';

// sendBuy: 2.2 s after you send, the seller counters ($1 more, capped at the price) or accepts.
export function simOfferReply(a: Actions, buyItem: Item, off: number) {
  const id = buyItem.id;
  a.later(2200, function () { const d = a.get().deals[id]; if (d && d.stage === 'sent') { if (off < buyItem.price - 1) { a.setDeal(id, { stage: 'counter', counter: Math.min(buyItem.price, off + 1) }); a.say(buyItem.seller.split(' ')[0] + ' countered $' + Math.min(buyItem.price, off + 1) + '.'); } else { a.setDeal(id, { stage: 'accepted', price: off }); a.say(buyItem.seller.split(' ')[0] + ' accepted. Confirm the meetup.'); } } });
}
