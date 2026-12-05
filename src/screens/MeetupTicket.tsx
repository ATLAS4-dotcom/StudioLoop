import type { View } from '@/lib/view';
import { BackIcon, CheckIcon, ClockIcon, PinIcon } from '@/components/icons';

// Port of <sc-if value="{{ sTicket }}"> in design/Final-P0.dc.html. Reference: 28-ticket.png.
export function MeetupTicket({ v }: { v: View }) {
  const tk = v.tk;
  return (
    <div className="screen">
      <button type="button" className="link" onClick={v.toLoopy} style={{ color: 'var(--ink)' }}><BackIcon size={20} /> Loopy</button>
      <div><span className="pill p-ok"><CheckIcon size={16} /> Meetup confirmed</span><h1 className="h1" style={{ marginTop: 16 }}>You’re meeting {tk.seller}.</h1></div>
      <div className="glass" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}><div className="row" style={{ fontWeight: 700, fontSize: 18 }}><ClockIcon size={20} /> {tk.when}</div><div className="row" style={{ fontWeight: 700, fontSize: 18 }}><PinIcon size={20} /> {tk.where}</div><div className="meta">Bring {tk.price}. Check the item before you pay. Loopy reminds you 1 hour before.</div></div>
      <div className="field"><div className="flabel">Handoff code · show {tk.seller}</div><div className="code" aria-label="Handoff code 4 8 2 7"><span>4</span><span>8</span><span>2</span><span>7</span></div><div className="meta">{tk.seller} enters this code to confirm the handoff. Safety logs it, so both of you are covered.</div></div>
      <button type="button" className="btn" onClick={v.openRate}>We handed it off</button>
      <button type="button" className="link" onClick={v.resched} style={{ alignSelf: 'center' }}>{v.reschedLabel}</button>
    </div>
  );
}
