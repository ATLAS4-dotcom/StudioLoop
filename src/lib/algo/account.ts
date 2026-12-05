// What the app state says about the user, as database rows (profiles, free_times).
// Pure: the browser sync (src/lib/account.ts) and the tests use it.

import type { State } from '../state';
import { isSlotKey } from './slots';

export type ProfileWrite = {
  display_name: string; ini: string; college: string;
  first_name: string; last_name: string; major: string; why: string[]; interests: string[]; notif: State['notif'];
};

export type AccountState = Pick<State, 'first' | 'last' | 'major' | 'college' | 'email' | 'why' | 'interests' | 'notif' | 'free'>;

/**
 * The profiles row for the onboarding answers in state.
 * @param st The account fields of the app state.
 * @returns The columns the browser may write. display_name and initials follow the prototype's rules
 *   ("Jasmine R.", "JR"). The email is not among them: since B1 the database fills cuny_email in from
 *   the verified address in the user's signed token, so a browser can't claim an address it doesn't own.
 */
export function profileFromState(st: AccountState): ProfileWrite {
  const first = (st.first || '').trim(), last = (st.last || '').trim();
  // Same as the prototype: "Jasmine R." on cards, initials from first and last name ("J" if both are empty).
  const display = ((first || 'You') + (last ? ' ' + last.charAt(0).toUpperCase() + '.' : '')).slice(0, 60);
  const ini = ((first || 'J').charAt(0) + last.charAt(0)).toUpperCase();
  return {
    display_name: display, ini, college: st.college,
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

/** The answer of GET /api/account (see src/server/account.ts). */
export type SavedAccount = {
  profile: {
    first_name: string | null; last_name: string | null; major: string | null; college: string;
    why: string[]; interests: string[]; notif: State['notif'];
  } | null;
  free: { day: number; hour: number }[];
};

/**
 * The app state for a saved account, after an emailed code signed the user in.
 * @param saved The account as GET /api/account returned it.
 * @param email The verified address the user signed in with.
 * @returns The onboarding fields to put back in state, or null when there is nothing to restore
 *   (no profile, or one without a first name, i.e. onboarding never finished): the user then
 *   goes through onboarding instead.
 */
export function stateFromAccount(saved: SavedAccount, email: string): AccountState | null {
  const p = saved.profile;
  if (!p || !(p.first_name || '').trim()) return null;
  const free: State['free'] = {};
  for (const r of saved.free) if (isSlotKey(r.day + '-' + r.hour)) free[r.day + '-' + r.hour] = 1;
  return {
    first: p.first_name || '', last: p.last_name || '', major: p.major || 'Undecided', college: p.college, email,
    why: p.why.slice(), interests: p.interests.slice(), notif: { ...p.notif }, free,
  };
}
