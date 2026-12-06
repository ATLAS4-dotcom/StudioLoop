import type { View } from '@/lib/view';
import { BackIcon, ShieldIcon } from '@/components/icons';
import { Switch } from '@/components/Switch';

// Port of <sc-if value="{{ sSettings }}"> in design/Final-P0.dc.html. Reference: 44-settings.png.
export function Settings({ v }: { v: View }) {
  return (
    <div className="screen" style={{ paddingBottom: 40 }}>
      <button type="button" className="link" onClick={v.toStudio} style={{ color: 'var(--ink)' }}><BackIcon size={20} /> Studio</button>
      <h1 className="h2">Settings</h1>
      <div className="list glass">
        <button type="button" className="li" onClick={v.openPhoto}><div className="avatar" style={{ width: 48, height: 48, fontSize: 17, backgroundColor: 'var(--ink)', backgroundImage: v.avatarImg, backgroundSize: 'cover', backgroundPosition: 'center', color: 'var(--on-accent)' }}>{v.avatarText}</div><div style={{ flex: 1 }}><b>Profile photo</b><div className="meta">{v.photoStatus}</div></div><span className="meta">›</span></button>
        <div className="li" style={{ cursor: 'default' }}><div style={{ flex: 1 }}><b>College &amp; major</b><div className="meta">{v.collegeShort} · {v.major}</div></div><span className="pill p-info"><ShieldIcon size={16} /> Verified</span></div>
        <button type="button" className="li" onClick={v.editFree}><div style={{ flex: 1 }}><b>My free times</b><div className="meta">{v.freeCount}</div></div><span className="meta">›</span></button>
        <div className="li" style={{ cursor: 'default', flexDirection: 'column', alignItems: 'stretch' }}><b>Interests</b><div className="chips" style={{ flexWrap: 'wrap' }}>{v.interestChips.map((c, i) => (<button type="button" className="chip" aria-pressed={c.on === 'true'} onClick={c.pick} key={i}>{c.label}</button>))}</div></div>
        <div className="li" style={{ cursor: 'default', flexDirection: 'column', alignItems: 'stretch', gap: 0 }}>{v.notifs.map((n, i) => (<div className="between" style={{ minHeight: 64, gap: 16 }} key={i}><span style={{ display: 'flex', flexDirection: 'column' }}><b style={{ fontWeight: 600 }}>{n.t}</b><span className="meta">{n.s}</span></span><Switch on={n.on} label={n.t} onClick={n.toggle} /></div>))}</div>
        <div className="li" style={{ cursor: 'default' }}><div style={{ flex: 1 }}><b>Safety &amp; blocked users</b><div className="meta">{v.blockedText}</div></div></div>
        {v.portfolioOn && (<button type="button" className="li" onClick={v.stopSharing}><div style={{ flex: 1 }}><b>Stop sharing my Studio</b></div></button>)}
        <button type="button" className="li" onClick={v.openDemo}><div style={{ flex: 1 }}><b>About this demo</b></div><span className="meta">›</span></button>
      </div>
      <button type="button" className="ghost" style={{ minHeight: 52, color: 'var(--danger)', fontSize: 16 }} onClick={v.signOut}>Sign out</button>
    </div>
  );
}
