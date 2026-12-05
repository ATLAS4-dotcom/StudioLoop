import type { View } from '@/lib/view';
import { BackIcon, FlagIcon, ShieldIcon, WarningIcon } from '@/components/icons';
import { Stepper } from '@/components/Stepper';

// Port of <sc-if value="{{ sPost3 }}"> in design/Final-P0.dc.html.
// References: 36-post-review.png, 37-post-review-photo-flag.png (?state=error), 38-post-review-banned.png.
export function PostReview({ v }: { v: View }) {
  return (
    <div style={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }}><div className="screen" style={{ flex: 1, paddingBottom: 16 }}>
      <button type="button" className="link" onClick={v.backPhotos} style={{ color: 'var(--ink)' }}><BackIcon size={20} /> Photos</button>
      <div><div className="flabel">Step 2 of 2 · Loopy’s draft</div><h1 className="h2" style={{ marginTop: 8 }}>Check it, then publish</h1></div>
      {v.photoFlag && (<div className="glass" role="alert" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8, border: '2px solid var(--danger)' }}><span className="pill p-danger" style={{ alignSelf: 'flex-start' }}><WarningIcon size={16} /> Safety: photo 2 found online</span><div className="sub" style={{ color: 'var(--ink)' }}>It matches a store listing. StudioLoop is for your own work, so replace it with your own photo.</div></div>)}
      {v.banned && (<div className="glass" role="alert" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8, border: '2px solid var(--danger)' }}><span className="pill p-danger" style={{ alignSelf: 'flex-start' }}><FlagIcon size={16} /> Safety: not allowed</span><div className="sub" style={{ color: 'var(--ink)' }}>“{v.bannedWord}” can’t be sold on StudioLoop. Remove it to continue.</div></div>)}
      <label className="field"><span className="flabel">Title</span><input className="input" value={v.dTitle} onChange={v.setTitle} /></label>
      <div className="row" style={{ flexWrap: 'wrap' }}><span className="pill" style={{ background: v.dKindBg, color: '#fff' }}>{v.dKind}</span><span className="pill p-info">{v.dCat}</span><span className="meta">picked from your photos</span></div>
      <label className="field"><span className="flabel">Description</span><textarea className="ta" value={v.dDesc} onChange={v.setDesc}></textarea></label>
      <div className="field"><span className="flabel">Price · fair range {v.dRange}</span><Stepper lower="Lower price" raise="Raise price" onLower={v.priceDown} onRaise={v.priceUp}>$<input className="price-input" type="text" inputMode="numeric" autoComplete="off" aria-label="Price in dollars" value={v.dPrice} onChange={v.setPrice} style={{ width: v.dPriceWidth }} /></Stepper><div className="meta">{v.dWhy}</div>{v.dPriceNote && (<div className="meta" role={v.dPriceErr ? 'alert' : undefined} style={v.dPriceErr ? { color: 'var(--danger)' } : undefined}>{v.dPriceNote}</div>)}</div>
      {v.clean && (<div className="glass" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}><span className="pill p-ok" style={{ alignSelf: 'flex-start' }}><ShieldIcon size={16} /> Safety checks passed</span><div className="meta">✓ Photos not found online · ✓ Allowed item · ✓ Meetups at BMCC spots only</div></div>)}
    </div>
      <div className="sticky">{v.photoFlag && (<button type="button" className="btn" onClick={v.backPhotos}>Replace photo</button>)}{v.noPhotoFlag && (<button type="button" className="btn" disabled={v.banned || v.dPriceErr} onClick={v.publish}>Publish to Discover</button>)}</div></div>
  );
}
