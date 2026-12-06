// Tests for Studio's Share and Settings' "Stop sharing my Studio" (v0.5) through view(): the real link
// is copied and named in the toast, a refused copy still shows it, a failed save shows the error toast,
// an unverified session verifies first, and the pure demo keeps the prototype's toast. Supabase and
// fetch are faked; the route and the page are tested in src/app/api/portfolio and src/server.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { fakeDb } from '../../test/helpers/fakeDb';
import type { Patch } from './store';
import type { State } from './state';

const sbCtx = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./supabase/client', () => ({ browserSupabase: () => sbCtx.client }));
vi.mock('./account', () => ({ ensureSession: async () => 'u1', syncAccountWith: async () => 'me', sessionEmailWith: async () => 'sam.lee@stu.bmcc.cuny.edu' }));

const HOST = 'studioloop-rouge.vercel.app';
let slug: string | null;
let postStatus: number;
let fetchMock: ReturnType<typeof vi.fn>;
let writeText: ReturnType<typeof vi.fn>;

async function app(opts: { verified?: boolean } = {}) {
  sbCtx.client = fakeDb({
    app_settings: [{ id: 1, show_demo_sellers: false }], listing_cards: [],
    profiles: [{ id: 'me', user_id: 'u1', is_demo: false, display_name: 'Sam L.' }],
    ratings: [], follows: [], listings: [], deals: [], messages: [], questions: [], question_messages: [],
  }).client;
  vi.resetModules();
  const api = await import('./api');
  const { makeActions } = await import('./actions');
  const { view } = await import('./view');
  const { initialState } = await import('./state');
  let st: State = { ...initialState(), screen: 'studio', signed: true, first: 'Sam' };
  const get = () => st;
  const set = (p: Patch) => { st = { ...st, ...(typeof p === 'function' ? p(st) : p) }; };
  const toasts: string[] = [];
  const a = makeActions({ get, set, later: () => {}, clearTimers: () => {} });
  api.setApiListener({ get, set, rerender: () => {}, toast: (t) => { toasts.push(t); } });
  await api.syncAccount(st);
  if (opts.verified !== false) await api.restoreAccount();
  await api.loadStudio();
  await vi.waitFor(() => expect(fetchMock.mock.calls.some((c) => c[0] === '/api/portfolio')).toBe(true));
  await new Promise((r) => setTimeout(r, 0));
  return { api, get, set, toasts, v: () => view(st, a) };
}

const calls = (method: string) => fetchMock.mock.calls.filter((c) => c[0] === '/api/portfolio' && (c[1]?.method ?? 'GET') === method);

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://dev.example');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'pk');
  slug = null;
  postStatus = 200;
  fetchMock = vi.fn(async (url: string, init?: { method?: string }) => {
    if (url !== '/api/portfolio') return new Response('{}', { status: 404 });
    const method = init?.method ?? 'GET';
    if (method === 'POST') {
      if (postStatus !== 200) return new Response(JSON.stringify({ error: 'unavailable' }), { status: postStatus });
      slug = slug ?? 'sam-ab12';
    }
    if (method === 'DELETE') { slug = null; return new Response(JSON.stringify({ ok: true })); }
    return new Response(JSON.stringify({ slug }));
  });
  vi.stubGlobal('fetch', fetchMock);
  writeText = vi.fn(async () => {});
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  vi.stubGlobal('window', { location: { origin: 'https://' + HOST, host: HOST } });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); sbCtx.client = null; });

describe('Studio’s Share', () => {
  it('makes your link, copies it, names it in the toast, and reads Copied', async () => {
    const { v, get } = await app();
    expect(v()).toMatchObject({ shareLabel: 'Share', portfolioOn: false });
    v().share();
    await vi.waitFor(() => expect(get().toast).toBe('Link copied: ' + HOST + '/m/sam-ab12'));
    expect(writeText).toHaveBeenCalledWith('https://' + HOST + '/m/sam-ab12');
    expect(v()).toMatchObject({ shareLabel: 'Copied', portfolioOn: true });
  });

  it('where the browser refuses the copy, the toast still gives the link', async () => {
    writeText.mockRejectedValue(new Error('NotAllowedError'));
    const { v, get } = await app();
    v().share();
    await vi.waitFor(() => expect(get().toast).toBe('Couldn’t copy. Your link: ' + HOST + '/m/sam-ab12'));
    expect(v().shareLabel).toBe('Share');
  });

  it('starts the clipboard write during the tap where ClipboardItem exists (Safari)', async () => {
    const write = vi.fn(async (items: { data: Record<string, Promise<Blob>> }[]) => { await items[0].data['text/plain']; });
    vi.stubGlobal('ClipboardItem', class { constructor(public data: Record<string, Promise<Blob>>) {} });
    vi.stubGlobal('navigator', { clipboard: { write, writeText } });
    const { v, get } = await app();
    v().share();
    expect(write).toHaveBeenCalledTimes(1); // before the server has answered
    await vi.waitFor(() => expect(get().toast).toBe('Link copied: ' + HOST + '/m/sam-ab12'));
    expect(writeText).not.toHaveBeenCalled();
  });

  it('a save that fails after one retry shows the error toast and keeps Share', async () => {
    postStatus = 503;
    const { v, toasts } = await app();
    v().share();
    await vi.waitFor(() => expect(toasts).toContain('Couldn’t save. Try again.'), { timeout: 5000 });
    expect(calls('POST')).toHaveLength(2);
    expect(v()).toMatchObject({ shareLabel: 'Share', portfolioOn: false });
  });

  it('a session without a verified CUNY email verifies first, with the Create line', async () => {
    const { v, get } = await app({ verified: false });
    v().share();
    expect(get().screen).toBe('create');
    expect(v().detourNote).toBe('Verify your CUNY email to share your Studio.');
    expect(calls('POST')).toHaveLength(0);
  });

  it('the pure demo keeps the prototype’s toast', async () => {
    vi.unstubAllEnvs();
    vi.resetModules();
    const { view } = await import('./view');
    const { makeActions } = await import('./actions');
    const { initialState } = await import('./state');
    let st: State = { ...initialState(), screen: 'studio', first: 'Sam' };
    const set = (p: Patch) => { st = { ...st, ...(typeof p === 'function' ? p(st) : p) }; };
    const a = makeActions({ get: () => st, set, later: () => {}, clearTimers: () => {} });
    view(st, a).share();
    expect(st).toMatchObject({ shared: true, toast: 'Link copied: studioloop.app/sam' });
    expect(view(st, a).portfolioOn).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('Settings’ “Stop sharing my Studio”', () => {
  it('shows only while your Studio has a link, and turns it off', async () => {
    slug = 'sam-ab12';
    const { v, get, set } = await app();
    expect(v().portfolioOn).toBe(true);
    set({ screen: 'settings' });
    const { Settings } = await import('../screens/Settings');
    expect(renderToStaticMarkup(createElement(Settings, { v: v() }))).toContain('<button type="button" class="li"><div style="flex:1"><b>Stop sharing my Studio</b></div></button>');
    v().stopSharing();
    await vi.waitFor(() => expect(get().toast).toBe('Your Studio link is off.'));
    expect(calls('DELETE')).toHaveLength(1);
    expect(v().portfolioOn).toBe(false);
    expect(renderToStaticMarkup(createElement(Settings, { v: v() }))).not.toContain('Stop sharing my Studio');
  });
});
