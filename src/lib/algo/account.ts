// What the app state says about the user, as database rows (profiles, free_times).
// Pure: the browser sync (src/lib/account.ts) and the tests use it.

import { LOGIN_RE } from '../mock';
import type { State } from '../state';
import { isSlotKey } from './slots';

export type ProfileWrite = {
  display_name: string; ini: string; college: string; cuny_email: string | null;
  first_name: string; last_name: string; major: string; why: string[]; interests: string[]; notif: State['notif'];
};

export type AccountState = Pick<State, 'first' | 'last' | 'major' | 'college' | 'email' | 'why' | 'interests' | 'notif' | 'free'>;

/**
 * The profiles row for the onboarding answers in state.
 * @param st The account fields of the app state.
 * @returns The columns the browser may write. display_name and initials follow the prototype's rules
 *   ("Jasmine R.", "JR"). An email that is not a CUNY Login address is stored as null, because the
 *   database CHECK would reject it and fail the whole save.
 */
export function profileFromState(st: AccountState): ProfileWrite {
  const first = (st.first || '').trim(), last = (st.last || '').trim(), email = (st.email || '').trim();
  // Same as the prototype: "Jasmine R." on cards, initials from first and last name ("J" if both are empty).
  const display = ((first || 'You') + (last ? ' ' + last.charAt(0).toUpperCase() + '.' : '')).slice(0, 60);
  const ini = ((first || 'J').charAt(0) + last.charAt(0)).toUpperCase();
  return {
    display_name: display, ini, college: st.college, cuny_email: LOGIN_RE.test(email) ? email.toLowerCase() : null,
    first_name: first.slice(0, 60), last_name: last.slice(0, 60), major: st.major, why: st.why.slice(), interests: st.interests.slice(), notif: { ...st.notif },
  };
}

/**
 * The free_times rows for the free-hours grid.
 * @param free Grid keys "day-hour" mapped to on/off.
 * @returns Sorted {day, hour} rows for the hours that are on. Anything outside Mon–Fri, 10 AM–3 PM is
 *   dropped here, so the database CHECKs never reject a save.
 */
export function freeRowsFromState(free: State['free']): { day: number; hour: number }[] {
  return Object.keys(free)
    .filter((k) => free[k] && isSlotKey(k))
    .map((k) => ({ day: Number(k.split('-')[0]), hour: Number(k.split('-')[1]) }))
    .filter((r) => r.hour >= 10 && r.hour <= 15)
    .sort((a, b) => a.day - b.day || a.hour - b.hour);
}
