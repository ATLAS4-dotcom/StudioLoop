import type { View } from '@/lib/view';
import { CheckIcon, ShareIcon } from '@/components/icons';

// Port of <sc-if value="{{ sPosted }}"> in design/Final-P0.dc.html. Reference: 39-posted.png.
export function Posted({ v }: { v: View }) {
  return (
    <div className="screen">
      <div className="state"><div className="disc" style={{ background: 'var(--ok-soft)', color: 'var(--ok)' }}><CheckIcon size={32} /></div><h1 className="h2">{v.postedHeading}</h1><p className="sub">“{v.lastTitle}” is in classmates’ feeds now. Loopy tells you when someone wants it.</p></div>
      <button type="button" className="btn" onClick={v.toStudio}>View in your Studio</button>
      <button type="button" className="link" onClick={v.share} style={{ alignSelf: 'center' }}><ShareIcon size={18} /> Share the listing</button>
    </div>
  );
}
