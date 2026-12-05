import type { View } from '@/lib/view';
import { ICON } from '@/lib/mock';
import { BackIcon } from '@/components/icons';

// Port of <sc-if value="{{ sMaker }}"> in design/Final-P0.dc.html. Reference: 17-maker-studio.png.
// The works' tile image is written inline in the prototype; it is byte-identical to ICON.gem.
export function MakerStudio({ v }: { v: View }) {
  return (
    <div className="screen">
      <button type="button" className="link" onClick={v.backItem} style={{ color: 'var(--ink)' }}><BackIcon size={20} /> Back</button>
      <div className="glass" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}><div className="row" style={{ gap: 16 }}><div className="avatar" style={{ background: '#5B2A86' }}>ML</div><div><div className="h3">Maya L.{v.makerSample && (<> <span className="pill p-wait">Sample</span></>)}</div><div className="meta">BMCC · Jewelry · Fine Arts major</div></div></div><div className="row"><div className="stat"><b>12</b><span className="meta">pieces</span></div><div className="stat"><b>23</b><span className="meta">sold</span></div><div className="stat"><b>4.9</b><span className="meta">★ rating</span></div></div></div>
      <button type="button" className="btn" onClick={v.toggleFollow} aria-pressed={v.mayaFollowing === 'true'}>{v.makerFollowLabel}</button>
      <button type="button" className="link" onClick={v.openCustom} style={{ alignSelf: 'center' }}>Request a custom piece</button>
      <div className="grid">{v.makerWorks.map((w, i) => (<div className="card" style={{ cursor: 'default' }} key={i}><div className="tile" style={{ backgroundColor: w.tile, backgroundImage: ICON.gem, backgroundRepeat: 'no-repeat', backgroundPosition: 'center', backgroundSize: 44 }}><span className="kind" style={{ background: 'var(--kind-diy)' }}>DIY Product</span></div><div className="ctitle">{w.t}</div><div className="between"><span className="meta">{w.m}</span><span className="price">{w.p}</span></div></div>))}</div>
    </div>
  );
}
