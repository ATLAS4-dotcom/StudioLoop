// The prototype's listing card: <button type="button" class="card" onClick aria-label> with a tile, title and meta/price row.
// Used by the Discover feed (with the "For you" badge, and a "Sample" badge top-right on a demo seller's
// listing when a backend is configured) and by Studio's works grid (no badge). With a backend the tile shows
// the listing's first photo (`photo`, approved exception T1); without one, its colour and icon as before.
import { tileStyle } from '@/lib/algo/photos';

export type CardData = { title: string; meta: string; metaCls?: string; price: string; tile: string; icon: string; photo?: string; kind: string; kindBg: string; aria: string; open: () => void; fy?: boolean; sample?: boolean };

export function ListingCard({ c }: { c: CardData }) {
  return (
    <button type="button" className="card" onClick={c.open} aria-label={c.aria}><div className="tile" style={tileStyle(c.photo || '', c.tile, c.icon, 44)}>{c.fy && (<span className="fy">For you</span>)}{c.sample && (<span className="fy" style={{ left: 'auto', right: 'var(--s1)' }}>Sample</span>)}<span className="kind" style={{ background: c.kindBg }}>{c.kind}</span></div><div className="ctitle">{c.title}</div><div className="between"><span className={c.metaCls || 'meta'}>{c.meta}</span><span className="price">{c.price}</span></div></button>
  );
}
