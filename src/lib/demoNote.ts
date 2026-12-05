// "About this demo" (T4): the list of what this build simulates. It replaced the always-on Demo mode
// pill. It opens by itself once per account, the first time a signed-in student reaches the app after
// onboarding, and again whenever they tap Studio → Settings → About this demo. Closing the automatic
// card is remembered in localStorage per account id, so it never comes back on that device.
// Whether it is open is shell UI state, kept here rather than in State (the state shape is the prototype's).

import type { Screen } from './state';

// The screens where the card may appear by itself: the three tabs, never mid-flow or on a sheet.
const HOME_SCREENS: Screen[] = ['feed', 'loopy', 'studio'];
const KEY_PREFIX = 'studioloop.demoNoteSeen.';

/**
 * Whether the card should open by itself now.
 * @param input.signed Whether onboarding is finished (State.signed).
 * @param input.screen The current screen.
 * @param input.sheet The open sheet, "" for none.
 * @param input.accountId The account's id (the profile id with a backend, "demo" without), or null
 *   while it is not known yet: then it waits, so the dismissal is filed under the right account.
 * @param input.seen Whether this account already closed the card.
 * @returns true only for a signed-in account that hasn't closed it, on a tab with no sheet open.
 */
export function shouldShowDemoNote(input: { signed: boolean; screen: Screen; sheet: string; accountId: string | null; seen: boolean }): boolean {
  return input.signed && !!input.accountId && !input.seen && !input.sheet && HOME_SCREENS.indexOf(input.screen) >= 0;
}

/**
 * Whether this account already closed the card on this device.
 * @param accountId The account's id.
 * @param storage localStorage, or null where there is none (server render, private mode errors).
 */
export function demoNoteSeen(accountId: string, storage: Pick<Storage, 'getItem'> | null): boolean {
  try {
    return !!storage && storage.getItem(KEY_PREFIX + accountId) === '1';
  } catch {
    return false;
  }
}

/**
 * Remembers that this account closed the card, so it never opens by itself again on this device.
 * @param accountId The account's id.
 * @param storage localStorage, or null where there is none.
 */
export function rememberDemoNoteSeen(accountId: string, storage: Pick<Storage, 'setItem'> | null): void {
  try {
    storage?.setItem(KEY_PREFIX + accountId, '1');
  } catch {
    // Storage full or blocked: the card may show once more next time, which is harmless.
  }
}

// ---------- opening it from Settings ----------
// Settings is a ported screen that talks only to view(); view() calls openDemoNote(), and the shell's
// AboutDemo component listens here.
let openRequested = false;
const listeners = new Set<() => void>();

/** Opens the list (Settings → About this demo). */
export function openDemoNote(): void {
  openRequested = true;
  listeners.forEach((l) => l());
}

/** Clears the open request once the shell has shown the list. */
export function closeDemoNote(): void {
  openRequested = false;
  listeners.forEach((l) => l());
}

/** Whether the list was asked for from Settings and is still open. */
export function demoNoteRequested(): boolean {
  return openRequested;
}

/**
 * Subscribes to open and close requests (for useSyncExternalStore).
 * @param listener Called on every change.
 * @returns The unsubscribe function.
 */
export function subscribeDemoNote(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

// ---------- what the card lists ----------
// Written from what the code still simulates; keep it in step with the code.
const SIMULATED_WITH_DEMO = [
  'Your college, unless you sign in with a BMCC student email (@stu-mail.bmcc.cuny.edu or @stu.bmcc.cuny.edu). Other CUNY emails show “CUNY verified”.',
  'Seller replies: counter-offers, acceptances, meetup confirmations, and Leo’s and Maya’s messages.',
  'Handoff code: sellers can’t enter it in the app yet.',
  'The sample students on Discover, marked Sample: their listings, their ratings and Maya’s Studio.',
  'Custom orders and Maya’s quote.',
  'Questions to sellers, reports and blocks: nobody receives them yet.',
  'The “photos found online” check.',
  'Bookstore prices and library reserves.',
  'Share links, notifications and “Loopy is watching” alerts.',
  'Your profile photo: it stays on this device.',
  'Views and saves on your listings: nothing counts them yet, so they show 0.',
  'Safety review: no moderator approves held listings yet, so they stay in review.',
];

// Real-only mode: no sample students, no simulated replies, no photos-online claim, and no bookstore or
// library line (those unverified prices are demo data and no longer show). Since B2 sellers answer
// offers in Loopy and meetup times come from both students' free hours, so neither is listed; the
// handoff code on the meetup ticket is still a fixed number nobody can enter.
const SIMULATED_REAL_ONLY = [
  SIMULATED_WITH_DEMO[0],
  'Handoff code: sellers can’t enter it in the app yet.',
  'Questions to sellers, reports and blocks: nobody receives them yet.',
  'Share links, notifications and “Loopy is watching” alerts.',
  'Your profile photo: it stays on this device.',
  'Views and saves on your listings: nothing counts them yet, so they show 0.',
  'Safety review: no moderator approves held listings yet, so they stay in review.',
];

/**
 * The lines of "About this demo".
 * @param demoOn Whether the demo sellers are switched on (api.ts demoSellersOn()).
 * @returns The prototype-era list while they are on; with them off, a list with no sample people.
 */
export function demoNoteItems(demoOn: boolean): string[] {
  return demoOn ? SIMULATED_WITH_DEMO : SIMULATED_REAL_ONLY;
}
