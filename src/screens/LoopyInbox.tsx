import type { View } from '@/lib/view';
import { LoopyIcon, SearchIcon, SparkleIcon, WarningIcon } from '@/components/icons';
import { DealRow } from '@/components/DealRow';

// Port of <sc-if value="{{ sLoopy }}"> in design/Final-P0.dc.html.
// References: 22-loopy-sent.png, 30-loopy-inbox.png, 31-loopy-empty/loading/error.png.
export function LoopyInbox({ v }: { v: View }) {
  return (
    <div className="screen">
      <div><h1 className="h1">Loopy.</h1><p className="sub">Your deals in one place. Loopy drafts; you approve.</p></div>
      {v.lPop && (<>
        {v.hasOk && (
          <div className="glass" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16, border: '2px solid var(--accent)' }}><div className="between"><span className="pill p-info"><SparkleIcon size={14} /> Needs your OK</span><span className="meta">{v.okMore}</span></div><div className="h3">{v.okTitle}</div><div className="sub">{v.okBody}</div><button type="button" className="btn" onClick={v.okGo}>{v.okBtn}</button></div>
        )}
        <div className="plabel" style={{ marginTop: 8 }}>Deals</div>
        <div className="list glass">{v.dealRows.map((d, i) => (<DealRow d={d} key={i} />))}</div>
        {v.hasWatch && (<><div className="plabel" style={{ marginTop: 8 }}>Loopy is watching</div><div className="list glass">{v.watchRows.map((w, i) => (<div className="li" style={{ cursor: 'default' }} key={i}><div className="thumb" style={{ background: 'var(--accent-soft)', color: 'var(--accent-ink)' }}><SearchIcon size={20} /></div><div style={{ flex: 1 }}><div style={{ fontWeight: 600 }}>{w}</div><div className="meta">Alert me when a classmate posts it</div></div><span className="pill p-ok">On</span></div>))}</div></>)}
      </>)}
      {v.lEmpty && (
        <div className="state glass"><div className="disc" style={{ background: 'var(--accent-soft)', color: 'var(--accent-ink)' }}><LoopyIcon size={32} /></div><h2 className="h3">No deals yet</h2><p className="sub">Tap <b>Get it with Loopy</b> on anything you like. Loopy writes the message, you approve it, and the deal shows up here.</p><button type="button" className="btn" onClick={v.toFeed}>Browse Discover</button></div>
      )}
      {v.lLoad && (
        <div className="glass" aria-busy="true" aria-label="Loading deals" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>{v.three.map((k, i) => (<div className="row" style={{ gap: 16 }} key={i}><div className="sk" style={{ width: 48, height: 48, borderRadius: 12 }}></div><div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}><div className="sk" style={{ height: 16, width: '70%' }}></div><div className="sk" style={{ height: 14, width: '45%' }}></div></div></div>))}</div>
      )}
      {v.lErr && (
        <div className="state glass" role="alert"><div className="disc" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}><WarningIcon size={32} /></div><h2 className="h3">Loopy can’t reach your deals</h2><p className="sub">Nothing was sent or agreed while this was down. Your drafts are safe.</p><button type="button" className="btn" onClick={v.retry}>Try again</button></div>
      )}
    </div>
  );
}
