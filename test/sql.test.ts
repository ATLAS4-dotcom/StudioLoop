// Keeps the SQL copies of the client-side rules identical to src/lib/mock.ts.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BANNED, LOGIN_RE } from '@/lib/mock';

const DIR = fileURLToPath(new URL('../supabase/migrations/', import.meta.url));
const ALL = readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort().map((f) => readFileSync(DIR + f, 'utf8')).join('\n');

// The SQL string literal right after `marker '`, with '' unescaped.
function literalAfter(marker: string): string {
  const at = ALL.indexOf(marker);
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
