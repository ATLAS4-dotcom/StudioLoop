import 'server-only';

// The one Anthropic client. ANTHROPIC_API_KEY is read here only, on the server.
// maxRetries 1: each route has its own deadline, and a second retry would rarely fit inside it.

import Anthropic from '@anthropic-ai/sdk';
import { AiFallback } from './guard';

let client: Anthropic | null = null;

/**
 * The shared Anthropic client, created on first use.
 * @returns The client.
 * @throws AiFallback('unavailable') when ANTHROPIC_API_KEY is not set, so a deployment without a key
 *   serves the prototype's behaviour instead of failing.
 */
export function claude(): Anthropic {
  if (client) return client;
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new AiFallback('unavailable', 'ANTHROPIC_API_KEY is not set');
  client = new Anthropic({ apiKey, maxRetries: 1 });
  return client;
}

/**
 * Replaces the shared client. Tests pass one whose `fetch` returns scripted API responses, so the
 * real SDK code path runs without network calls; null restores the default.
 * @param c The client to use, or null.
 */
export function setClaudeForTests(c: Anthropic | null): void {
  client = c;
}
