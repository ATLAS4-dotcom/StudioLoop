'use client';

// "About this demo" (T4, approved exception): the list of what this build simulates, drawn by the app
// shell above the screens, not inside any ported screen. It replaced the always-on "Demo mode" pill.
// It opens by itself once per account after onboarding (closing it is remembered per account in
// localStorage, see src/lib/demoNote.ts) and whenever Studio → Settings → About this demo is tapped.
// The list (demoNoteItems in src/lib/demoNote.ts) follows the demo switch: with the demo sellers off it
// names no sample people. Keep it in step with what the code still simulates.

import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Screen } from '@/lib/state';
import { closeDemoNote, demoNoteItems, demoNoteRequested, demoNoteSeen, rememberDemoNoteSeen, shouldShowDemoNote, subscribeDemoNote } from '@/lib/demoNote';
import { backendConfigured } from '@/lib/supabase/configured';
import { demoSellersOn } from '@/lib/api';

const REAL = 'Real: your CUNY email sign-in (a 6-digit code), your account, interests and free times, the makers you follow, photo uploads and removals, Loopy’s listing drafts and messages, the Safety checks, the listings you publish at the price you set, your Studio (your listings, sales and ratings), and your deals and messages, saved in Supabase.';

// localStorage, where there is one (never during the server render).
const storage = () => (typeof window !== 'undefined' ? window.localStorage : null);

/**
 * The "About this demo" card.
 * @param props.signed, props.screen, props.sheet From State: it opens by itself only on a tab, with no sheet.
 * @param props.accountId The account the dismissal is remembered for (profile id; "demo" without a backend),
 *   or null while it is not known yet.
 * @returns The card when open (Close or Escape closes it), otherwise nothing.
 */
export function AboutDemo({ signed, screen, sheet, accountId }: { signed: boolean; screen: Screen; sheet: string; accountId: string | null }) {
  const requested = useSyncExternalStore(subscribeDemoNote, demoNoteRequested, () => false);
  // The server can't read localStorage, so it renders the card as already seen: no hydration mismatch.
  const seenBefore = useSyncExternalStore(subscribeDemoNote, () => !accountId || demoNoteSeen(accountId, storage()), () => true);
  const [closedFor, setClosedFor] = useState<string | null>(null);
  const auto = shouldShowDemoNote({ signed, screen, sheet, accountId, seen: seenBefore || closedFor === accountId });
  const open = requested || auto;

  const close = () => {
    if (accountId) { rememberDemoNoteSeen(accountId, storage()); setClosedFor(accountId); }
    closeDemoNote();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (accountId) { rememberDemoNoteSeen(accountId, storage()); setClosedFor(accountId); }
      closeDemoNote();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, accountId]);

  if (!open) return null;
  return (
    <div className="glass demo-panel" id="demo-list" role="region" aria-label="About this demo">
      <div className="between"><span className="flabel">Simulated in this demo</span><button type="button" className="link" onClick={close}>Close</button></div>
      <ul className="demo-list">
        {demoNoteItems(demoSellersOn()).map((text) => (<li className="meta" key={text}>{text}</li>))}
      </ul>
      {backendConfigured() && (<div className="meta" style={{ color: 'var(--ink)' }}>{REAL}</div>)}
    </div>
  );
}
