import type { View } from '@/lib/view';
import { OfflineIcon, SearchIcon, SparkleIcon } from '@/components/icons';
import { ListingCard } from '@/components/ListingCard';

// Port of <sc-if value="{{ sFeed }}"> in design/Final-P0.dc.html.
// References: 12-discover-feed.png, 13-discover-empty/loading/error.png, 14-discover-course-search.png, 15-discover-academics.png.
export function Discover({ v }: { v: View }) {
  return (
    <div className="screen">
      <div><h1 className="h1">Discover.</h1><p className="sub">Made and passed on by CUNY students. Meet on campus.</p></div>
      <label className="search"><SearchIcon size={20} /><span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Search</span><input type="search" placeholder="Search items or a course, like BIO 210" value={v.q} onChange={v.setQ} /></label>
      <div className="chips" role="group" aria-label="Filter by type">{v.chips.map((c, i) => (<button type="button" className="chip" aria-pressed={c.on === 'true'} onClick={c.pick} key={i}>{c.label}</button>))}</div>
      {v.fPop && (<>
        {v.ladOn && (
          <div className="glass" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}><div className="between"><b>Cheapest way to get {v.ladCourse}</b><span className="pill p-info"><SparkleIcon size={14} /> Loopy</span></div>
            {v.ladder.map((l, i) => (<button type="button" className="lad" onClick={l.go} style={{ border: 'none', background: 'transparent', padding: 0, textAlign: 'left', cursor: 'pointer', color: 'var(--ink)', minHeight: 48 }} key={i}><div className="thumb" style={{ backgroundColor: l.bg, backgroundImage: l.icon, backgroundRepeat: 'no-repeat', backgroundPosition: 'center', backgroundSize: 26 }}></div><div style={{ flex: 1, font: '400 16px var(--font)' }}><b>{l.title}</b><div className="meta">{l.sub}</div></div><span className={'pill ' + l.cls}>{l.price}</span></button>))}</div>
        )}
        {v.followOn && (<>
          <div className="plabel">New from makers you follow</div>
          <div className="row" style={{ gap: 16 }}>{v.follows.map((m, i) => (<button type="button" onClick={m.open} style={{ width: 108, flex: 'none', display: 'flex', flexDirection: 'column', gap: 8, border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', textAlign: 'left', color: 'var(--ink)' }} key={i}><div className="tile" style={{ borderRadius: 14, backgroundColor: m.tile, backgroundImage: m.icon, backgroundRepeat: 'no-repeat', backgroundPosition: 'center', backgroundSize: 32 }}></div><span className="meta" style={{ fontSize: 14 }}>{m.label}</span></button>))}</div>
        </>)}
        <div className="plabel">{v.feedTitle}</div>
        <div className="grid">{v.feed.map((fi, i) => (<ListingCard c={fi} key={i} />))}</div>
      </>)}
      {v.fEmpty && (
        <div className="state glass"><div className="disc" style={{ background: 'var(--accent-soft)', color: 'var(--accent-ink)' }}><SearchIcon size={32} /></div><h2 className="h3">No matches for “{v.qShown}”</h2><p className="sub">Nobody has posted it yet. Loopy can watch and tell you the moment a classmate does.</p><button type="button" className="btn" onClick={v.watch}>{v.watchLabel}</button><button type="button" className="link" onClick={v.clearQ}>Clear search</button></div>
      )}
      {v.fNone && (
        <div className="state glass"><div className="disc" style={{ background: 'var(--accent-soft)', color: 'var(--accent-ink)' }}><SparkleIcon size={32} /></div><h2 className="h3">Nothing here yet.</h2><p className="sub">Be the first: post something with Loopy from your Studio.</p></div>
      )}
      {v.fLoad && (
        <div className="grid" aria-busy="true" aria-label="Loading listings">{v.six.map((k, i) => (<div style={{ display: 'flex', flexDirection: 'column', gap: 8 }} key={i}><div className="sk" style={{ aspectRatio: '1/1', borderRadius: 16 }}></div><div className="sk" style={{ height: 16, width: '80%' }}></div><div className="sk" style={{ height: 14, width: '50%' }}></div></div>))}</div>
      )}
      {v.fErr && (
        <div className="state glass" role="alert"><div className="disc" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}><OfflineIcon size={32} /></div><h2 className="h3">Couldn’t load the feed</h2><p className="sub">You look offline. Listings you opened recently are still saved.</p><button type="button" className="btn" onClick={v.retry}>Try again</button></div>
      )}
    </div>
  );
}
