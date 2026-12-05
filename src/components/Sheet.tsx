import type { ReactNode } from 'react';

// Sheet container. Every sheet in design/Final-P0.dc.html starts with the same three elements:
// <div class="scrim" onClick="{{ closeSheet }}"></div>
// <div class="sheet" role="dialog" aria-modal="true" aria-label="…"><div class="grab"></div>…</div>
export function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  return (
    <>
      <div className="scrim" onClick={onClose}></div>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label}>
        <div className="grab"></div>
        {children}
      </div>
    </>
  );
}
