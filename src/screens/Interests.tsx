import type { View } from '@/lib/view';

// Port of <sc-if value="{{ sInterests }}"> in design/Final-P0.dc.html. Reference: 09-interests.png.
export function Interests({ v }: { v: View }) {
  return (
    <div className="screen" style={{ paddingBottom: 40, minHeight: 780 }}>
      <div><div className="flabel">Step 4 of 6</div><h1 className="h2" style={{ marginTop: 8 }}>What are you into?</h1><p className="sub" style={{ marginTop: 8 }}>Your feed shows matching student work first. Pick any.</p></div>
      <div className="chips" style={{ flexWrap: 'wrap' }}>{v.interestChips.map((c, i) => (<button type="button" className="chip" aria-pressed={c.on === 'true'} onClick={c.pick} key={i}>{c.label}</button>))}</div>
      <div style={{ flex: 1 }}></div>
      <button type="button" className="btn" disabled={v.interestsDis} onClick={v.goFree}>Next</button>
      <button type="button" className="link" onClick={v.goFree} style={{ alignSelf: 'center', color: 'var(--ink)' }}>Skip for now</button>
    </div>
  );
}
