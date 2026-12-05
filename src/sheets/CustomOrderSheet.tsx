import type { View } from '@/lib/view';
import { SparkleIcon } from '@/components/icons';
import { Sheet } from '@/components/Sheet';
import { Stepper } from '@/components/Stepper';

// Port of <sc-if value="{{ shCustom }}"> in design/Final-P0.dc.html. Reference: 18-sheet-custom.png.
export function CustomOrderSheet({ v }: { v: View }) {
  return (
    <Sheet label="Custom order" onClose={v.closeSheet}>
      <div className="between"><div><div className="flabel">Custom order</div><h2 className="h2" style={{ marginTop: 8 }}>Ask Maya for a custom piece</h2></div><button type="button" className="link" onClick={v.closeSheet}>Cancel</button></div>
      <label className="field"><span className="flabel">What do you want?</span><textarea className="ta" value={v.cWhat} onChange={v.setCWhat}></textarea></label>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}><div className="field"><span className="flabel">Budget</span><Stepper lower="Lower budget" raise="Raise budget" onLower={v.cDown} onRaise={v.cUp} style={{ gridTemplateColumns: '40px 1fr 40px' }} outputStyle={{ fontSize: 18 }} live={false}>${v.cBudget}</Stepper></div><label className="field"><span className="flabel">Need it by</span><select className="input sel" value={v.cBy} onChange={v.setCBy}>{v.byOpts.map((b, i) => (<option value={b.v} key={i}>{b.v}</option>))}</select></label></div>
      <div className="meta row"><SparkleIcon size={14} /> Loopy helps Maya reply with a fair quote.</div>
      <button type="button" className="btn" onClick={v.sendCustom}>Send request</button>
    </Sheet>
  );
}
