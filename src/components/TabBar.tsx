import type { View } from '@/lib/view';
import { DiscoverIcon, LoopyIcon, StudioIcon } from './icons';

// Port of <nav class="tabbar glass"> in design/Final-P0.dc.html.
export function TabBar({ v }: { v: View }) {
  return (
    <nav className="tabbar glass" aria-label="Main"><button type="button" className="tab" aria-current={v.tabFeed.cur} onClick={v.tabFeed.go}><DiscoverIcon size={24} /><span>Discover</span></button><button type="button" className="tab" aria-current={v.tabLoopy.cur} onClick={v.tabLoopy.go}><LoopyIcon size={24} /><span>Loopy</span>{v.tabLoopy.hasBadge && (<span className="badge" aria-label={v.tabLoopy.badgeAria}>{v.tabLoopy.badge}</span>)}</button><button type="button" className="tab" aria-current={v.tabStudio.cur} onClick={v.tabStudio.go}><StudioIcon size={24} /><span>Studio</span></button></nav>
  );
}
