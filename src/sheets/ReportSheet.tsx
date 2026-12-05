import type { View } from '@/lib/view';
import { Sheet } from '@/components/Sheet';
import { Switch } from '@/components/Switch';

// Port of <sc-if value="{{ shReport }}"> in design/Final-P0.dc.html. Reference: 27-sheet-report.png.
export function ReportSheet({ v }: { v: View }) {
  return (
    <Sheet label="Report" onClose={v.closeSheet}>
      <h2 className="h2">Report new_acct_22</h2>
      <p className="sub">Reports go to the Safety agent first, then to a student moderator. They won’t know who reported.</p>
      <div role="radiogroup" aria-label="Reason" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>{v.reasons.map((r, i) => (<button type="button" className="opt" role="radio" aria-checked={r.on === 'true'} onClick={r.pick} key={i}><span className="radio"></span><span style={{ display: 'flex', flexDirection: 'column' }}><b>{r.t}</b><span className="meta">{r.s}</span></span></button>))}</div>
      <div className="glass between" style={{ padding: '8px 16px', minHeight: 64 }}><span style={{ display: 'flex', flexDirection: 'column' }}><b style={{ fontWeight: 600 }}>Also block this user</b><span className="meta">They can’t message you or see your listings</span></span><Switch on={v.blockOn} label="Also block" onClick={v.toggleBlock} /></div>
      <button type="button" className="btn" onClick={v.sendReport}>Send report</button>
    </Sheet>
  );
}
