import 'server-only';

// The one Anthropic client. ANTHROPIC_API_KEY is read here only, on the server.
// maxRetries 1: each route has its own deadline, and a second retry would rarely fit inside it.

import Anthropic from '@anthropic-ai/sdk';
import { AiFallback } from './guard';

let client: Anthropic | null = null;

export function claude(): Anthropic {
  if (client) return client;
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new AiFallback('unavailable', 'ANTHROPIC_API_KEY is not set');
  client = new Anthropic({ apiKey, maxRetries: 1 });
  return client;
}

// Tests swap in a client whose `fetch` returns scripted API responses.
export function setClaudeForTests(c: Anthropic | null): void {
  client = c;
}
