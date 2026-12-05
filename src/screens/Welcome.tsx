import type { View } from '@/lib/view';
import { LogoMark, PinIcon, ShieldIcon, SparkleIcon, WordmarkLoop } from '@/components/icons';

// Port of <sc-if value="{{ sWelcome }}"> in design/Final-P0.dc.html. Reference: design/screens/01-welcome.png.
export function Welcome({ v }: { v: View }) {
  return (
    <div className="screen" style={{ paddingTop: 32, minHeight: 780 }}>
      <LogoMark />
      <span role="img" aria-label="studioloop" style={{ font: '700 34px/1 var(--font-display)', letterSpacing: '-0.035em', whiteSpace: 'nowrap' }}>studio l<WordmarkLoop />p</span>
      <p className="sub" style={{ fontSize: 17 }}>Buy, sell and trade with CUNY students. Every meetup for a purchase happens on campus.</p>
      <div style={{ flex: 1, minHeight: 24 }}></div>
      <div className="glass" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="row" style={{ gap: 16, alignItems: 'flex-start' }}><span className="dot" style={{ width: 40, height: 40, background: 'var(--accent-soft)', color: 'var(--accent-ink)' }}><SparkleIcon size={20} /></span><span><b>Post in under a minute</b><br /><span className="meta">Snap a photo. Loopy writes the listing and a fair price.</span></span></div>
        <div className="row" style={{ gap: 16, alignItems: 'flex-start' }}><span className="dot" style={{ width: 40, height: 40, background: 'var(--ok-soft)', color: 'var(--ok)' }}><ShieldIcon size={20} /></span><span><b>Verified CUNY students only</b><br /><span className="meta">Safety checks every account, listing and message.</span></span></div>
        <div className="row" style={{ gap: 16, alignItems: 'flex-start' }}><span className="dot" style={{ width: 40, height: 40, background: 'var(--warn-soft)', color: 'var(--warn-ink)' }}><PinIcon size={20} /></span><span><b>Meet on campus</b><br /><span className="meta">Loopy books approved BMCC spots when you’re both free.</span></span></div>
      </div>
      <div style={{ flex: 1, minHeight: 24 }}></div>
      <button type="button" className="btn" onClick={v.goCreate}>Create an account</button>
      <button type="button" className="ghost" style={{ minHeight: 52, fontSize: 16 }} onClick={v.goLogin}>I already have an account</button>
    </div>
  );
}
