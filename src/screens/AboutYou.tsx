import type { View } from '@/lib/view';
import { ShieldIcon } from '@/components/icons';

// Port of <sc-if value="{{ sAbout }}"> in design/Final-P0.dc.html. Reference: 07-about.png.
export function AboutYou({ v }: { v: View }) {
  return (
    <div className="screen" style={{ paddingBottom: 40 }}>
      <div className="sys" style={{ alignSelf: 'flex-start', background: 'var(--accent-soft)', color: 'var(--accent-ink)' }}><ShieldIcon size={16} /> Verified CUNY student</div>
      <div><div className="flabel">Step 2 of 6</div><h1 className="h2" style={{ marginTop: 8 }}>Tell us about you</h1></div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}><label className="field" style={{ minWidth: 0 }}><span className="flabel">First name</span><input className="input" autoComplete="given-name" value={v.first} onChange={v.setFirst} /></label><label className="field" style={{ minWidth: 0 }}><span className="flabel">Last name</span><input className="input" autoComplete="family-name" value={v.last} onChange={v.setLast} /></label></div>
      <label className="field"><span className="flabel">Major</span><select className="input sel" value={v.major} onChange={v.setMajor}>{v.majorPlaceholder && (<option value="" disabled>Choose your major</option>)}{v.majors.map((m, i) => (<option value={m.v} key={i}>{m.v}</option>))}</select></label>
      <div className="field"><span className="flabel">Your college</span><div className="glass between" style={{ padding: 16 }}><b>{v.collegeShort}</b><span className="pill p-info"><ShieldIcon size={16} /> {v.collegePill}</span></div><button type="button" className="link" onClick={v.changeCollege} style={{ alignSelf: 'flex-start' }}>Wrong college? Change and verify again</button></div>
      <div className="glass" style={{ padding: 16 }}><span className="meta">Classmates see you as <b style={{ color: 'var(--ink)' }}>{v.shownName}</b>. Your major finds you textbooks and students in your classes.</span></div>
      {v.nameErr && (<div role="alert" className="meta" style={{ color: 'var(--danger)', fontWeight: 600 }}>Add your first name.</div>)}
      <button type="button" className="btn" disabled={v.aboutDis} onClick={v.aboutNext}>Next</button>
    </div>
  );
}
