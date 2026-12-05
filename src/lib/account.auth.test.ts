// Tests for sign-in with an emailed code (sendCodeWith, checkCodeWith, sessionEmailWith) against a
// scripted auth client: which Supabase call each situation makes, and how errors come back.
// The real conversion and sign-in run against the dev project in test/live/auth.test.ts.

import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { checkCodeWith, sendCodeWith, sessionEmailWith } from './account';

type User = { id: string; is_anonymous?: boolean; email?: string };
const err = (code: string) => ({ code, message: code });

function authClient(user: User | null, replies: { updateUser?: unknown; signInWithOtp?: unknown; verifyOtp?: unknown } = {}) {
  const auth = {
    getSession: vi.fn(async () => ({ data: { session: user ? { user } : null } })),
    updateUser: vi.fn(async () => replies.updateUser ?? { data: {}, error: null }),
    signInWithOtp: vi.fn(async () => replies.signInWithOtp ?? { data: {}, error: null }),
    signOut: vi.fn(async () => ({ error: null })),
    verifyOtp: vi.fn(async () => replies.verifyOtp ?? { data: { user: { id: 'u9' }, session: {} }, error: null }),
  };
  return { sb: { auth } as unknown as SupabaseClient, auth };
}

describe('sendCodeWith', () => {
  it('converts an anonymous user in place, keeping their id and data', async () => {
    const { sb, auth } = authClient({ id: 'anon', is_anonymous: true });
    expect(await sendCodeWith(sb, ' Jasmine.Rivera31@LOGIN.cuny.edu ')).toStrictEqual({ ok: true, kind: 'email_change' });
    expect(auth.updateUser).toHaveBeenCalledWith({ email: 'jasmine.rivera31@login.cuny.edu' });
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it('an address that already has an account: a sign-in code instead', async () => {
    const { sb, auth } = authClient({ id: 'anon', is_anonymous: true }, { updateUser: { data: {}, error: err('email_exists') } });
    expect(await sendCodeWith(sb, 'jrivera@cuny.edu')).toStrictEqual({ ok: true, kind: 'email' });
    expect(auth.signInWithOtp).toHaveBeenCalledWith({ email: 'jrivera@cuny.edu', options: { shouldCreateUser: true } });
  });

  it('other conversion errors are returned, and no sign-in code is sent', async () => {
    const { sb, auth } = authClient({ id: 'anon', is_anonymous: true }, { updateUser: { data: {}, error: err('over_email_send_rate_limit') } });
    expect(await sendCodeWith(sb, 'jrivera@cuny.edu')).toStrictEqual({ ok: false, error: 'over_email_send_rate_limit' });
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it('no session (a new device): a sign-in code that creates the account if needed', async () => {
    const { sb, auth } = authClient(null);
    expect(await sendCodeWith(sb, 'jrivera031@stu.bmcc.cuny.edu')).toStrictEqual({ ok: true, kind: 'email' });
    expect(auth.updateUser).not.toHaveBeenCalled();
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('another address signed in on this device is signed out first; the same address is not', async () => {
    const other = authClient({ id: 'u2', email: 'bo.chen2@login.cuny.edu' });
    await sendCodeWith(other.sb, 'jrivera@cuny.edu');
    expect(other.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    const same = authClient({ id: 'u1', email: 'jrivera@cuny.edu' });
    await sendCodeWith(same.sb, 'JRivera@cuny.edu');
    expect(same.auth.signOut).not.toHaveBeenCalled();
    expect(same.auth.signInWithOtp).toHaveBeenCalled();
  });

  it('a failed send returns its error code', async () => {
    const { sb } = authClient(null, { signInWithOtp: { data: {}, error: err('over_email_send_rate_limit') } });
    expect(await sendCodeWith(sb, 'jrivera@cuny.edu')).toStrictEqual({ ok: false, error: 'over_email_send_rate_limit' });
  });
});

describe('checkCodeWith', () => {
  it('checks a conversion code as email_change and a sign-in code as email', async () => {
    const { sb, auth } = authClient(null);
    expect(await checkCodeWith(sb, 'JRivera@cuny.edu', '123456', 'email_change')).toStrictEqual({ ok: true, userId: 'u9' });
    expect(auth.verifyOtp).toHaveBeenLastCalledWith({ email: 'jrivera@cuny.edu', token: '123456', type: 'email_change' });
    await checkCodeWith(sb, 'jrivera@cuny.edu', '123456', 'email');
    expect(auth.verifyOtp).toHaveBeenLastCalledWith({ email: 'jrivera@cuny.edu', token: '123456', type: 'email' });
  });

  it('a wrong or expired code comes back as otp_expired', async () => {
    const { sb } = authClient(null, { verifyOtp: { data: { user: null, session: null }, error: err('otp_expired') } });
    expect(await checkCodeWith(sb, 'jrivera@cuny.edu', '000000', 'email')).toStrictEqual({ ok: false, error: 'otp_expired' });
  });
});

describe('sessionEmailWith', () => {
  it('the email of a signed-in user; null for an anonymous user or no session', async () => {
    expect(await sessionEmailWith(authClient({ id: 'u1', email: 'JRivera@cuny.edu' }).sb)).toBe('jrivera@cuny.edu');
    expect(await sessionEmailWith(authClient({ id: 'a', is_anonymous: true }).sb)).toBeNull();
    expect(await sessionEmailWith(authClient(null).sb)).toBeNull();
  });
});
