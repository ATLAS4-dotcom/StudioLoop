// Tests for the free-time overlap, including a verbatim copy of the prototype's slotsFor() checked
// against 500 random calendars, so the server and the buy sheet always agree.

import { describe, expect, it } from 'vitest';
import { DATES, HOURS, SELLER_FREE, SPOTS } from '../mock';
import { initialState } from '../state';
import { slotsFor } from '../actions';
import { byDate, isSlotKey, overlapSlots, slotWhen, weekDates, type FreeMap } from './slots';

// Verbatim copy of slotsFor() from design/Final-P0.dc.html (before the refactor), as the reference.
function prototypeSlotsFor(free: FreeMap) {
  const out: { key: string; when: string; where: string }[] = [];
  SELLER_FREE.forEach(function (k) { if (free[k]) { const d = Number(k.split('-')[0]), h = Number(k.split('-')[1]); out.push({ key: k, when: DATES[d] + ' · ' + (h > 12 ? h - 12 : h) + ':' + (h === 11 ? '15' : '30') + (h >= 12 ? ' PM' : ' AM'), where: SPOTS[out.length % 3] }); } });
  return out.slice(0, 2);
}

describe('slotsFor (golden)', () => {
  it('gives the prototype’s two slots for the default free times', () => {
    expect(slotsFor(initialState().free)).toStrictEqual([
      { key: '1-12', when: 'Tue, Dec 8 · 12:30 PM', where: 'Library entrance, 2nd floor' },
      { key: '2-12', when: 'Wed, Dec 9 · 12:30 PM', where: 'Fiterman Hall lobby' },
    ]);
  });

  it('matches the prototype for 500 random calendars', () => {
    let seed = 42;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let n = 0; n < 500; n++) {
      const free: FreeMap = {};
      for (let d = 0; d < 5; d++) for (const h of HOURS) if (rnd() < 0.3) free[d + '-' + h] = rnd() < 0.5 ? 1 : true;
      expect(slotsFor(free)).toStrictEqual(prototypeSlotsFor(free));
    }
  });
});

describe('overlapSlots', () => {
  it('returns nothing when there is no shared hour', () => {
    expect(overlapSlots({ '0-10': 1 }, ['1-12', '2-12'])).toStrictEqual([]);
    expect(overlapSlots({}, SELLER_FREE)).toStrictEqual([]);
  });

  it('treats false and 0 as busy', () => {
    expect(overlapSlots({ '1-12': false, '2-12': 0, '2-13': 1 }, SELLER_FREE).map((s) => s.key)).toStrictEqual(['2-13']);
  });

  it('follows the seller’s order and caps the count', () => {
    const all: FreeMap = { '3-14': 1, '1-12': 1, '2-13': 1 };
    expect(overlapSlots(all, ['3-14', '2-13', '1-12']).map((s) => s.key)).toStrictEqual(['3-14', '2-13']);
    expect(overlapSlots(all, ['3-14', '2-13', '1-12'], SPOTS, 3)).toHaveLength(3);
  });

  it('rotates through the given spots and never invents a place', () => {
    const spots = ['A', 'B'];
    const free: FreeMap = { '0-10': 1, '0-11': 1, '0-12': 1 };
    expect(overlapSlots(free, ['0-10', '0-11', '0-12'], spots, 3).map((s) => s.where)).toStrictEqual(['A', 'B', 'A']);
    expect(overlapSlots(free, ['0-10'], [])).toStrictEqual([]);
  });

  it('skips malformed seller keys', () => {
    expect(overlapSlots({ '9-12': 1, 'x': 1, '1-12': 1 }, ['9-12', 'x', '1-12']).map((s) => s.key)).toStrictEqual(['1-12']);
  });
});

describe('slotWhen', () => {
  it('formats morning, noon, afternoon and the 11:15 quirk', () => {
    expect(slotWhen('0-10')).toBe('Mon, Dec 7 · 10:30 AM');
    expect(slotWhen('3-11')).toBe('Thu, Dec 10 · 11:15 AM');
    expect(slotWhen('2-12')).toBe('Wed, Dec 9 · 12:30 PM');
    expect(slotWhen('4-15')).toBe('Fri, Dec 11 · 3:30 PM');
  });

  it('validates keys', () => {
    expect(isSlotKey('4-15')).toBe(true);
    expect(isSlotKey('5-15')).toBe(false);
    expect(isSlotKey('1-24')).toBe(false);
    expect(isSlotKey('1-')).toBe(false);
  });
});

describe('weekDates (real meetup dates, New York time)', () => {
  it('from a Saturday: next Monday to Friday, in order', () => {
    const w = weekDates(new Date('2026-12-05T15:00:00Z'));
    expect(w.labels).toStrictEqual(['Mon, Dec 7', 'Tue, Dec 8', 'Wed, Dec 9', 'Thu, Dec 10', 'Fri, Dec 11']);
    expect(w.iso[0]).toBe('2026-12-07');
    expect(w.order).toStrictEqual([0, 1, 2, 3, 4]);
  });

  it('never today: on a Wednesday, Wednesday is next week’s', () => {
    const w = weekDates(new Date('2026-12-09T15:00:00Z'));
    expect(w.labels[2]).toBe('Wed, Dec 16');
    expect(w.order).toStrictEqual([3, 4, 0, 1, 2]);
  });

  it('uses New York’s date, not UTC’s: Friday 9 PM in New York is already Saturday in UTC', () => {
    const w = weekDates(new Date('2026-12-12T02:00:00Z')); // Fri, Dec 11, 9 PM EST
    expect(w.labels[0]).toBe('Mon, Dec 14');
    expect(w.labels[4]).toBe('Fri, Dec 18'); // not tonight's Friday
  });

  it('crosses a month, a year and the end of daylight time cleanly', () => {
    expect(weekDates(new Date('2026-12-30T15:00:00Z')).labels).toStrictEqual(['Mon, Jan 4', 'Tue, Jan 5', 'Wed, Jan 6', 'Thu, Dec 31', 'Fri, Jan 1']);
    expect(weekDates(new Date('2026-10-31T15:00:00Z')).iso).toStrictEqual(['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06']);
  });

  it('byDate puts the soonest shared hour first and drops bad keys', () => {
    const w = weekDates(new Date('2026-12-09T15:00:00Z'));
    expect(byDate(['0-12', '3-14', '3-10', '2-11', 'x'], w)).toStrictEqual(['3-10', '3-14', '0-12', '2-11']);
  });

  it('overlapSlots labels with the dates it is given', () => {
    const w = weekDates(new Date('2026-12-09T15:00:00Z'));
    expect(overlapSlots({ '3-10': 1 }, ['3-10'], ['Library entrance, 2nd floor'], 2, w.labels)).toStrictEqual([
      { key: '3-10', when: 'Thu, Dec 10 · 10:30 AM', where: 'Library entrance, 2nd floor' },
    ]);
  });
});
