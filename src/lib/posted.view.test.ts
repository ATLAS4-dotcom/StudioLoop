// The Posted screen through the real view(): a listing Safety holds for review gets the review heading
// and the sub-line "Loopy tells you when Safety approves it."; any other keeps the prototype's lines.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Patch } from './store';
import type { State } from './state';

import { fakeStorage, stubPhotoEncoding } from '../../test/helpers/photos';

// A signed-in browser whose photo upload succeeds: every listing needs a photo (T1).
vi.mock('./supabase/client', () => ({ browserSupabase: () => client }));
let client: unknown = {};
vi.mock('./account', () => ({ ensureSession: async () => 'u1', syncAccountWith: async () => 'me' }));

beforeEach(() => {
  vi.stubGlobal('window', {});
  stubPhotoEncoding();
  client = { storage: fakeStorage().storage, from: () => ({ insert: async () => ({ error: null }) }) };
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('Posted screen sub-line', () => {
  it('says Loopy reports Safety’s approval for a held listing only', async () => {
    vi.resetModules();
    const api = await import('./api');
    const { makeActions } = await import('./actions');
    const { view } = await import('./view');
    const { initialState } = await import('./state');
    let st: State = { ...initialState(), signed: true, screen: 'posted' };
    const get = () => st;
    const set = (p: Patch) => { st = { ...st, ...(typeof p === 'function' ? p(st) : p) }; };
    const a = makeActions({ get, set, later: () => {}, clearTimers: () => {} });
    api.setApiListener({ get, rerender: () => {}, toast: () => {} });

    const posted = { id: 'p1', k: 'diy' as const, t: 'Hat', cat: 'Crochet', p: 20, tile: '#E0EAD8', ic: 'hat' as const };
    set({ posted: [posted], lastTitle: 'Hat' });
    expect(view(st, a).postedSub).toBe('“Hat” is in classmates’ feeds now. Loopy tells you when someone wants it.');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'l99', in_review: true }))));
    api.pickPostPhoto(0, new File(['x'], 'p.jpg', { type: 'image/jpeg' }));
    await new Promise((r) => setTimeout(r, 0));
    api.publishListing(posted);
    await new Promise((r) => setTimeout(r, 0));
    expect(vi.mocked(fetch)).toHaveBeenCalledWith('/api/listings', expect.anything());
    expect(view(st, a)).toMatchObject({ postedHeading: 'Sent to Safety review. It goes live once approved.', postedSub: 'Loopy tells you when Safety approves it.' });
  });
});
