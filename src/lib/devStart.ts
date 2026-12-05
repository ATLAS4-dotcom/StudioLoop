// Development only: the starting state for ?screen=, ?jump= and ?state= (PORT-SPEC §2).
// Stands in for the prototype's demo panel, which is not rendered:
// - ?screen=<key>  opens that screen; signs in first unless it is a welcome, onboarding or sign-in screen.
// - ?jump=<k>      runs the prototype's own jump(k) (the 8 "Demo journeys" Go buttons).
// - ?state=<ds>    the data-state switch (empty | loading | error), applied last like the panel's.
// Built on the server so the server HTML already shows that screen and hydration matches.

import { makeActions } from './actions';
import { initialState, type DataState, type Screen, type State } from './state';
import type { Patch } from './store';

const SCREENS: Screen[] = ['welcome', 'create', 'verify', 'about', 'why', 'interests', 'free', 'notify', 'login', 'feed', 'item', 'maker', 'loopy', 'deal', 'ticket', 'studio', 'post1', 'post2', 'post3', 'posted', 'manage', 'settings'];
const SIGNED_OUT: Screen[] = ['welcome', 'create', 'verify', 'about', 'why', 'interests', 'free', 'notify', 'login'];
const JUMPS = ['signup', 'course', 'send', 'counter', 'rated', 'reply', 'post', 'safety'];
const STATES: DataState[] = ['empty', 'loading', 'error'];

type Params = { [key: string]: string | string[] | undefined };

function one(p: Params, k: string): string {
  const v = p[k];
  return typeof v === 'string' ? v : '';
}

export function devStart(params: Params): State | undefined {
  const screen = one(params, 'screen'), jump = one(params, 'jump'), ds = one(params, 'state');
  if (!screen && !jump && !ds) return undefined;
  let s = initialState();
  const get = () => s;
  const set = (p: Patch) => { s = { ...s, ...(typeof p === 'function' ? p(s) : p) }; };
  const a = makeActions({ get, set, later: () => {}, clearTimers: () => {} });
  if ((SCREENS as string[]).indexOf(screen) >= 0) { set({ signed: (SIGNED_OUT as string[]).indexOf(screen) < 0, screen: screen as Screen }); }
  if (JUMPS.indexOf(jump) >= 0) { a.jump(jump); }
  if ((STATES as string[]).indexOf(ds) >= 0) { set({ ds: ds as DataState }); }
  return s;
}
