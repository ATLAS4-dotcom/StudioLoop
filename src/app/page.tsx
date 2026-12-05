'use client';

// The prototype's phone, without the frame, the status bar or the left demo panel.
// Switches on state.screen exactly like design/Final-P0.dc.html (one route for now).

import { useEffect, useMemo, useRef } from 'react';
import { StoreProvider, useStore } from '@/lib/store';
import { makeActions } from '@/lib/actions';
import { view } from '@/lib/view';
import type { DataState } from '@/lib/state';
import { TabBar } from '@/components/TabBar';
import { Toast } from '@/components/Toast';
import { Welcome } from '@/screens/Welcome';

function App() {
  const { state, get, set, later, clearTimers } = useStore();
  const a = useMemo(() => makeActions({ get, set, later, clearTimers }), [get, set, later, clearTimers]);
  const v = view(state, a);
  const scrollRef = useRef<HTMLDivElement>(null);

  // componentDidUpdate in the prototype: scroll .scroll to the top whenever screen changes.
  useEffect(() => {
    if (scrollRef.current) { scrollRef.current.scrollTop = 0; }
  }, [state.screen]);

  // Development only: the prototype's data-state switch, read from ?state=empty|loading|error (PORT-SPEC §2).
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') return;
    const s = new URLSearchParams(window.location.search).get('state');
    if (s === 'empty' || s === 'loading' || s === 'error') { set({ ds: s as DataState }); }
  }, [set]);

  return (
    <div className="sl p0 app-root">
      <div className="phone app-phone" id="p0-phone">
        <div className="scroll" ref={scrollRef}>
          {/* ===== ONBOARDING ===== */}
          {v.sWelcome && <Welcome v={v} />}
        </div>
        {v.showTabs && <TabBar v={v} />}
        {v.toastOn && <Toast v={v} />}
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <StoreProvider>
      <App />
    </StoreProvider>
  );
}
