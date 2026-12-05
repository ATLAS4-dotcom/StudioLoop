import type { View } from '@/lib/view';

// Port of <sc-if value="{{ sPost2 }}"> in design/Final-P0.dc.html. Reference: 35-post-drafting.png.
export function PostDrafting({ v }: { v: View }) {
  return (
    <div className="screen" aria-busy="true">
      <div><div className="flabel">Loopy is drafting</div><h1 className="h2" style={{ marginTop: 8 }}>Writing your listing…</h1></div>
      <div className="glass prog" style={{ padding: 16 }} role="status" aria-live="polite">{v.draftSteps.map((d, i) => (<div className="pstep" key={i}><span className="dot" style={{ background: d.bg, color: d.fg }}>{d.mark}</span><span>{d.text}</span></div>))}</div>
      <div className="sk" style={{ height: 48 }}></div><div className="sk" style={{ height: 96 }}></div>
    </div>
  );
}
