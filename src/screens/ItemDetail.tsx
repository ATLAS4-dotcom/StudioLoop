import type { View } from '@/lib/view';
import { BackIcon, CheckIcon, PinIcon, ShieldIcon, SparkleIcon } from '@/components/icons';

// Port of <sc-if value="{{ sItem }}"> in design/Final-P0.dc.html. References: 16-item-diy.png, 20-item-textbook.png.
export function ItemDetail({ v }: { v: View }) {
  const it = v.it;
  return (
    <div style={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }}><div className="screen" style={{ flex: 1, paddingBottom: 16 }}>
      <button type="button" className="link" onClick={v.toFeed} style={{ color: 'var(--ink)' }}><BackIcon size={20} /> Discover</button>
      <div className="tile" style={{ borderRadius: 24, backgroundColor: it.tile, backgroundImage: it.icon, backgroundRepeat: 'no-repeat', backgroundPosition: 'center', backgroundSize: 72 }}><span className="kind" style={{ background: it.kindBg }}>{it.kind}</span></div>
      <div><h1 className="h2">{it.title}</h1><div className="row" style={{ marginTop: 8 }}><span className="price" style={{ fontSize: 24 }}>{it.price}</span><span className="pill p-ok"><CheckIcon size={16} /> Fair: {it.fair}</span></div></div>
      <div className="glass" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}><div className="row" style={{ gap: 16 }}><div className="avatar" style={{ width: 48, height: 48, fontSize: 17, background: it.sellerBg }}>{it.initials}</div><div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}><div className="row" style={{ fontWeight: 700 }}>{it.seller} {it.sample ? (<span className="pill p-wait">Sample</span>) : it.verified && (<span className="pill p-info"><ShieldIcon size={16} /> CUNY verified</span>)}</div><div className="meta">{it.sellerMeta}</div></div></div>
        {it.isDiy && (<div className="row"><button type="button" className="ghost" style={{ flex: 1 }} onClick={v.toggleFollow} aria-pressed={it.following === 'true'}>{it.followLabel}</button><button type="button" className="ghost" style={{ flex: 1 }} onClick={v.openMaker}>See {it.sellerFirst}’s Studio</button></div>)}</div>
      <p style={{ margin: 0 }}>{it.desc}</p>
      <div className="glass" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}><div className="row" style={{ fontWeight: 700 }}><PinIcon size={20} /> Meet at BMCC only</div><div className="meta">Library entrance · Fiterman Hall lobby · 199 Chambers main lobby</div></div>
      <div className="row" style={{ gap: 24, flexWrap: 'wrap' }}><button type="button" className="link" onClick={v.openAsk}>Ask {it.sellerFirst} a question</button>{it.isDiy && (<button type="button" className="link" onClick={v.openCustom}>Request a custom piece</button>)}</div>
    </div>
      <div className="sticky"><button type="button" className="btn" onClick={v.openBuy}><SparkleIcon size={20} /> {v.buyLabel}</button></div></div>
  );
}
