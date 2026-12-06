// SVG icons copied exactly from design/Final-P0.dc.html.
// One component per distinct SVG. Two uses share a component only when their markup is
// identical apart from width and height; `size` sets both (every shared icon is square).

type SizeProps = { size: number };

/** Studio Loop logo (Welcome). Prototype: 72 × 72. */
export function LogoMark() {
  return <svg width="72" height="72" viewBox="0 0 120 120" role="img" aria-label="Studio Loop logo" style={{ flex: 'none' }}><rect width="120" height="120" rx="28" fill="#111111"></rect><polygon points="30,30 90,30 90,44 44,44 44,53 58,53 58,67 30,67" fill="#FFFFFF"></polygon><polygon points="62,53 90,53 90,90 30,90 30,76 76,76 76,67 62,67" fill="#2F8BFF"></polygon></svg>;
}

/** The interlocking "oo" inside the "studio loop" wordmark (Welcome). Prototype: 31 × 19. */
export function WordmarkLoop() {
  return <svg width="31" height="19" viewBox="24 38 72 44" aria-hidden="true" style={{ verticalAlign: 'baseline', margin: '0 1px' }}><circle cx="46" cy="60" r="17" fill="none" stroke="#1D1D1F" strokeWidth="9"></circle><circle cx="74" cy="60" r="17" fill="none" stroke="#0071E3" strokeWidth="9"></circle><path d="M55.75 46.07 A17 17 0 0 1 62.17 54.75" fill="none" stroke="#FFFFFF" strokeWidth="15"></path><path d="M55.75 46.07 A17 17 0 0 1 62.17 54.75" fill="none" stroke="#1D1D1F" strokeWidth="9"></path></svg>;
}

/** Loopy sparkle. Prototype sizes: 14, 20. */
export function SparkleIcon({ size }: SizeProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/></svg>;
}

/** Safety shield with check. Prototype sizes: 16, 20. */
export function ShieldIcon({ size }: SizeProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 12l2 2 4-4"/></svg>;
}

/** Map pin. Prototype size: 20. */
export function PinIcon({ size }: SizeProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s-6-5.5-6-10a6 6 0 0112 0c0 4.5-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/></svg>;
}

/** Back chevron (stroke 2.4). Prototype size: 20. */
export function BackIcon({ size }: SizeProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>;
}

/** Search magnifier. Prototype sizes: 20, 32. */
export function SearchIcon({ size }: SizeProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>;
}

/** Wi-Fi off (error states). Prototype size: 32. */
export function OfflineIcon({ size }: SizeProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M8.5 16.5a5 5 0 017 0M5 12.5a10 10 0 015-2.4M14 10.3a10 10 0 015 2.2M12 20h.01"/></svg>;
}

/** Check mark (stroke 2.6). Prototype sizes: 16, 32. */
export function CheckIcon({ size }: SizeProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>;
}

/** Alert (circled exclamation mark), for failure toasts (issue #4). Not in the prototype: an approved exception. */
export function AlertIcon({ size }: SizeProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/></svg>;
}

/** Loopy (two linked circles). Prototype sizes: 24, 32. */
export function LoopyIcon({ size }: SizeProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="8.5" cy="12" r="5"/><circle cx="15.5" cy="12" r="5"/></svg>;
}

/** Warning triangle. Prototype sizes: 16, 32. */
export function WarningIcon({ size }: SizeProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.5v.01"/></svg>;
}

/** Clock. Prototype sizes: 16, 20. */
export function ClockIcon({ size }: SizeProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>;
}

/** Eye. Prototype size: 16. */
export function EyeIcon({ size }: SizeProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>;
}

/** Flag. Prototype size: 16. */
export function FlagIcon({ size }: SizeProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 21V4h12l-2 4 2 4H5"/></svg>;
}

/** Share (arrow out of tray). Prototype size: 18. */
export function ShareIcon({ size }: SizeProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 13v6h14v-6"/></svg>;
}

/** Settings gear. Prototype size: 22. */
export function GearIcon({ size }: SizeProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>;
}

/** Camera. Prototype sizes: 14, 22, 32. */
export function CameraIcon({ size }: SizeProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-2h6l2 2h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>;
}

/** Discover tab (2 × 2 grid). Prototype size: 24. */
export function DiscoverIcon({ size }: SizeProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/></svg>;
}

/** Studio tab (house). Prototype size: 24. */
export function StudioIcon({ size }: SizeProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20V9l8-5 8 5v11"/><path d="M9 20v-6h6v6"/></svg>;
}

/** Filled star (rating sheet). Prototype size: 28. */
export function StarIcon({ size }: SizeProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z"/></svg>;
}
