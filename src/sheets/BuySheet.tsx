import type { View } from '@/lib/view';
import { ShieldIcon, SparkleIcon } from '@/components/icons';
import { Sheet } from '@/components/Sheet';
import { Stepper } from '@/components/Stepper';

// Port of <sc-if value="{{ shBuy }}"> in design/Final-P0.dc.html. Reference: 19-sheet-buy.png.
export function BuySheet({ v }: { v: View }) {
  return (
    <Sheet label="Get it with Loopy" onClose={v.closeSheet}>
      <div className="between"><div><div className="flabel">{v.draftedAi && (<><SparkleIcon size={14} />{' '}</>)}{v.draftedLabel}</div>{v.loopyNote && (<div className="meta">{v.loopyNote}</div>)}<h2 className="h2" style={{ marginTop: 8 }}>Send to {v.it.sellerFirst}?</h2></div><button type="button" className="link" onClick={v.closeSheet}>Cancel</button></div>
      <label className="field"><span className="flabel">Message</span><textarea className="ta" value={v.buyMsg} onChange={v.setBuyMsg}></textarea></label>
      <div className="field"><span className="flabel">Your offer · listed {v.it.price}</span><Stepper lower="Lower offer" raise="Raise offer" onLower={v.offerDown} onRaise={v.offerUp}>{v.offerLabel}</Stepper></div>
      <div className="field" role="radiogroup" aria-label="Meetup times"><span className="flabel">Meetup · you’re both free</span>{v.noSlots && (<div className="glass" style={{ padding: 16 }}><span className="meta" style={{ color: 'var(--ink)' }}>You and {v.it.sellerFirst} share no free hours yet. Add more free times and Loopy finds a slot.</span><button type="button" className="link" onClick={v.editFree}>Edit my free times</button></div>)}{v.slots.map((s, i) => (<button type="button" className="opt" role="radio" aria-checked={s.on === 'true'} onClick={s.pick} key={i}><span className="radio"></span><span style={{ display: 'flex', flexDirection: 'column' }}><b>{s.when}</b><span className="meta">{s.where}</span></span></button>))}</div>
      <div className="meta row"><ShieldIcon size={16} /> Nothing is sent until you tap the button below.</div>
      <button type="button" className="btn" disabled={v.noSlots} onClick={v.sendBuy}>Approve &amp; send</button>
    </Sheet>
  );
}
