// Keeps supabase/seed.sql in step with src/lib/mock.ts: the test fails when they differ, and
// `npm run gen:seed` (WRITE_SEED=1) rewrites the file.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ITEMS } from '@/lib/mock';
import { buildSeedSql, demoSellers } from '@/lib/algo/seed';

const SEED = fileURLToPath(new URL('../supabase/seed.sql', import.meta.url));

describe('supabase/seed.sql', () => {
  // `npm run gen:seed` sets WRITE_SEED=1 and regenerates the file from mock.ts.
  it('is exactly what mock.ts generates', () => {
    const sql = buildSeedSql();
    if (process.env.WRITE_SEED === '1') writeFileSync(SEED, sql);
    expect(existsSync(SEED)).toBe(true);
    expect(readFileSync(SEED, 'utf8')).toBe(sql);
  });

  it('has one demo seller per distinct seller and every listing', () => {
    const sellers = demoSellers();
    expect([...sellers.keys()]).toStrictEqual(['Andre K.', 'Kiara M.', 'Maya L.', 'Ari P.', 'Sam T.', 'Devon S.']);
    const sql = buildSeedSql();
    for (const it of ITEMS) expect(sql).toContain("('" + it.id + "', ");
  });

  it('keeps curly quotes, dashes and apostrophes intact', () => {
    const sql = buildSeedSql([{ ...ITEMS[0], desc: 'It’s “fine” – O\'Neil' }]);
    expect(sql).toContain("'It’s “fine” – O''Neil'");
  });

  it('rejects a seller whose cards disagree', () => {
    expect(() => buildSeedSql([ITEMS[1], { ...ITEMS[4], smeta: 'BMCC · ★ 1.0 · 1 pieces sold' }])).toThrow(/Kiara M\./);
  });
});
