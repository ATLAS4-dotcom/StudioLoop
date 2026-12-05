import type { View } from '@/lib/view';
import { StarIcon } from '@/components/icons';
import { Sheet } from '@/components/Sheet';

// Port of <sc-if value="{{ shRate }}"> in design/Final-P0.dc.html. Reference: 29-sheet-rate.png.
export function RateSheet({ v }: { v: View }) {
  return (
    <Sheet label="Rate the handoff" onClose={v.closeSheet}>
      <h2 className="h2">How was the handoff with {v.tk.seller}?</h2>
      <p className="sub">Ratings show on {v.tk.seller}’s Studio so classmates can trust them.</p>
      <div className="stars" role="radiogroup" aria-label="Rating">{v.stars.map((r, i) => (<button type="button" role="radio" aria-checked={r.on === 'true'} aria-label={r.aria} onClick={r.pick} style={{ color: r.fg, background: r.bg }} key={i}><StarIcon size={28} /></button>))}</div>
      <div className="chips" style={{ flexWrap: 'wrap' }}>{v.rateTags.map((c, i) => (<button type="button" className="chip" aria-pressed={c.on === 'true'} onClick={c.pick} key={i}>{c.label}</button>))}</div>
      <button type="button" className="btn" disabled={v.noRating} onClick={v.submitRate}>Submit rating</button>
      <button type="button" className="link" onClick={v.closeSheet} style={{ alignSelf: 'center' }}>Later</button>
    </Sheet>
  );
}
