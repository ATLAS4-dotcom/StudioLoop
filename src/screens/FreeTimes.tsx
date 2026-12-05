import type { View } from '@/lib/view';
import { BackIcon } from '@/components/icons';

// Port of <sc-if value="{{ sFree }}"> in design/Final-P0.dc.html (onboarding and edit mode).
// References: 10-free-times.png (onboarding), 45-free-times-edit.png (edit, from Settings).
export function FreeTimes({ v }: { v: View }) {
  return (
    <div className="screen" style={{ paddingBottom: 40 }}>
      {v.freeOnb && (<div className="flabel">Step 5 of 6</div>)}
      {v.freeEdit && (<button type="button" className="link" onClick={v.toSettings} style={{ color: 'var(--ink)' }}><BackIcon size={20} /> Settings</button>)}
      <div><h1 className="h2">When are you on campus?</h1><p className="sub" style={{ marginTop: 8 }}>Tap the hours you’re free. Loopy only books meetups inside these.</p></div>
      <div className="fg"><span></span>{v.days.map((d, i) => (<span className="meta" style={{ textAlign: 'center', fontSize: 13 }} key={i}>{d}</span>))}</div>
      {v.freeRows.map((fr, i) => (<div className="fg" key={i}><span className="meta" style={{ fontSize: 13 }}>{fr.label}</span>{fr.cells.map((fc, j) => (<button type="button" className="fcell" aria-pressed={fc.on === 'true'} aria-label={fc.aria} onClick={fc.toggle} key={j}>{fc.mark}</button>))}</div>))}
      <div className="meta">{v.freeCount}</div>
      <button type="button" className="btn" disabled={v.freeDis} onClick={v.freeNext}>{v.freeBtn}</button>
      {v.freeOnb && (<button type="button" className="link" onClick={v.freeNext} style={{ alignSelf: 'center', color: 'var(--ink)' }}>Skip for now</button>)}
    </div>
  );
}
