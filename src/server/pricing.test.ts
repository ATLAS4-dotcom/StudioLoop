// Tests for the price comparisons behind the fair range: demo sellers' seeded prices count only while the
// demo switch (app_settings.show_demo_sellers) is on.

import { describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../../test/helpers/fakeDb';

const ctx = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('@/server/supabase', () => ({ adminSupabase: () => ctx.db }));

import { pricingData } from './pricing';

const listings = [
  { kind: 'diy', cat: 'Crochet', price: 26, seller_id: 'demo1' },
  { kind: 'diy', cat: 'Crochet', price: 30, seller_id: 'real1' },
  { kind: 'diy', cat: 'Jewelry', price: 15, seller_id: 'real1' },
];
const profiles = [{ id: 'demo1', is_demo: true }, { id: 'real1', is_demo: false }];

describe('pricingData', () => {
  it('counts demo sellers’ prices while they are shown', async () => {
    ctx.db = fakeDb({ listings, profiles, app_settings: [{ id: 1, show_demo_sellers: true }] }).client;
    expect((await pricingData('diy', 'Crochet')).comps).toStrictEqual([26, 30]);
  });

  it('leaves them out once demo sellers are switched off', async () => {
    ctx.db = fakeDb({ listings, profiles, app_settings: [{ id: 1, show_demo_sellers: false }] }).client;
    expect((await pricingData('diy', 'Crochet')).comps).toStrictEqual([30]);
  });

  it('a missing switch row counts as on (the column default, as in the SQL helper)', async () => {
    ctx.db = fakeDb({ listings, profiles }).client;
    expect((await pricingData('diy', 'Crochet')).comps).toStrictEqual([26, 30]);
  });

  it('an unreadable switch counts as off, so demo prices never reach a real-only market by accident', async () => {
    ctx.db = fakeDb({ listings, profiles }, { fail: ['app_settings'] }).client;
    expect((await pricingData('diy', 'Crochet')).comps).toStrictEqual([30]);
  });
});
