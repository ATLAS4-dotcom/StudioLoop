// Test doubles shared by the AI tests: a scripted Claude API (through the SDK's own `fetch` option)
// and a tiny Supabase stand-in for the ai_usage rate-limit queries.

import Anthropic from '@anthropic-ai/sdk';

export type Scripted = Record<string, unknown> | ((body: Record<string, unknown>, signal?: AbortSignal | null) => Promise<Response> | Response);

/**
 * A real Anthropic client whose HTTP calls are answered from a script, so the SDK's own code path
 * (request building, parsing, the tool runner) runs in tests without the network.
 * @param replies One reply per API request, in order: a message object (sent back as JSON) or a
 *   function that builds the Response (for errors and hangs).
 * @returns The client, and the request bodies it sent, for assertions.
 */
export function scriptedClaude(replies: Scripted[]) {
  const requests: Record<string, unknown>[] = [];
  const fetch = async (_url: unknown, init?: RequestInit): Promise<Response> => {
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    requests.push(body);
    const r = replies.shift();
    if (!r) throw new Error('scriptedClaude: no reply left for request ' + requests.length);
    if (typeof r === 'function') return r(body, init?.signal);
    return new Response(JSON.stringify(r), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const client = new Anthropic({ apiKey: 'test-key', maxRetries: 0, fetch: fetch as typeof globalThis.fetch });
  return { client, requests };
}

/** A Messages API reply with the given content blocks and stop_reason. */
export function message(content: unknown[], stop_reason = 'end_turn', model = 'claude-opus-5-5') {
  return { id: 'msg_test', type: 'message', role: 'assistant', model, content, stop_reason, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } };
}

/** A structured-output reply: the data as one JSON text block. */
export const jsonReply = (data: unknown, stop_reason = 'end_turn') => message([{ type: 'text', text: JSON.stringify(data) }], stop_reason);

/** A reply that never comes until the request is aborted, like a stalled API. */
export const hang: Scripted = (_b, signal) => new Promise<Response>((_, reject) => {
  signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
});

/** An API error response with this HTTP status. */
export const httpError = (status: number): Scripted => () => new Response(JSON.stringify({ type: 'error', error: { type: 'api_error', message: 'scripted' } }), { status, headers: { 'content-type': 'application/json' } });

/**
 * A stand-in for the ai_usage queries the rate limit makes.
 * @param counts The per-minute, per-day and global counts the queries should see.
 * @param fail Make the insert or the counts fail, to test that the guard fails closed.
 * @returns A user client, an admin client and the recorded inserts.
 */
export function fakeUsageDb(counts: { perMin?: number; perDay?: number; global?: number }, fail: { insert?: boolean; count?: boolean } = {}) {
  const inserted: unknown[] = [];
  // The server writes and counts usage with the admin client: a count filtered by user_id is "mine",
  // one without it is the global count.
  const query = () => {
    let since = '', mine = false;
    const q = {
      eq: (col: string) => { if (col === 'user_id') mine = true; return q; },
      gte: (_c: string, v: string) => { since = v; return q; },
      then: (res: (v: { count: number | null; error: unknown }) => void) => {
        const ageMs = Date.now() - Date.parse(since);
        const n = !mine ? counts.global ?? 0 : ageMs < 3_600_000 ? counts.perMin ?? 0 : counts.perDay ?? 0;
        res({ count: fail.count ? null : n, error: fail.count ? { code: 'x' } : null });
      },
    };
    return q;
  };
  const admin = {
    from: () => ({
      insert: async (row: unknown) => { inserted.push(row); return { error: fail.insert ? { code: '42501' } : null }; },
      select: () => query(),
    }),
  };
  // The user's own client no longer touches ai_usage; any call on it fails the test.
  const user = { from: () => { throw new Error('ai_usage must be written by the server'); } };
  return { user, admin, inserted };
}
