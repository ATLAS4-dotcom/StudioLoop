import type { View } from '@/lib/view';
import { css } from '@/lib/style';
import { CheckIcon } from './icons';

// Port of <div class="toast"> in design/Final-P0.dc.html. The space between the icon and the span is in the prototype.
export function Toast({ v }: { v: View }) {
  return (
    <div className="toast" role="status" aria-live="polite" style={css(v.toastPos)}><CheckIcon size={16} />{' '}<span>{v.toast}</span></div>
  );
}
