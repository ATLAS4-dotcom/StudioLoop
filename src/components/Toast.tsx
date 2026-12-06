import type { View } from '@/lib/view';
import { css } from '@/lib/style';
import { AlertIcon, CheckIcon } from './icons';

// Port of <div class="toast"> in design/Final-P0.dc.html. The space between the icon and the span is in the prototype.
// Issue #4 (approved exception): a failure toast shows the alert icon and is announced at once (role="alert").
export function Toast({ v }: { v: View }) {
  return (
    <div className={v.toastError ? 'toast toast-error' : 'toast'} role={v.toastError ? 'alert' : 'status'} aria-live={v.toastError ? 'assertive' : 'polite'} style={css(v.toastPos)}>{v.toastError ? <AlertIcon size={16} /> : <CheckIcon size={16} />}{' '}<span>{v.toast}</span></div>
  );
}
