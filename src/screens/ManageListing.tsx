import type { View } from '@/lib/view';
import { BackIcon } from '@/components/icons';
import { Stepper } from '@/components/Stepper';
import { Switch } from '@/components/Switch';

// Port of <sc-if value="{{ sManage }}"> in design/Final-P0.dc.html. Reference: 43-manage-listing.png.
export function ManageListing({ v }: { v: View }) {
  const mg = v.mg;
  return (
    <div className="screen" style={{ paddingBottom: 40 }}>
      <button type="button" className="link" onClick={v.toStudio} style={{ color: 'var(--ink)' }}><BackIcon size={20} /> Studio</button>
      <div className="tile" style={{ aspectRatio: '2/1', borderRadius: 24, backgroundColor: mg.tile, backgroundImage: mg.icon, backgroundRepeat: 'no-repeat', backgroundPosition: 'center', backgroundSize: 56 }}><span className="kind" style={{ background: mg.kindBg }}>{mg.kind}</span></div>
      <div className="between"><h1 className="h2">{mg.title}</h1><span className={'pill ' + mg.cls}>{mg.status}</span></div>
      <div className="row"><div className="stat"><b>{mg.views}</b><span className="meta">views</span></div><div className="stat"><b>{mg.saves}</b><span className="meta">saves</span></div><div className="stat"><b>{mg.deals}</b><span className="meta">deals</span></div></div>
      <div className="field"><span className="flabel">Price</span><Stepper lower="Lower price" raise="Raise price" onLower={v.mgDown} onRaise={v.mgUp}>${mg.price}</Stepper></div>
      <div className="glass" style={{ padding: '8px 16px' }}><div className="between" style={{ minHeight: 56 }}><span style={{ display: 'flex', flexDirection: 'column' }}><b style={{ fontWeight: 600 }}>Made to order</b><span className="meta">Buyers can request colors</span></span><Switch on={mg.mto} label="Made to order" onClick={v.mgMto} /></div><div className="between" style={{ minHeight: 56 }}><span style={{ display: 'flex', flexDirection: 'column' }}><b style={{ fontWeight: 600 }}>Pause listing</b><span className="meta">Hide it from Discover for now</span></span><Switch on={mg.paused} label="Pause listing" onClick={v.mgPause} /></div></div>
      <button type="button" className="btn" onClick={v.mgSave}>Save changes</button>
      <button type="button" className="link" onClick={v.mgSold} style={{ alignSelf: 'center' }}>Mark as sold</button>
    </div>
  );
}
