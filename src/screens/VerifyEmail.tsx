import type { View } from '@/lib/view';
import { BackIcon, ShieldIcon } from '@/components/icons';

// Port of <sc-if value="{{ sVerify }}"> in design/Final-P0.dc.html. References: 04-verify-empty.png, 05-verify-error.png, 06-verify-filled.png.
export function VerifyEmail({ v }: { v: View }) {
  return (
    <div className="screen" style={{ paddingBottom: 40 }}>
      <button type="button" className="link" onClick={v.goCreate} style={{ color: 'var(--ink)' }}><BackIcon size={20} /> Back</button>
      <div><h1 className="h2">Check your CUNY email</h1><p className="sub" style={{ marginTop: 8 }}>Enter the 6-digit code we sent to <b style={{ color: 'var(--ink)' }}>{v.email}</b>.</p></div>
      <label style={{ position: 'relative', display: 'block' }}><span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>6-digit code</span>
        <span aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 8 }}>{v.codeBoxes.map((cb, i) => (<span className="codebox" style={{ border: cb.bw + ' solid ' + cb.bc }} key={i}>{cb.d}</span>))}</span>
        <input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={v.code} onChange={v.setCode} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.01, border: 'none', fontSize: 16 }} /></label>
      {v.demoCode && (<button type="button" className="ghost" style={{ alignSelf: 'flex-start' }} onClick={v.fillCode}>From Mail: <b>481 029</b></button>)}
      {v.codeErr && (<div role="alert" className="meta" style={{ color: 'var(--danger)', fontWeight: 600 }}>That code doesn’t match. Check your email and try again.</div>)}
      <button type="button" className="link" onClick={v.resend} style={{ alignSelf: 'flex-start' }}>{v.resendLabel}</button>
      <div className="glass" role="status" aria-live="polite" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16, border: '1.5px solid var(--accent)' }}><span className="pill p-info" style={{ alignSelf: 'flex-start' }}><ShieldIcon size={16} /> SAFETY AGENT</span>{v.vsteps.map((x, i) => (<div className="row" style={{ gap: 8 }} key={i}><span className="dot" style={{ width: 24, height: 24, fontSize: 12, background: x.bg, color: x.fg }}>{x.mark}</span><span>{x.text}</span></div>))}</div>
      <button type="button" className="btn" disabled={v.verifyDis} onClick={v.verify}>Verify</button>
    </div>
  );
}
