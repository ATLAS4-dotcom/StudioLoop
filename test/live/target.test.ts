// Unit test for the live suites' dev-only guard (runs in npm test, no network).
import { describe, expect, it } from 'vitest';
import { assertDevTarget, PROD_REF } from './target';

describe('assertDevTarget', () => {
  it('refuses the production project', () => {
    expect(() => assertDevTarget('https://' + PROD_REF + '.supabase.co')).toThrow(/dev Supabase project only/);
  });
  it('accepts the dev project and a missing URL (the suite then fails on the missing env var instead)', () => {
    expect(() => assertDevTarget('https://ygacqgvdesbteppeulnq.supabase.co')).not.toThrow();
    expect(() => assertDevTarget(undefined)).not.toThrow();
  });
});
