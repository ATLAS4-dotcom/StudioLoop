import { Fragment } from 'react';
import type { View } from '@/lib/view';
import { css } from '@/lib/style';
import { BackIcon, CameraIcon, SparkleIcon } from '@/components/icons';
import { pickPostPhoto } from '@/lib/api';

// Port of <sc-if value="{{ sPost1 }}"> in design/Final-P0.dc.html. References: 33-post-photos-empty.png, 34-post-photos-added.png.
export function PostPhotos({ v }: { v: View }) {
  return (
    <div className="screen">
      <button type="button" className="link" onClick={v.toStudio} style={{ color: 'var(--ink)' }}><BackIcon size={20} /> Studio</button>
      <div><div className="flabel">Step 1 of 2</div><h1 className="h2" style={{ marginTop: 8 }}>Add photos</h1><p className="sub" style={{ marginTop: 8 }}>Loopy reads them to write your listing. Use your own photos: Safety checks them online.</p></div>
      <div className="slots">{v.photoSlots.map((p, i) => (<Fragment key={i}><button type="button" className="slot" style={{ ...css(p.style), ...p.cell }} onClick={p.add} aria-label={p.aria}>{p.empty && (<CameraIcon size={22} />)}<span>{p.label}</span><input type="file" accept="image/*" onChange={(e) => { const f = e.target.files && e.target.files[0]; if (f) { pickPostPhoto(i, f); } e.target.value = ''; }} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%' }} /></button>{p.removable && (<button type="button" className="slot-remove" style={p.cell} onClick={p.remove} aria-label={p.removeAria}><span aria-hidden="true">✕</span></button>)}</Fragment>))}</div>
      <div className="meta">{v.photoCount}</div>
      {/* The prototype sets both aria-checked and aria-pressed on these radios; kept as is. */}
      {/* eslint-disable-next-line jsx-a11y/role-supports-aria-props */}
      <div className="glass" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}><b>What are you posting?</b><div className="meta">Loopy guesses from the photos. Change it if it’s wrong.</div><div className="chips" style={{ flexWrap: 'wrap' }} role="radiogroup" aria-label="Listing type">{v.ptypes.map((t, i) => (<button type="button" className="chip" role="radio" aria-checked={t.on === 'true'} aria-pressed={t.on === 'true'} onClick={t.pick} key={i}>{t.label}</button>))}</div></div>
      <button type="button" className="btn" disabled={v.noPhotos} onClick={v.draft}><SparkleIcon size={20} /> Let Loopy draft it</button>
    </div>
  );
}
