// The prototype's deal row in the Loopy inbox: <button type="button" class="li" onClick> with a thumb, title, who and status pill.
// The thumb shows the listing's first photo (`photo`, approved exception 2026-12-06); without one, its colour and icon.
import { tileStyle } from '@/lib/algo/photos';

export type DealRowData = { title: string; who: string; tile: string; icon: string; photo?: string; status: string; cls: string; open: () => void };

export function DealRow({ d }: { d: DealRowData }) {
  return (
    <button type="button" className="li" onClick={d.open}><div className="thumb" style={tileStyle(d.photo ?? '', d.tile, d.icon, 26)}></div><div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}><div style={{ fontWeight: 600 }}>{d.title}</div><div className="meta">{d.who}</div></div><span className={'pill ' + d.cls}>{d.status}</span></button>
  );
}
