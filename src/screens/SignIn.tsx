import type { View } from '@/lib/view';
import { BackIcon, ShieldIcon } from '@/components/icons';

// Port of <sc-if value="{{ sLogin }}"> in design/Final-P0.dc.html. Reference: 46-sign-in.png.
export function SignIn({ v }: { v: View }) {
  return (
    <div className="screen" style={{ paddingBottom: 40 }}>
      <button type="button" className="link" onClick={v.goWelcome} style={{ color: 'var(--ink)' }}><BackIcon size={20} /> Back</button>
      <div><h1 className="h2">Welcome back</h1><p className="sub" style={{ marginTop: 8 }}>Sign in with your CUNY email.</p></div>
      <label className="field"><span className="flabel">CUNY email</span><input className="input" type="email" autoComplete="username" value={v.email} onChange={v.setEmail} /></label>
      <label className="field"><span className="flabel">Password</span><input className="input" type="password" autoComplete="current-password" value={v.loginPw} onChange={v.setLoginPw} /></label>
      <button type="button" className="link" onClick={v.savedPw} style={{ alignSelf: 'flex-start' }}><ShieldIcon size={16} /> Use saved password</button>
      {v.loginErrOn && (<div role="alert" className="meta" style={{ color: 'var(--danger)', fontWeight: 600 }}>{v.loginErr}</div>)}
      <button type="button" className="btn" onClick={v.login}>Sign in</button>
      <button type="button" className="link" onClick={v.forgot} style={{ alignSelf: 'center', color: 'var(--ink)' }}>{v.forgotLabel}</button>
      <div className="meta" style={{ textAlign: 'center' }}>New here? <button type="button" className="link" onClick={v.goCreate} style={{ fontSize: 14 }}>Create an account</button></div>
    </div>
  );
}
