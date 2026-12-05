// A small in-memory stand-in for the Supabase query builder: enough of select / eq / in / order /
// maybeSingle / single / insert / upsert / update / head counts for the route tests. Not a database:
// no RLS, no constraints. Live RLS is checked by test/live.

type Row = Record<string, unknown>;

/**
 * An in-memory database for route tests.
 * @param tables Initial rows by table name; tests may read and change them directly.
 * @param opts.defaults Column defaults per table (e.g. ai_usage.user_id, which the real DB fills from auth.uid()).
 * @param opts.fail Tables whose queries should fail.
 * @returns The client to inject, the tables, and every insert, upsert or update in order (to assert "nothing was written").
 */
export function fakeDb(tables: Record<string, Row[]>, opts: { defaults?: Record<string, Row>; fail?: string[] } = {}) {
  const writes: { table: string; op: 'insert' | 'upsert' | 'update'; row: Row }[] = [];
  let seq = 0;
  function from(table: string) {
    const rows = () => (tables[table] ??= []);
    const filters: ((r: Row) => boolean)[] = [];
    let pending: { op: 'select' } | { op: 'update'; data: Row } | { op: 'insert' | 'upsert'; data: Row | Row[]; on?: string } = { op: 'select' };
    let head = false;
    const run = () => {
      if (opts.fail?.includes(table)) return { data: null, count: null, error: { code: 'fake' } };
      const matching = () => rows().filter((r) => filters.every((f) => f(r)));
      if (pending.op === 'select') {
        const out = matching();
        return { data: head ? null : out, count: out.length, error: null };
      }
      if (pending.op === 'update') {
        const changes = pending.data;
        const out = matching().map((r) => { Object.assign(r, changes); writes.push({ table, op: 'update', row: r }); return r; });
        return { data: out, count: out.length, error: null };
      }
      const p = pending;
      const saved = (Array.isArray(p.data) ? p.data : [p.data]).map((r) => {
        if (p.op === 'upsert' && p.on) {
          const keys = p.on.split(',');
          const ex = rows().find((x) => keys.every((k) => x[k] === r[k]));
          if (ex) { Object.assign(ex, r); writes.push({ table, op: 'upsert', row: ex }); return ex; }
        }
        const row = { id: table + '-' + ++seq, ...(opts.defaults?.[table] ?? {}), ...r };
        rows().push(row);
        writes.push({ table, op: p.op, row });
        return row;
      });
      return { data: saved, count: saved.length, error: null };
    };
    const b = {
      select(_cols?: string, o?: { head?: boolean }) { if (o?.head) head = true; return b; },
      eq(c: string, v: unknown) { filters.push((r) => r[c] === v); return b; },
      in(c: string, vs: unknown[]) { filters.push((r) => vs.includes(r[c])); return b; },
      gte() { return b; },
      order() { return b; },
      limit() { return b; },
      insert(data: Row | Row[]) { pending = { op: 'insert', data }; return b; },
      upsert(data: Row, o?: { onConflict?: string }) { pending = { op: 'upsert', data, on: o?.onConflict }; return b; },
      update(data: Row) { pending = { op: 'update', data }; return b; },
      async maybeSingle() { const r = run(); return { data: r.data?.[0] ?? null, error: r.error }; },
      async single() { const r = run(); return r.error ? r : { data: r.data?.[0] ?? null, error: r.data?.length ? null : { code: 'PGRST116' } }; },
      then<T>(res: (v: ReturnType<typeof run>) => T, rej?: (e: unknown) => T) { return Promise.resolve(run()).then(res, rej); },
    };
    return b;
  }
  return { client: { from } as unknown, tables, writes };
}
