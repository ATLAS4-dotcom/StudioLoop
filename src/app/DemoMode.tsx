'use client';

// The "Demo mode" pill (approved exception): drawn by the app shell above every screen, not inside
// any ported screen. Tapping it lists what this build simulates, so nobody mistakes a scripted reply
// for the real thing. Its open/closed flag is local UI state, not part of State.

import { useEffect, useState } from 'react';

const SIMULATED = [
  'Your college, unless you sign in with a BMCC student email (@stu-mail.bmcc.cuny.edu or @stu.bmcc.cuny.edu). Other CUNY emails show “CUNY verified”.',
  'Seller replies: counter-offers, acceptances, Leo’s and Maya’s messages.',
  'The sample students on Discover, marked Sample: their listings and ratings.',
  'The “photos found online” check.',
  'Bookstore prices and library reserves.',
  'Share, notifications and “Loopy is watching” alerts.',
];

const REAL = 'Real: your CUNY email sign-in (a 6-digit code), your account and free times, the makers you follow, photo uploads, Loopy’s listing drafts and messages, the Safety checks, the listings you publish, your Studio (your listings, sales and ratings), and your deals and messages, saved in Supabase.';

/**
 * The shell's Demo mode pill and the list it opens.
 * @returns A small pill in the empty strip above the screens; Escape or "Close" closes the list.
 */
export function DemoMode() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button type="button" className="demo-pill" aria-expanded={open} aria-controls="demo-list" onClick={() => setOpen(!open)}>
        <span className="demo-dot" aria-hidden="true"></span> Demo mode
      </button>
      {open && (
        <div className="glass demo-panel" id="demo-list" role="region" aria-label="What Demo mode simulates">
          <div className="between"><span className="flabel">Simulated in this demo</span><button type="button" className="link" onClick={() => setOpen(false)}>Close</button></div>
          <ul className="demo-list">
            {SIMULATED.map((text) => (<li className="meta" key={text}>{text}</li>))}
          </ul>
          <div className="meta" style={{ color: 'var(--ink)' }}>{REAL}</div>
        </div>
      )}
    </>
  );
}
