import 'server-only';

// Checking what Claude returns, and wrapping what users wrote before it reaches Claude.

import type Anthropic from '@anthropic-ai/sdk';
import type * as z from 'zod';
import { AiFallback } from './guard';

type Reply = Pick<Anthropic.Message, 'stop_reason' | 'content'>;

// A structured-output reply (output_config.format) → validated data, or AiFallback.
// stop_reason first: a refusal or a cut-off reply is never parsed. Then JSON, then the full zod
// schema, because the API's JSON schema drops numeric and length limits that zod still enforces.
export function parseStructured<S extends z.ZodType>(msg: Reply, schema: S): z.infer<S> {
  if (msg.stop_reason === 'refusal') throw new AiFallback('refusal');
  if (msg.stop_reason !== 'end_turn') throw new AiFallback('stopped', String(msg.stop_reason));
  const text = msg.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map((b) => b.text).join('');
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new AiFallback('invalid', 'not JSON');
  }
  const r = schema.safeParse(raw);
  if (!r.success) throw new AiFallback('invalid', 'schema');
  return r.data;
}

// User text goes to Claude only as data inside one tagged block in the user turn.
// Any tag of the same name inside the text is defused, so it cannot close the block early.
export function tagged(tag: string, text: string): string {
  const defused = text.replace(new RegExp('<(/?)(\\s*' + tag + ')', 'gi'), '&lt;$1$2');
  return '<' + tag + '>\n' + defused + '\n</' + tag + '>';
}
