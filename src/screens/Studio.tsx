import type { View } from '@/lib/view';
import { CameraIcon, GearIcon, ShareIcon, WarningIcon } from '@/components/icons';
import { ListingCard } from '@/components/ListingCard';

// Port of <sc-if value="{{ sStudio }}"> in design/Final-P0.dc.html.
// References: 40-studio.png, 41-studio-empty/loading/error.png.
export function Studio({ v }: { v: View }) {
  return (
    <div className="screen">
      <div className="between"><h1 className="h1">Studio.</h1><div className="row" style={{ gap: 8 }}><button type="button" className="link" onClick={v.share}><ShareIcon size={18} /> {v.shareLabel}</button><button type="button" className="link" onClick={v.toSettings} aria-label="Settings" style={{ color: 'var(--ink)', minWidth: 44, justifyContent: 'center' }}><GearIcon size={22} /></button></div></div>
      {v.stPop && (<>
        <div className="glass" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}><div className="row" style={{ gap: 16 }}><button type="button" className="avatar" onClick={v.openPhoto} aria-label={v.avatarAria} style={{ border: 'none', cursor: 'pointer', position: 'relative', backgroundColor: 'var(--ink)', backgroundImage: v.avatarImg, backgroundSize: 'cover', backgroundPosition: 'center', color: 'var(--on-accent)', font: '700 22px var(--font-display)' }}>{v.avatarText}<span aria-hidden="true" style={{ position: 'absolute', right: -4, bottom: -4, width: 28, height: 28, borderRadius: 999, background: 'var(--accent)', color: 'var(--on-accent)', border: '2px solid var(--surface)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><CameraIcon size={14} /></span></button><div><div className="h3">{v.fullName}</div><div className="meta">{v.collegeShort} · {v.majorShort}{v.specialty}</div></div></div><div className="row"><div className="stat"><b>{v.nListed}</b><span className="meta">listed</span></div><div className="stat"><b>{v.nSold}</b><span className="meta">sold</span></div><div className="stat"><b>{v.rating}</b><span className="meta">{v.ratingLabel}</span></div><div className="stat"><b>{v.earned}</b><span className="meta">earned</span></div></div></div>
        <button type="button" className="btn" onClick={v.startPost}><CameraIcon size={22} /> Post with Loopy</button>
        <div className="chips" role="group" aria-label="Show">{v.stTabs.map((c, i) => (<button type="button" className="chip" aria-pressed={c.on === 'true'} onClick={c.pick} key={i}>{c.label}</button>))}</div>
        {v.worksNone && (<div className="meta">{v.worksNoneText}</div>)}
        <div className="grid">{v.works.map((w, i) => (<ListingCard c={w} key={i} />))}</div>
      </>)}
      {v.stEmpty && (
        <div className="state glass"><div className="disc" style={{ background: 'var(--ok-soft)', color: 'var(--ok)' }}><CameraIcon size={32} /></div><h2 className="h3">Your Studio is empty</h2><p className="sub">Snap your first piece. Loopy writes the title, description and a fair price. You just approve.</p><button type="button" className="btn" onClick={v.startPost}>Post with Loopy</button></div>
      )}
      {v.stLoad && (
        <div aria-busy="true" aria-label="Loading your Studio" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}><div className="sk" style={{ height: 152, borderRadius: 16 }}></div><div className="grid">{v.four.map((k, i) => (<div className="sk" style={{ aspectRatio: '1/1', borderRadius: 16 }} key={i}></div>))}</div></div>
      )}
      {v.stErr && (
        <div className="state glass" role="alert"><div className="disc" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}><WarningIcon size={32} /></div><h2 className="h3">Your Studio didn’t load</h2><p className="sub">Your listings are still live for buyers. Only this view failed.</p><button type="button" className="btn" onClick={v.retry}>Try again</button></div>
      )}
    </div>
  );
}
