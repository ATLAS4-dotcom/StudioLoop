// Tests for isErrorToast: every failure toast gets the error kind, and confirmations keep the ✓.

import { describe, expect, it } from 'vitest';
import { FOLLOW_FAILED_TOAST, HELD_TOAST, NO_PHOTO_TOAST, REVIEW_TOAST, SEND_FAILED_TOAST } from './api';
import { isErrorToast } from './toasts';

describe('isErrorToast', () => {
  it('marks each failure toast as an error', () => {
    expect(isErrorToast(FOLLOW_FAILED_TOAST)).toBe(true);
    expect(isErrorToast('Couldn’t save. Try again.')).toBe(true);
    expect(isErrorToast(SEND_FAILED_TOAST)).toBe(true);
    expect(isErrorToast(NO_PHOTO_TOAST)).toBe(true);
    expect(isErrorToast(HELD_TOAST)).toBe(true);
  });
  it('keeps confirmations and the neutral review notice as ✓ toasts', () => {
    expect(isErrorToast(REVIEW_TOAST)).toBe(false);
    expect(isErrorToast('Sent to Ana. Approved by you.')).toBe(false);
    expect(isErrorToast('Marked as sold. Nice!')).toBe(false);
    expect(isErrorToast('')).toBe(false);
  });
});
