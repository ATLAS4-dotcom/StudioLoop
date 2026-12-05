import type { View } from '@/lib/view';
import { BackIcon } from '@/components/icons';

// Port of <sc-if value="{{ sCreate }}"> in design/Final-P0.dc.html. References: 02-create-empty.png, 03-create-filled.png.
export function CreateAccount({ v }: { v: View }) {
  return (
    <div className="screen" style={{ paddingBottom: 40 }}>
      <button type="button" className="link" onClick={v.goWelcome} style={{ color: 'var(--ink)' }}><BackIcon size={20} /> Back</button>
      <div><div className="flabel">Step 1 of 6</div><h1 className="h2" style={{ marginTop: 8 }}>Create your account</h1></div>
      <label className="field"><span className="flabel">Your CUNY college</span><select className="input sel" value={v.college} onChange={v.setCollege}>{v.colleges.map((c, i) => (<option value={c.v} key={i}>{c.label}</option>))}</select></label>
      {v.detourNote && (<div className="meta">{v.detourNote}</div>)}
      <label className="field"><span className="flabel">CUNY email</span><input className="input" type="email" autoComplete="email" placeholder="firstname.lastname12@login.cuny.edu" value={v.email} onChange={v.setEmail} /></label>
      {v.emailBad && (<div role="alert" className="meta" style={{ color: 'var(--danger)', fontWeight: 600 }}>Use your CUNY Login email, like firstname.lastname12@login.cuny.edu.</div>)}
      <button type="button" className="btn" disabled={v.createDis} onClick={v.createNext}>Next</button>
      <div className="meta" style={{ textAlign: 'center' }}>Already have an account? <button type="button" className="link" onClick={v.goLogin} style={{ fontSize: 14 }}>Sign in</button></div>
    </div>
  );
}
