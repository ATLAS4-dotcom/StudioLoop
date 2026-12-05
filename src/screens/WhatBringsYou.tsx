import type { View } from '@/lib/view';

// Port of <sc-if value="{{ sWhy }}"> in design/Final-P0.dc.html. Reference: 08-why.png.
export function WhatBringsYou({ v }: { v: View }) {
  return (
    <div className="screen" style={{ paddingBottom: 40 }}>
      <div><div className="flabel">Step 3 of 6</div><h1 className="h2" style={{ marginTop: 8 }}>What do you want to do here?</h1><p className="sub" style={{ marginTop: 8 }}>Pick all that apply. Each one switches on part of the app.</p></div>
      <div role="group" aria-label="What you want to do" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>{v.whyOpts.map((w, i) => (<button type="button" className="opt" role="checkbox" aria-checked={w.on === 'true'} onClick={w.pick} style={{ minHeight: 64 }} key={i}><span className="cb">{w.tick}</span><span style={{ display: 'flex', flexDirection: 'column' }}><b style={{ fontWeight: 600 }}>{w.label}</b><span className="meta">{w.sub}</span></span></button>))}</div>
      <button type="button" className="btn" disabled={v.whyDis} onClick={v.whyNext}>Next</button>
    </div>
  );
}
