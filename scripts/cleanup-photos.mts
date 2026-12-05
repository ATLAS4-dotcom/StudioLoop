// Removes listing photos nobody will ever see (T2). Run it by hand: `npm run cleanup:photos` lists what
// it would delete; `npm run cleanup:photos -- --apply` deletes it. Dev only for now (it refuses the
// production project); there is no scheduler yet, because a Vercel Cron would need a fifth env var.
// Runs with Node's built-in TypeScript support, so it imports nothing from src/ (no path aliases).
//
// What goes, when older than 24 hours:
//   1. listing_photos rows with no listing (uploads for a post that was never published), then their files;
//   2. files in the listing-photos bucket with no listing_photos row at all (e.g. the row insert failed).
// Rows are deleted before files, so no row ever points at a missing file. Demo sellers are never touched.

import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/** The production project's ref (same as test/live/target.ts). This script refuses to run against it. */
export const PROD_REF = 'yuzgsoemkvbowikkomsw';
/** How old an unlinked photo or a file without a row must be before it is removed. */
export const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const BUCKET = 'listing-photos';

export type UnlinkedRow = { id: string; path: string; created_at: string };
// created_at is null when Storage doesn't report it; such a file is never treated as old.
export type StoredFile = { path: string; created_at: string | null };

/**
 * Decides what to delete. Pure, so it is unit tested without a database.
 * @param input.unlinkedRows listing_photos rows whose listing_id is null.
 * @param input.files Every file in the bucket, as "<folder>/<name>".
 * @param input.rowPaths The path of every listing_photos row, linked or not.
 * @param input.demoFolders Folders that belong to demo sellers (their profile ids and auth user ids).
 * @param input.now The current time in ms.
 * @returns The rows to delete (first) and the files to delete (after the rows).
 */
export function planCleanup(input: {
  unlinkedRows: UnlinkedRow[]; files: StoredFile[]; rowPaths: string[]; demoFolders: string[]; now: number;
}): { rows: UnlinkedRow[]; files: string[] } {
  const old = (createdAt: string | null) => !!createdAt && input.now - Date.parse(createdAt) >= MAX_AGE_MS;
  const demo = new Set(input.demoFolders);
  const isDemo = (path: string) => demo.has(path.split('/')[0]);
  const rows = input.unlinkedRows.filter((r) => old(r.created_at) && !isDemo(r.path));
  const withRow = new Set(input.rowPaths);
  const strays = input.files.filter((f) => !withRow.has(f.path) && old(f.created_at) && !isDemo(f.path)).map((f) => f.path);
  return { rows, files: [...new Set([...rows.map((r) => r.path), ...strays])] };
}

// Every file in the bucket. Files sit one folder deep: "<auth user id>/<file>".
async function listFiles(admin: SupabaseClient): Promise<StoredFile[]> {
  const out: StoredFile[] = [];
  const top = await admin.storage.from(BUCKET).list('', { limit: 1000 });
  if (top.error) throw new Error('Could not list the bucket: ' + top.error.message);
  for (const folder of top.data.filter((x) => x.id === null)) {
    for (let offset = 0; ; offset += 1000) {
      const page = await admin.storage.from(BUCKET).list(folder.name, { limit: 1000, offset });
      if (page.error) throw new Error('Could not list a folder: ' + page.error.message);
      out.push(...page.data.filter((x) => x.id !== null).map((x) => ({ path: folder.name + '/' + x.name, created_at: x.created_at })));
      if (page.data.length < 1000) break;
    }
  }
  return out;
}

// Reads a whole table column past the API's 1,000-row page size.
async function allRows<T>(read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const page = await read(from, from + 999);
    if (page.error) throw new Error(page.error.message);
    out.push(...(page.data || []));
    if (!page.data || page.data.length < 1000) return out;
  }
}

async function main(): Promise<void> {
  if (existsSync('.env.local')) process.loadEnvFile('.env.local');
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local.');
  if (url.includes(PROD_REF)) throw new Error('cleanup:photos runs against the dev project only: .env.local points at production.');
  const apply = process.argv.includes('--apply');
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const demo = await admin.from('profiles').select('id, user_id').eq('is_demo', true);
  if (demo.error) throw new Error('Could not read the demo sellers: ' + demo.error.message);
  const demoFolders = demo.data.flatMap((d) => [d.id as string, d.user_id as string | null]).filter((x): x is string => !!x);
  const unlinkedRows = await allRows<UnlinkedRow>((a, b) => admin.from('listing_photos').select('id, path, created_at').is('listing_id', null).order('created_at').range(a, b));
  const rowPaths = (await allRows<{ path: string }>((a, b) => admin.from('listing_photos').select('path').order('path').range(a, b))).map((r) => r.path);
  const plan = planCleanup({ unlinkedRows, files: await listFiles(admin), rowPaths, demoFolders, now: Date.now() });

  console.log((apply ? 'Deleting ' : 'Would delete ') + plan.rows.length + ' unlinked photo row(s) and ' + plan.files.length + ' file(s) older than 24 hours.');
  for (const path of plan.files) console.log('  ' + path);
  if (!apply) { console.log('Dry run. Add --apply to delete.'); return; }

  if (plan.rows.length) {
    // Only rows still unlinked: a listing published meanwhile keeps its photo.
    const gone = await admin.from('listing_photos').delete().in('id', plan.rows.map((r) => r.id)).is('listing_id', null).select('path');
    if (gone.error) throw new Error('Could not delete the rows: ' + gone.error.message);
    const kept = new Set(plan.rows.map((r) => r.path).filter((p) => !(gone.data || []).some((g) => g.path === p)));
    plan.files = plan.files.filter((p) => !kept.has(p));
  }
  for (let i = 0; i < plan.files.length; i += 100) {
    const r = await admin.storage.from(BUCKET).remove(plan.files.slice(i, i + 100));
    if (r.error) throw new Error('Could not delete files: ' + r.error.message);
  }
  console.log('Done.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error('cleanup:photos failed: ' + (e instanceof Error ? e.message : String(e))); process.exit(1); });
}
