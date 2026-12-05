// Free-time overlap: the meetup slots a buyer and a seller share.
// Same output as the prototype's slotsFor() in design/Final-P0.dc.html, including its quirks:
// slots follow the seller's order, at most two, 11 AM shows as 11:15, spots rotate in list order.
// Pure and deterministic: the browser (buy sheet) and the server (Loopy's find_meetup_slots) both use it.

import { DATES, SPOTS } from '../mock';
import type { Slot } from '../state';

export type FreeMap = Record<string, number | boolean>;

/**
 * The label for a free-grid key, exactly as the prototype writes it (11 AM shows as 11:15).
 * @param key "day-hour": day indexes DATES (Mon–Fri), hour is 24-hour.
 * @returns e.g. "Tue, Dec 8 · 12:30 PM".
 */
export function slotWhen(key: string): string {
  const d = Number(key.split('-')[0]), h = Number(key.split('-')[1]);
  return DATES[d] + ' · ' + (h > 12 ? h - 12 : h) + ':' + (h === 11 ? '15' : '30') + (h >= 12 ? ' PM' : ' AM');
}

/**
 * Whether a string is a valid free-grid key ("day-hour", day 0–4, hour 0–23).
 * Keys come from the browser and from Claude's tool calls, so they are checked before use.
 */
export function isSlotKey(key: string): boolean {
  const m = /^(\d)-(\d{1,2})$/.exec(key);
  return !!m && Number(m[1]) < DATES.length && Number(m[2]) >= 0 && Number(m[2]) <= 23;
}

/**
 * The meetup slots a buyer and a seller share: the seller's free keys, in the seller's order, that the
 * buyer also marked free. Matches the prototype's slotsFor() exactly (a test checks 500 random calendars).
 * @param buyerFree The buyer's free grid.
 * @param sellerKeys The seller's free keys, in order.
 * @param spots Campus meetup spots in display order; only these places are ever suggested.
 * @param max How many slots to return (2, like the buy sheet).
 * @returns Slots with key, when and where.
 */
export function overlapSlots(buyerFree: FreeMap, sellerKeys: string[], spots: string[] = SPOTS, max = 2): Slot[] {
  const out: Slot[] = [];
  if (spots.length === 0) return out;
  sellerKeys.forEach(function (k) {
    if (isSlotKey(k) && buyerFree[k]) { out.push({ key: k, when: slotWhen(k), where: spots[out.length % spots.length] }); }
  });
  return out.slice(0, max);
}
