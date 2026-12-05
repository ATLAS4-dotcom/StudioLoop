// Unit tests for scripts/cleanup-photos.mts: which unlinked photo rows and stray files it deletes.
// The planner is pure; the script around it only reads and deletes what this decides.

import { describe, expect, it } from 'vitest';
import { MAX_AGE_MS, planCleanup } from '../scripts/cleanup-photos.mjs';

const NOW = Date.parse('2026-12-06T12:00:00Z');
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const DAY = MAX_AGE_MS;

describe('planCleanup', () => {
  it('deletes unlinked rows older than 24 hours, and their files', () => {
    const plan = planCleanup({
      unlinkedRows: [{ id: 'a', path: 'u1/old.jpg', created_at: ago(DAY + 1) }, { id: 'b', path: 'u1/new.jpg', created_at: ago(DAY - 1) }],
      files: [{ path: 'u1/old.jpg', created_at: ago(DAY + 1) }, { path: 'u1/new.jpg', created_at: ago(DAY - 1) }],
      rowPaths: ['u1/old.jpg', 'u1/new.jpg'], demoFolders: [], now: NOW,
    });
    expect(plan.rows.map((r) => r.id)).toStrictEqual(['a']);
    expect(plan.files).toStrictEqual(['u1/old.jpg']);
  });

  it('deletes files with no row at all once they are 24 hours old; files of linked rows stay', () => {
    const plan = planCleanup({
      unlinkedRows: [],
      files: [{ path: 'u1/stray.jpg', created_at: ago(DAY) }, { path: 'u1/young.jpg', created_at: ago(1000) }, { path: 'u1/live.jpg', created_at: ago(DAY * 9) }],
      rowPaths: ['u1/live.jpg'], demoFolders: [], now: NOW,
    });
    expect(plan).toStrictEqual({ rows: [], files: ['u1/stray.jpg'] });
  });

  it('never touches a demo seller’s folder', () => {
    const plan = planCleanup({
      unlinkedRows: [{ id: 'd', path: '5eed0000-0000-4000-8000-000000000003/x.jpg', created_at: ago(DAY * 2) }],
      files: [{ path: '5eed0000-0000-4000-8000-000000000003/x.jpg', created_at: ago(DAY * 2) }, { path: '5eed0000-0000-4000-8000-000000000003/y.jpg', created_at: ago(DAY * 2) }],
      rowPaths: ['5eed0000-0000-4000-8000-000000000003/x.jpg'], demoFolders: ['5eed0000-0000-4000-8000-000000000003'], now: NOW,
    });
    expect(plan).toStrictEqual({ rows: [], files: [] });
  });
});

describe('planCleanup without a file date', () => {
  it('keeps a file Storage gives no creation time for', () => {
    expect(planCleanup({ unlinkedRows: [], files: [{ path: 'u1/x.jpg', created_at: null }], rowPaths: [], demoFolders: [], now: NOW }).files).toStrictEqual([]);
  });
});
