// The public portfolio page, /m/<slug> (v0.5, an approved exception): what Studio's Share links to.
// Read-only and server-rendered for visitors who are usually signed out. Its markup is the prototype's
// maker Studio (src/screens/MakerStudio.tsx, 17-maker-studio.png) without Back, Follow or custom
// orders, inside the app's shell (.phone and .scroll, as App.tsx renders them), with no new CSS. The data and its privacy rules live in src/server/portfolio.ts.

import type { Metadata } from 'next';
import { cache, Suspense } from 'react';
import { tileStyle } from '@/lib/algo/photos';
import { loadPortfolio } from '@/server/portfolio';

// One read per request, shared by the metadata and the page.
const portfolio = cache(loadPortfolio);

/**
 * The tab title, and no search indexing: students share a link, they didn't sign up to be searchable.
 * @param props The route's params.
 */
export async function generateMetadata({ params }: PageProps<'/m/[slug]'>): Promise<Metadata> {
  const p = await portfolio((await params).slug);
  return { title: p ? p.name + '’s Studio · StudioLoop' : 'StudioLoop', robots: { index: false, follow: false } };
}

async function Portfolio({ params }: { params: PageProps<'/m/[slug]'>['params'] }) {
  const p = await portfolio((await params).slug);
  if (!p) {
    return (
      <div className="state glass"><h2 className="h3">This Studio isn’t shared.</h2><p className="sub">The link may be old, or its owner turned it off.</p></div>
    );
  }
  return (
    <>
      <div className="glass" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}><div className="row" style={{ gap: 16 }}><div className="avatar" style={{ background: p.avatarBg }}>{p.ini}</div><div><div className="h3">{p.name}</div><div className="meta">{p.meta}</div></div></div><div className="row"><div className="stat"><b>{p.pieces}</b><span className="meta">pieces</span></div><div className="stat"><b>{p.sold}</b><span className="meta">sold</span></div><div className="stat"><b>{p.rating}</b><span className="meta">{p.ratingLabel}</span></div></div></div>
      <div className="grid">{p.works.map((w, i) => (<div className="card" style={{ cursor: 'default' }} key={i}><div className="tile" style={tileStyle(w.photo, w.tile, w.icon, 44)}><span className="kind" style={{ background: w.kindBg }}>{w.kind}</span></div><div className="ctitle">{w.t}</div><div className="between"><span className="meta">{w.meta}</span><span className="price">{w.price}</span></div></div>))}</div>
      <div className="meta" style={{ alignSelf: 'center' }}>Made on StudioLoop · CUNY students only</div>
    </>
  );
}

/**
 * The page. The read waits inside <Suspense> because Cache Components renders request data
 * (the params, an uncached database read) only inside a Suspense boundary.
 * @param props The route's params.
 */
export default function Page({ params }: PageProps<'/m/[slug]'>) {
  return (
    <div className="sl p0 app-root">
      <div className="phone app-phone">
        <div className="scroll">
          <div className="screen">
            <Suspense fallback={null}>
              <Portfolio params={params} />
            </Suspense>
          </div>
        </div>
      </div>
    </div>
  );
}
