// When the app reloads what other students change (v0.4.1): deals, Discover and your Studio.
// There is no Realtime yet (TECHNICAL.md §9), so the app polls, and refreshes when a screen opens or
// the window comes back into view. These rules are pure so they can be tested; App.tsx runs them.

import type { Screen } from './state';

/** What prompted a refresh: a screen opened, the poll's timer fired, or the window came back into view. */
export type RefreshEvent = 'open' | 'tick' | 'focus';

/** Which loads to run. */
export type RefreshPlan = { deals: boolean; listings: boolean; studio: boolean };

const DEAL_SCREENS: Screen[] = ['loopy', 'deal', 'ticket'];

/**
 * How often to poll on this screen: 5 s on an open deal, where the chat after booking lives (v0.5.1);
 * 15 s where the other side's moves show (Loopy, the ticket, Discover's new posts, Studio's sales);
 * else 60 s, which keeps the Loopy badge current.
 */
export function pollMs(screen: Screen): number {
  if (screen === 'deal') return 5_000;
  return DEAL_SCREENS.includes(screen) || screen === 'feed' || screen === 'studio' ? 15_000 : 60_000;
}

/**
 * The loads to run for one event on one screen.
 * - A screen opening loads what it shows: Loopy, a deal or the ticket their deals, Discover its
 *   listings, Studio itself.
 * - The poll reloads your deals (for the Loopy badge, and refreshDeals reloads Discover and Studio
 *   when a deal changed stage) and, on Discover, its listings, so a classmate's new post shows up.
 * - The window coming back into view (another app, another window, a phone unlocked) reloads all three:
 *   anything may have changed while nobody was looking.
 * @param event What prompted it.
 * @param screen The screen on show.
 * @returns The loads to run.
 */
export function refreshPlan(event: RefreshEvent, screen: Screen): RefreshPlan {
  if (event === 'focus') return { deals: true, listings: true, studio: true };
  const onDiscover = screen === 'feed';
  if (event === 'tick') return { deals: true, listings: onDiscover, studio: false };
  return { deals: DEAL_SCREENS.includes(screen), listings: onDiscover, studio: screen === 'studio' };
}
