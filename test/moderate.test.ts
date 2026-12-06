// Unit tests for scripts/moderate.mts (v0.5): the command line, the id check that guards the SQL, the
// statements' rules (only a held listing changes; reject deletes), and the list the moderator reads.
// The statements run for real against dev in test/live/moderate.test.ts.

import { describe, expect, it } from 'vitest';
import { approveSql, DEV_REF, formatHeld, listSql, parseArgs, PROD_REF, rejectSql, type HeldRow } from '../scripts/moderate.mjs';

const ID = 'l' + '0123456789abcdef'.repeat(2);

describe('moderate: the command line', () => {
  it('dev by default; production only with --prod and CONFIRM_PROD set to its ref', () => {
    expect(parseArgs(['list'], undefined)).toStrictEqual({ ref: DEV_REF, command: { action: 'list' } });
    expect(parseArgs(['approve', ID], undefined)).toStrictEqual({ ref: DEV_REF, command: { action: 'approve', id: ID } });
    expect(parseArgs(['reject', ID, '--prod'], undefined)).toMatchObject({ error: expect.stringContaining('Refusing production') });
    expect(parseArgs(['reject', ID, '--prod'], DEV_REF)).toMatchObject({ error: expect.stringContaining('Refusing production') });
    expect(parseArgs(['--prod', 'reject', ID], PROD_REF)).toStrictEqual({ ref: PROD_REF, command: { action: 'reject', id: ID } });
  });

  it('refuses anything but a listing id, before any SQL is built', () => {
    for (const bad of ["x' or '1'='1", 'bio', ID.toUpperCase(), ID + 'a', "l0123456789abcdef0123456789abcde'", '']) {
      expect(parseArgs(['approve', bad], undefined)).toMatchObject({ error: expect.stringContaining('Not a listing id') });
      expect(() => approveSql(bad)).toThrow();
      expect(() => rejectSql(bad)).toThrow();
    }
    expect(parseArgs(['approve'], undefined)).toMatchObject({ error: expect.stringContaining('Usage') });
    expect(parseArgs(['list', ID], undefined)).toMatchObject({ error: expect.stringContaining('Usage') });
    expect(parseArgs(['delete', ID], undefined)).toMatchObject({ error: expect.stringContaining('Usage') });
  });
});

describe('moderate: the statements', () => {
  it('approve and reject change only a listing that is still held, and log the decision', () => {
    expect(approveSql(ID)).toContain("update public.listings set in_review = false where id = '" + ID + "' and in_review");
    expect(rejectSql(ID)).toContain("delete from public.listings where id = '" + ID + "' and in_review");
    expect(approveSql(ID)).toContain("decision = 'approved'");
    expect(rejectSql(ID)).toContain("decision = 'rejected'");
    expect(listSql()).toContain('where l.in_review');
  });
});

describe('moderate: the list', () => {
  const row: HeldRow = {
    id: ID, held: 'Dec 5, 2:02 PM', seller: 'Amara O.', kind: 'diy', price: 22, title: 'Crochet bucket hat',
    descr: 'Pick it up at my apartment.', verdict: 'review', category: 'off_campus', source: 'claude', photos: 'u1/a.jpg u1/b.jpg',
  };

  it('reads as one block per listing, with the Storage link for the photos', () => {
    expect(formatHeld([row], DEV_REF).split('\n')).toStrictEqual([
      '1 held for review, oldest first:', '',
      ID + ' · held Dec 5, 2:02 PM · Amara O. · DIY Product · $22',
      '  Crochet bucket hat',
      '  “Pick it up at my apartment.”',
      '  Safety: review · off_campus (claude)',
      '  Photos: u1/a.jpg, u1/b.jpg', '',
      'Look at the photos in the dashboard: https://supabase.com/dashboard/project/' + DEV_REF + '/storage/buckets/listing-photos',
      'Then: npm run moderate -- approve <id>   or   npm run moderate -- reject <id>',
    ]);
    expect(formatHeld([], DEV_REF)).toBe('No listings are held for review.');
    expect(formatHeld([row], PROD_REF)).toContain('(with --prod)');
  });

  it('drops control characters from what students wrote (no escape codes in the terminal)', () => {
    const text = formatHeld([{ ...row, title: 'Hat\u001b[2J\u0007', descr: 'a\nb', photos: '' }], DEV_REF);
    expect(text).not.toMatch(/[\u0000-\u0009\u000b-\u001f]/);
    expect(text).toContain('Photos: none');
  });
});
