// Tests for loadPortfolio(), the public page's content (v0.5), with an in-memory Supabase. The page is
// read with the admin client for signed-out visitors, so these check that it repeats RLS's rules: no
// paused or held listing, no other student's work, no sample student, and public fields only.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../../test/helpers/fakeDb';
import { fakeStorage } from '../../test/helpers/photos';

const ctx = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('@/server/supabase', () => ({ adminSupabase: () => ctx.db }));

import { loadPortfolio, loadPortfolioPhoto } from './portfolio';

const listing = (id: string, seller: string, title: string, extra: Record<string, unknown> = {}) => ({
  id, seller_id: seller, kind: 'diy', title, price: 18, tile: '#EADCF2', ic: 'gem', status: 'live', mto: false, in_review: false, ...extra,
});
let storage: ReturnType<typeof fakeStorage>;
let tables: Record<string, Record<string, unknown>[]>;

beforeEach(() => {
  const db = fakeDb({
    profiles: [
      { id: 'amara', user_id: 'u-amara', is_demo: false, display_name: 'Amara O.', ini: 'AO', avatar_bg: '#5B2A86', college: 'BMCC',
        major: 'Fine Arts (ART)', interests: ['Crochet', 'Jewelry', 'Art'], why: ['sell'], notif: { deals: true }, cuny_email: 'amara.okafor@login.cuny.edu',
        first_name: 'Amara', last_name: 'Okafor', portfolio_slug: 'amara-7k2f' },
      { id: 'maya', user_id: null, is_demo: true, display_name: 'Maya L.', ini: 'ML', avatar_bg: '#5B2A86', college: 'BMCC', major: null, interests: [], portfolio_slug: 'maya-0000' },
    ],
    listings: [
      listing('hat', 'amara', 'Crochet bucket hat', { mto: true }),
      listing('tote', 'amara', 'Market tote', { status: 'sold', price: 28 }),
      listing('ring', 'amara', 'Ring set', { status: 'paused' }),
      listing('held', 'amara', 'Held one', { in_review: true }),
      listing('lamp', 'ye', 'Desk lamp'),
    ],
    deals: [
      { listing_id: 'hat', seller_id: 'amara', stage: 'done' }, { listing_id: 'hat', seller_id: 'amara', stage: 'done' },
      { listing_id: 'hat', seller_id: 'amara', stage: 'booked' }, { listing_id: 'lamp', seller_id: 'ye', stage: 'done' },
    ],
    ratings: [{ ratee_id: 'amara', stars: 5 }, { ratee_id: 'amara', stars: 4 }],
    listing_photos: [{ listing_id: 'hat', path: 'u-amara/hat-1.jpg', position: 0 }, { listing_id: 'hat', path: 'u-amara/hat-2.jpg', position: 1 }],
  });
  tables = db.tables;
  storage = fakeStorage();
  const bucket = { ...storage.bucket, download: vi.fn(async (path: string) => ({ data: new Blob(['jpeg:' + path], { type: 'image/jpeg' }), error: null })) };
  ctx.db = { ...(db.client as object), storage: { from: () => bucket } };
});

describe('loadPortfolio', () => {
  it('shows the card, the stats and the live and sold works, with the first photo', async () => {
    const p = await loadPortfolio('amara-7k2f');
    expect(p).toMatchObject({ name: 'Amara O.', ini: 'AO', avatarBg: '#5B2A86', meta: 'BMCC · Crochet & Jewelry · Fine\u00a0Arts\u00a0major', pieces: '2', sold: '3', rating: '4.5', ratingLabel: '★ rating' });
    expect(p!.works.map((w) => [w.t, w.kind, w.meta, w.price])).toStrictEqual([['Crochet bucket hat', 'DIY Product', 'Made to order', '$18'], ['Market tote', 'DIY Product', 'Sold out', '$28']]);
    // The page's own photo route, never a signed Storage URL (its path starts with the auth user id).
    expect(p!.works.map((w) => w.photo)).toStrictEqual(['/m/amara-7k2f/photo/0', '']);
    expect(storage.signed).toStrictEqual([]);
  });

  it('never returns an email, a last name, onboarding answers, settings or ids', async () => {
    const text = JSON.stringify(await loadPortfolio('amara-7k2f'));
    for (const secret of ['okafor', 'Okafor', 'cuny.edu', 'sell', 'deals', 'u-amara', '"amara"', 'ring', 'Held one', 'Desk lamp']) {
      expect(text).not.toContain(secret);
    }
    expect(Object.keys((await loadPortfolio('amara-7k2f'))!).sort()).toStrictEqual(['avatarBg', 'ini', 'meta', 'name', 'pieces', 'rating', 'ratingLabel', 'sold', 'works']);
  });

  it('no page for an unknown or malformed slug, or a sample student; "–" with no ratings', async () => {
    expect(await loadPortfolio('amara-zzzz')).toBeNull();
    expect(await loadPortfolio('../amara')).toBeNull();
    expect(await loadPortfolio('maya-0000')).toBeNull();
    tables.ratings = [];
    expect(await loadPortfolio('amara-7k2f')).toMatchObject({ rating: '–', ratingLabel: 'no\u00a0rating\u00a0yet' });
  });

  it('serves a work’s first photo by its place on the page, and nothing for a stopped link or a hidden work', async () => {
    const photo = await loadPortfolioPhoto('amara-7k2f', 0);
    expect(photo?.type).toBe('image/jpeg');
    expect(new TextDecoder().decode(photo!.bytes)).toBe('jpeg:u-amara/hat-1.jpg');
    expect(await loadPortfolioPhoto('amara-7k2f', 1)).toBeNull(); // the tote has no photo
    expect(await loadPortfolioPhoto('amara-7k2f', 9)).toBeNull();
    expect(await loadPortfolioPhoto('amara-7k2f', -1)).toBeNull();
    tables.profiles[0].portfolio_slug = null; // Stop sharing
    expect(await loadPortfolioPhoto('amara-7k2f', 0)).toBeNull();
  });
});
