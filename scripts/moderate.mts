// The moderator's tool for listings Safety holds (v0.5). An admin runs it by hand; there is no screen.
//   npm run moderate -- list                  the held listings, oldest first, with why Safety held each
//   npm run moderate -- approve <listing id>  it goes live in Discover
//   npm run moderate -- reject <listing id>   it is deleted (a seller can't bring it back)
// Dev by default. Add --prod for production, which also needs CONFIRM_PROD=yuzgsoemkvbowikkomsw.
//
// It talks to the database through the Supabase CLI (`supabase db query --remote=<ref>`), which uses
// the admin's own Supabase login, so no secret key is read or needed (production's lives only in
// Vercel). Runs with Node's built-in TypeScript support and imports nothing from src/.

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/** The dev and production project refs (as in CLAUDE.md and scripts/supabase-prod.sh). */
export const DEV_REF = 'ygacqgvdesbteppeulnq';
export const PROD_REF = 'yuzgsoemkvbowikkomsw';

/** A real listing's id: "l" and a uuid without dashes (the listings.id default). */
export const LISTING_ID = /^l[0-9a-f]{32}$/;

export type Command = { action: 'list' } | { action: 'approve' | 'reject'; id: string };

const USAGE = 'Usage: npm run moderate -- list | approve <listing id> | reject <listing id> [--prod]';

/**
 * Reads the command line.
 * @param args The arguments after the script name.
 * @param confirmProd The CONFIRM_PROD environment variable.
 * @returns The project ref and the command, or an error to print.
 * Security: the listing id must be exactly the listings.id format before any SQL is built, so nothing
 *   typed reaches a query unchecked; production needs its ref typed out, as scripts/supabase-prod.sh does,
 *   so a copied command or a shell history entry can't change production by accident.
 */
export function parseArgs(args: string[], confirmProd: string | undefined): { ref: string; command: Command } | { error: string } {
  const prod = args.includes('--prod');
  const rest = args.filter((a) => a !== '--prod');
  if (prod && confirmProd !== PROD_REF) return { error: 'Refusing production: set CONFIRM_PROD=' + PROD_REF + ' to run this there.' };
  const ref = prod ? PROD_REF : DEV_REF;
  const [action, id, extra] = rest;
  if (action === 'list' && id === undefined) return { ref, command: { action: 'list' } };
  if ((action === 'approve' || action === 'reject') && id !== undefined && extra === undefined) {
    if (!LISTING_ID.test(id)) return { error: 'Not a listing id: ' + JSON.stringify(id) + ' (expected "l" and 32 hex characters).' };
    return { ref, command: { action, id } };
  }
  return { error: USAGE };
}

/** The held listings, oldest first, with the seller, Safety's reason and the photo paths. Read-only. */
export function listSql(): string {
  return `select l.id, to_char(l.created_at at time zone 'America/New_York', 'Mon FMDD, FMHH12:MI AM') as held,
  p.display_name as seller, l.kind, l.price, l.title, left(coalesce(l.descr, ''), 150) as descr,
  coalesce(r.verdict, '?') as verdict, coalesce(r.category, 'unknown') as category, coalesce(r.source, 'unknown') as source,
  coalesce((select string_agg(ph.path, ' ' order by ph.position) from public.listing_photos ph where ph.listing_id = l.id), '') as photos
from public.listings l
join public.profiles p on p.id = l.seller_id
left join public.listing_reviews r on r.listing_id = l.id
where l.in_review
order by l.created_at;`;
}

// The id goes into the SQL as a literal, so it is checked here too, not only in parseArgs.
function checkedId(id: string): string {
  if (!LISTING_ID.test(id)) throw new Error('Not a listing id: ' + JSON.stringify(id));
  return id;
}

// Logs the decision. A listing held before the log existed has no row yet, so one is made.
function logDecision(source: string, decision: 'approved' | 'rejected'): string {
  return `logged as (
  insert into public.listing_reviews (listing_id, seller_id, title, verdict, category, source, decision, decided_at)
  select id, seller_id, title, 'review', 'unknown', 'unknown', '${decision}', now() from ${source}
  on conflict (listing_id) do update set decision = '${decision}', decided_at = now()
)`;
}

