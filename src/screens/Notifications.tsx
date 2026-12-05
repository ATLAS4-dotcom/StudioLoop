import type { View } from '@/lib/view';
import { Switch } from '@/components/Switch';

// Port of <sc-if value="{{ sNotify }}"> in design/Final-P0.dc.html. Reference: 11-notifications.png.
export function Notifications({ v }: { v: View }) {
  return (
    <div className="screen" style={{ paddingBottom: 40, minHeight: 780 }}>
      <div><div className="flabel">Step 6 of 6</div><h1 className="h2" style={{ marginTop: 8 }}>Let Loopy keep you posted</h1><p className="sub" style={{ marginTop: 8 }}>Loopy only messages you about your deals and things you asked for. No ads.</p></div>
      <div className="glass" style={{ padding: '8px 16px' }}>{v.notifs.map((n, i) => (<div className="between" style={{ minHeight: 64, gap: 16 }} key={i}><span style={{ display: 'flex', flexDirection: 'column' }}><b style={{ fontWeight: 600 }}>{n.t}</b><span className="meta">{n.s}</span></span><Switch on={n.on} label={n.t} onClick={n.toggle} /></div>))}</div>
      <div style={{ flex: 1 }}></div>
      <button type="button" className="btn" onClick={v.finishOnb}>Turn on notifications</button>
      <button type="button" className="link" onClick={v.finishOnbNo} style={{ alignSelf: 'center', color: 'var(--ink)' }}>Not now</button>
    </div>
  );
}
