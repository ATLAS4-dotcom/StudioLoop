// Keeps the SQL copies of the client-side rules identical to src/lib/mock.ts.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BANNED, LOGIN_RE } from '@/lib/mock';
import { BMCC_STUDENT_DOMAINS } from '@/lib/algo/cunyEmail';

const DIR = fileURLToPath(new URL('../supabase/migrations/', import.meta.url));
const ALL = readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort().map((f) => readFileSync(DIR + f, 'utf8')).join('\n');

// The SQL string literal right after the LAST `marker '` (a later migration replaces an earlier rule),
// with '' unescaped.
function literalAfter(marker: string): string {
  const at = ALL.lastIndexOf(marker);
  expect(at, 'marker not found: ' + marker).toBeGreaterThanOrEqual(0);
  const m = /^'((?:[^']|'')*)'/.exec(ALL.slice(at + marker.length));
  expect(m).not.toBeNull();
  return m![1].replace(/''/g, "'");
}

describe('SQL mirrors of the client rules', () => {
  it('profiles.cuny_email uses LOGIN_RE, case-insensitively', () => {
    expect(literalAfter('cuny_email ~* ')).toBe(LOGIN_RE.source);
    expect(LOGIN_RE.flags).toContain('i');
  });

  it('the verified-email trigger uses LOGIN_RE and BMCC_STUDENT_DOMAINS', () => {
    expect(literalAfter('jwt_email !~* ')).toBe(LOGIN_RE.source);
    expect(ALL).toContain("split_part(new.cuny_email, '@', 2) in (" + BMCC_STUDENT_DOMAINS.map((d) => "'" + d + "'").join(', ') + ')');
  });

  it('the browser cannot write cuny_email or college_verified', () => {
    expect(ALL).toContain('revoke insert (cuny_email), update (cuny_email) on public.profiles from authenticated;');
    expect(ALL).not.toMatch(/grant (insert|update)[^;]*college_verified/i);
  });

  it('listings_no_banned_words uses BANNED (\\y in Postgres = \\b in JS), case-insensitively', () => {
    expect(literalAfter("(title || ' ' || descr) !~* ").replace(/\\y/g, '\\b')).toBe(BANNED.source);
    expect(BANNED.flags).toContain('i');
  });

  it('enables RLS on every table it creates', () => {
    const created = [...ALL.matchAll(/create table public\.(\w+)/g)].map((m) => m[1]);
    expect(created.length).toBeGreaterThanOrEqual(11);
    for (const t of created) expect(ALL).toContain('alter table public.' + t + ' enable row level security;');
  });

  it('never grants insert on messages or deals to API roles', () => {
    expect(ALL).not.toMatch(/grant[^;]*insert[^;]*on public\.(messages|deals)\b[^;]*to[^;]*(anon|authenticated)/i);
  });
});
