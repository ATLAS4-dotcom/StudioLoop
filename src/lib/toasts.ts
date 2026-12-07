// Which toasts report a failure. The toast state stays one string (st.toast, set by a.say), as in the
// prototype; the Toast component asks this helper whether to show the error icon and announce it at once
// (issue #4: failures used to show the ✓ success icon).
import { CHAT_FAILED_TOAST, FOLLOW_FAILED_TOAST, HELD_TOAST, NO_PHOTO_TOAST, SEND_FAILED_TOAST } from './api';

/** The toasts that say something went wrong or was refused. Every other toast is a confirmation. */
export const ERROR_TOASTS: readonly string[] = [FOLLOW_FAILED_TOAST, SEND_FAILED_TOAST, NO_PHOTO_TOAST, HELD_TOAST, CHAT_FAILED_TOAST];

/**
 * Whether a toast reports a failure.
 * @param text The toast's text, exactly as shown.
 * @returns true for a failure (shown with the alert icon and role="alert"), false for a confirmation.
 */
export function isErrorToast(text: string): boolean {
  return ERROR_TOASTS.includes(text);
}
