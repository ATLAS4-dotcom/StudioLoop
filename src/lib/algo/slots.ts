// Free-time overlap: the meetup slots a buyer and a seller share.
// Same output as the prototype's slotsFor() in design/Final-P0.dc.html, including its quirks:
// slots follow the seller's order, at most two, 11 AM shows as 11:15, spots rotate in list order.
// Pure and deterministic: the browser (buy sheet) and the server (Loopy's find_meetup_slots) both use it.
// With a backend the dates are real (weekDates): the server labels each slot with the next date its
// weekday falls on. The prototype's fixed week (DATES, Dec 7–11) is the default for the pure demo.

import { DATES, SPOTS } from '../mock';
import type { Slot } from '../state';

export type FreeMap = Record<string, number | boolean>;

/**
 * The label for a free-grid key, exactly as the prototype writes it (11 AM shows as 11:15).
 * @param key "day-hour": day indexes DATES (Mon–Fri), hour is 24-hour.
 * @param dates The label of each weekday (Mon–Fri); the prototype's fixed week by default.
 * @returns e.g. "Tue, Dec 8 · 12:30 PM".
 */
export function slotWhen(key: string, dates: string[] = DATES): string {
  const d = Number(key.split('-')[0]), h = Number(key.split('-')[1]);
  return dates[d] + ' · ' + (h > 12 ? h - 12 : h) + ':' + (h === 11 ? '15' : '30') + (h >= 12 ? ' PM' : ' AM');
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
 * @param dates The label of each weekday (Mon–Fri); the prototype's fixed week by default.
 * @returns Slots with key, when and where.
 */
export function overlapSlots(buyerFree: FreeMap, sellerKeys: string[], spots: string[] = SPOTS, max = 2, dates: string[] = DATES): Slot[] {
  const out: Slot[] = [];
  if (spots.length === 0) return out;
  sellerKeys.forEach(function (k) {
    if (isSlotKey(k) && buyerFree[k]) { out.push({ key: k, when: slotWhen(k, dates), where: spots[out.length % spots.length] }); }
  });
  return out.slice(0, max);
}

/** The real week the meetup slots fall in: a label and an ISO date per weekday, and the days in date order. */
export type Week = { labels: string[]; iso: string[]; order: number[] };

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * The next date of each weekday (Mon–Fri) from tomorrow on, in New York time (BMCC's), so a slot never
 * falls on a day that has already started and never shows the prototype's fixed Dec 7–11.
 * @param now The current time.
 * @returns labels[d] like "Wed, Dec 9" and iso[d] like "2026-12-09" for free-grid day d (0 = Mon), and
 *   order: the five days in the order their dates come (e.g. Thu, Fri, Mon, Tue, Wed on a Wednesday).
 */
export function weekDates(now: Date): Week {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(now);
  const part = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const today = Date.UTC(part('year'), part('month') - 1, part('day'));
  const week: Week = { labels: [], iso: [], order: [] };
  for (let ahead = 1; ahead <= 7; ahead++) {
    const date = new Date(today + ahead * 86_400_000);
    const dow = date.getUTCDay();
    if (dow === 0 || dow === 6) continue;
    const d = dow - 1;
    week.labels[d] = WEEKDAY[dow] + ', ' + MONTH[date.getUTCMonth()] + ' ' + date.getUTCDate();
    week.iso[d] = date.toISOString().slice(0, 10);
    week.order.push(d);
  }
  return week;
}

/**
 * Free-grid keys sorted by when they next happen (date, then hour), so the soonest shared hour comes first.
 * @param keys "day-hour" keys.
 * @param week From weekDates().
 */
export function byDate(keys: string[], week: Week): string[] {
  const rank = (k: string) => week.order.indexOf(Number(k.split('-')[0])) * 100 + Number(k.split('-')[1]);
  return keys.filter(isSlotKey).slice().sort((a, b) => rank(a) - rank(b));
}
