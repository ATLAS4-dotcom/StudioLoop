import 'server-only';

// Checking what Claude returns, and wrapping what users wrote before it reaches Claude.

import type Anthropic from '@anthropic-ai/sdk';
import type * as z from 'zod';
import { AiFallback } from './guard';

type Reply = Pick<Anthropic.Message, 'stop_reason' | 'content'>;

/**
 * Turns a structured-output reply (output_config.format) into validated data.
 * The order matters: stop_reason first, so a refusal or a cut-off reply is never parsed; then JSON;
 * then the full zod schema, because the JSON schema the API enforces drops the numeric and length
 * limits that zod still checks.
 * @param msg Claude's reply.
 * @param schema The zod schema the output must match.
 * @returns The parsed data.
 * @throws AiFallback ('refusal', 'stopped' or 'invalid'), which runClaude turns into the fallback.
 */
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

/**
 * Wraps text written by a user in one tagged block for the user turn.
 * Security: user text reaches Claude only as data inside such a block, never in the system prompt.
 * Any tag of the same name inside the text is defused (its "<" becomes "&lt;"), so the text cannot
 * close the block early and pose as instructions.
 * @param tag The tag name, e.g. "text_to_classify".
 * @param text The user's text.
 * @returns The block, ready to put in a message.
 */
export function tagged(tag: string, text: string): string {
  const defused = text.replace(new RegExp('<(/?)(\\s*' + tag + ')', 'gi'), '&lt;$1$2');
  return '<' + tag + '>\n' + defused + '\n</' + tag + '>';
}
