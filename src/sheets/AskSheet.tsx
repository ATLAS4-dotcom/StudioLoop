import type { View } from '@/lib/view';
import { SparkleIcon } from '@/components/icons';
import { Sheet } from '@/components/Sheet';

// Port of <sc-if value="{{ shAsk }}"> in design/Final-P0.dc.html. Reference: 21-sheet-ask.png.
export function AskSheet({ v }: { v: View }) {
  return (
    <Sheet label="Ask a question" onClose={v.closeSheet}>
      <div className="between"><div><div className="flabel"><SparkleIcon size={14} /> Loopy drafted a question</div><h2 className="h2" style={{ marginTop: 8 }}>Ask {v.it.sellerFirst}</h2></div><button type="button" className="link" onClick={v.closeSheet}>Cancel</button></div>
      <div className="flabel">Quick questions</div>
      <div className="chips" style={{ flexWrap: 'wrap' }}>{v.qChips.map((c, i) => (<button type="button" className="chip" aria-pressed={c.on === 'true'} onClick={c.pick} key={i}>{c.label}</button>))}</div>
      <label className="field"><span className="flabel">Message</span><textarea className="ta" value={v.askMsg} onChange={v.setAskMsg}></textarea></label>
      <button type="button" className="btn" onClick={v.sendAsk}>Approve &amp; send</button>
    </Sheet>
  );
}
