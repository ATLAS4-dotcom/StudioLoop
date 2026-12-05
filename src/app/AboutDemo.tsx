'use client';

// "About this demo" (T4, approved exception): the list of what this build simulates, drawn by the app
// shell above the screens, not inside any ported screen. It replaced the always-on "Demo mode" pill.
// It opens by itself once per account after onboarding (closing it is remembered per account in
// localStorage, see src/lib/demoNote.ts) and whenever Studio → Settings → About this demo is tapped.
// The list is written from what the code still simulates after B1; keep it in step with the code.

import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Screen } from '@/lib/state';
import { closeDemoNote, demoNoteRequested, demoNoteSeen, rememberDemoNoteSeen, shouldShowDemoNote, subscribeDemoNote } from '@/lib/demoNote';
import { backendConfigured } from '@/lib/supabase/configured';

const SIMULATED = [
  'Your college, unless you sign in with a BMCC student email (@stu-mail.bmcc.cuny.edu or @stu.bmcc.cuny.edu). Other CUNY emails show “CUNY verified”.',
  'Seller replies: counter-offers, acceptances, meetup confirmations, and Leo’s and Maya’s messages.',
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
        {SIMULATED.map((text) => (<li className="meta" key={text}>{text}</li>))}
      </ul>
      {backendConfigured() && (<div className="meta" style={{ color: 'var(--ink)' }}>{REAL}</div>)}
    </div>
  );
}
