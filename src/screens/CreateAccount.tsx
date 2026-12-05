import type { View } from '@/lib/view';
import { BackIcon, SparkleIcon } from '@/components/icons';

// Port of <sc-if value="{{ sCreate }}"> in design/Final-P0.dc.html. References: 02-create-empty.png, 03-create-filled.png.
export function CreateAccount({ v }: { v: View }) {
  return (
    <div className="screen" style={{ paddingBottom: 40 }}>
      <button type="button" className="link" onClick={v.goWelcome} style={{ color: 'var(--ink)' }}><BackIcon size={20} /> Back</button>
      <div><div className="flabel">Step 1 of 6</div><h1 className="h2" style={{ marginTop: 8 }}>Create your account</h1></div>
      <label className="field"><span className="flabel">Your CUNY college</span><select className="input sel" value={v.college} onChange={v.setCollege}>{v.colleges.map((c, i) => (<option value={c.v} key={i}>{c.label}</option>))}</select></label>
      <label className="field"><span className="flabel">CUNY email</span><input className="input" type="email" autoComplete="email" placeholder="firstname.lastname12@login.cuny.edu" value={v.email} onChange={v.setEmail} /></label>
      {v.emailBad && (<div role="alert" className="meta" style={{ color: 'var(--danger)', fontWeight: 600 }}>Use your CUNY Login email, like firstname.lastname12@login.cuny.edu.</div>)}
      <label className="field"><span className="flabel">Create password</span><input className="input" type="password" autoComplete="new-password" value={v.pw} onChange={v.setPw} /></label>
      <button type="button" className="link" onClick={v.strongPw} style={{ alignSelf: 'flex-start' }}><SparkleIcon size={14} /> Suggest a strong password</button>
      <ul aria-label="Password rules" style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 4 }}>{v.pwRules.map((r, i) => (<li className="meta" style={{ fontWeight: 600, color: r.fg }} key={i}>{r.mark} {r.text}</li>))}</ul>
      <label className="field"><span className="flabel">Confirm password</span><input className="input" type="password" autoComplete="new-password" value={v.pw2} onChange={v.setPw2} /></label>
      <div className="meta" aria-live="polite" style={{ fontWeight: 600, color: v.matchFg }}>{v.matchText}</div>
      <button type="button" className="btn" disabled={v.createDis} onClick={v.createNext}>Next</button>
      <div className="meta" style={{ textAlign: 'center' }}>Already have an account? <button type="button" className="link" onClick={v.goLogin} style={{ fontSize: 14 }}>Sign in</button></div>
    </div>
  );
}
