'use client';

// The prototype's single state object, as a useReducer store.
// set(patch) = this.setState({...}); set(fn) = this.setState(function (p) {...}).
// get() = this.state (latest committed state, read inside timers).
// later(ms, fn) = this.later(); timers are cleared on unmount (componentWillUnmount).

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import { initialState, type State } from './state';

export type Patch = Partial<State> | ((s: State) => Partial<State>);

export type Store = {
  state: State;
  get: () => State;
  set: (p: Patch) => void;
  later: (ms: number, fn: () => void) => void;
  clearTimers: () => void;
};

function reducer(s: State, p: Patch): State {
  return { ...s, ...(typeof p === 'function' ? p(s) : p) };
}

const StoreContext = createContext<Store | null>(null);

// init: development-only starting state from ?screen= / ?jump= / ?state= (see devStart.ts). Otherwise fresh().
export function StoreProvider({ init, children }: { init?: State; children: ReactNode }) {
  const [state, set] = useReducer(reducer, init, (i) => i || initialState());
  const stateRef = useRef(state);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const list = timers.current;
    return () => {
      list.forEach((t) => clearTimeout(t));
    };
  }, []);

  const get = useCallback(() => stateRef.current, []);
  const later = useCallback((ms: number, fn: () => void) => {
    timers.current.push(setTimeout(fn, ms));
  }, []);
  const clearTimers = useCallback(() => {
    timers.current.forEach((t) => clearTimeout(t));
    timers.current.length = 0;
  }, []);

  const store = useMemo<Store>(() => ({ state, get, set, later, clearTimers }), [state, get, later, clearTimers]);
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const s = useContext(StoreContext);
  if (!s) throw new Error('useStore must be used inside <StoreProvider>');
  return s;
}