/**
 * Approves a held listing: it leaves review, so Discover shows it. Only a listing still held changes.
 * @param id A listing id (checked again here).
 * @returns One statement; it returns the listing's id and title, or no row when nothing was held.
 */
export function approveSql(id: string): string {
  return `with done as (
  update public.listings set in_review = false where id = '${checkedId(id)}' and in_review
  returning id, seller_id, title
), ${logDecision('done', 'approved')}
select id, title from done;`;
}

/**
 * Rejects a held listing by deleting it (its photo rows go with it). Pausing it would not do: a seller
 * may change their own listing's status, so they could resume it. Only a listing still held is deleted.
 * @param id A listing id (checked again here).
 * @returns One statement; it returns the listing's id and title, or no row when nothing was held.
 */
export function rejectSql(id: string): string {
  return `with gone as (
  delete from public.listings where id = '${checkedId(id)}' and in_review
  returning id, seller_id, title
), ${logDecision('gone', 'rejected')}
select id, title from gone;`;
}

/** One held listing as listSql() returns it. */
export type HeldRow = {
  id: string; held: string; seller: string; kind: string; price: number; title: string; descr: string;
  verdict: string; category: string; source: string; photos: string;
};

const KIND: Record<string, string> = { diy: 'DIY Product', used: 'Used', book: 'Textbook' };

// Students wrote the title and description: control characters are dropped so a listing can't send
// escape codes to the moderator's terminal.
function plain(text: string): string {
  return String(text).replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ');
}

/**
 * The list as the moderator reads it.
 * @param rows The held listings.
 * @param ref The project they are in (for the Storage link to look at the photos).
 * @returns Lines of text.
 */
export function formatHeld(rows: HeldRow[], ref: string): string {
  if (rows.length === 0) return 'No listings are held for review.';
  const out = [rows.length + ' held for review, oldest first:', ''];
  for (const r of rows) {
    out.push(r.id + ' · held ' + r.held + ' · ' + plain(r.seller) + ' · ' + (KIND[r.kind] ?? r.kind) + ' · $' + r.price);
    out.push('  ' + plain(r.title));
    if (r.descr) out.push('  “' + plain(r.descr) + '”');
    out.push('  Safety: ' + r.verdict + ' · ' + r.category + ' (' + r.source + ')');
    out.push('  Photos: ' + (r.photos ? r.photos.split(' ').join(', ') : 'none'));
    out.push('');
  }
  out.push('Look at the photos in the dashboard: https://supabase.com/dashboard/project/' + ref + '/storage/buckets/listing-photos');
  out.push('Then: npm run moderate -- approve <id>   or   npm run moderate -- reject <id>' + (ref === PROD_REF ? '   (with --prod)' : ''));
  return out.join('\n');
}

// Runs one statement with the Supabase CLI. Its "Target: project …" line goes to the terminal (stderr),
// so the moderator always sees which project changed.
function query<T>(ref: string, sql: string, readOnly: boolean): T[] {
  const out = execFileSync('npx', ['supabase', 'db', 'query', '--remote=' + ref, '--agent', 'no', '--output-format', 'json', readOnly ? '--read-only' : '--yes', sql], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'],
  });
  return JSON.parse(out) as T[];
}

function main(): void {
  const parsed = parseArgs(process.argv.slice(2), process.env.CONFIRM_PROD);
  if ('error' in parsed) { console.error(parsed.error); process.exit(2); }
  const { ref, command } = parsed;
  if (command.action === 'list') {
    console.log(formatHeld(query<HeldRow>(ref, listSql(), true), ref));
    return;
  }
  const sql = command.action === 'approve' ? approveSql(command.id) : rejectSql(command.id);
  const rows = query<{ id: string; title: string }>(ref, sql, false);
  if (rows.length === 0) { console.error('No held listing with id ' + command.id + ': nothing changed.'); process.exit(1); }
  if (command.action === 'approve') console.log('Approved: ' + plain(rows[0].title) + ' (' + rows[0].id + '). It shows in Discover on the next refresh.');
  else console.log('Removed: ' + plain(rows[0].title) + ' (' + rows[0].id + '). Its photo files stay in Storage, unlinked.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (e) {
    console.error('moderate failed: ' + (e instanceof Error ? e.message : String(e)));
    process.exit(1);
  }
}
