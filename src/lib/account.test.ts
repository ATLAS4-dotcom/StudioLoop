// Tests for the account sync's free-times step (replaceFreeTimes) against the in-memory Supabase.
// The full profile sync runs against the real database in test/live (npm run test:live).

import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fakeDb } from '../../test/helpers/fakeDb';
import { replaceFreeTimes } from './account';

const hours = (rows: Record<string, unknown>[]) => rows.map((r) => r.day + '-' + r.hour).sort();

describe('replaceFreeTimes', () => {
  it('adds the new hours, keeps the unchanged ones and removes the rest', async () => {
    const db = fakeDb({ free_times: [{ profile_id: 'me', day: 1, hour: 12 }, { profile_id: 'me', day: 2, hour: 13 }, { profile_id: 'other', day: 2, hour: 13 }] });
    await replaceFreeTimes(db.client as SupabaseClient, 'me', [{ day: 1, hour: 12 }, { day: 4, hour: 15 }]);
    expect(hours(db.tables.free_times.filter((r) => r.profile_id === 'me'))).toStrictEqual(['1-12', '4-15']);
    expect(db.tables.free_times.filter((r) => r.profile_id === 'other')).toHaveLength(1);
  });

  it('a failed insert removes nothing, so the user never ends up with no free times', async () => {
    const db = fakeDb({ free_times: [{ profile_id: 'me', day: 1, hour: 12 }] }, { fail: ['free_times'] });
    await expect(replaceFreeTimes(db.client as SupabaseClient, 'me', [{ day: 4, hour: 15 }])).rejects.toThrow('Free times insert failed');
    expect(db.tables.free_times).toStrictEqual([{ profile_id: 'me', day: 1, hour: 12 }]);
  });

  it('clearing every hour removes them all', async () => {
    const db = fakeDb({ free_times: [{ profile_id: 'me', day: 1, hour: 12 }, { profile_id: 'me', day: 3, hour: 10 }] });
    await replaceFreeTimes(db.client as SupabaseClient, 'me', []);
    expect(db.tables.free_times).toStrictEqual([]);
  });
});
