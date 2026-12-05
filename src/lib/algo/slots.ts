// Free-time overlap: the meetup slots a buyer and a seller share.
// Same output as the prototype's slotsFor() in design/Final-P0.dc.html, including its quirks:
// slots follow the seller's order, at most two, 11 AM shows as 11:15, spots rotate in list order.
// Pure and deterministic: the browser (buy sheet) and the server (Loopy's find_meetup_slots) both use it.

import { DATES, SPOTS } from '../mock';
import type { Slot } from '../state';

export type FreeMap = Record<string, number | boolean>;

// "d-h" key → "Tue, Dec 8 · 12:30 PM". d indexes DATES (Mon–Fri), h is a 24-hour hour.
export function slotWhen(key: string): string {
  const d = Number(key.split('-')[0]), h = Number(key.split('-')[1]);
  return DATES[d] + ' · ' + (h > 12 ? h - 12 : h) + ':' + (h === 11 ? '15' : '30') + (h >= 12 ? ' PM' : ' AM');
}

export function isSlotKey(key: string): boolean {
  const m = /^(\d)-(\d{1,2})$/.exec(key);
  return !!m && Number(m[1]) < DATES.length && Number(m[2]) >= 0 && Number(m[2]) <= 23;
}

// Keys the seller is free, in the seller's order, that the buyer also marked free.
// spots: campus meetup spots, in display order. Only these places are ever suggested.
export function overlapSlots(buyerFree: FreeMap, sellerKeys: string[], spots: string[] = SPOTS, max = 2): Slot[] {
  const out: Slot[] = [];
  if (spots.length === 0) return out;
  sellerKeys.forEach(function (k) {
    if (isSlotKey(k) && buyerFree[k]) { out.push({ key: k, when: slotWhen(k), where: spots[out.length % spots.length] }); }
  });
  return out.slice(0, max);
}
