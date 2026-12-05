// POST /api/safety {kind, text} → {source, verdict, category, phrase}
// The post flow's listing check. Session, then rate limit, then the BANNED list, then Haiku 5.5.

import { SafetyRequest } from '@/lib/ai/schemas';
import { guard, json } from '@/server/ai/guard';
import { classify } from '@/server/ai/safety';

export const maxDuration = 30;

/**
 * Handles POST /api/safety.
 * @param request JSON body {kind, text}, see SafetyRequest.
 * @returns 401 without a session, 429 over the rate limit, 400 for a bad body, else the verdict.
 */
export async function POST(request: Request): Promise<Response> {
  const g = await guard('safety');
  if (!g.ok) return g.response;
  const body = SafetyRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return json({ error: 'bad_request' }, 400);
  return json(await classify(body.data.text, body.data.kind, 'safety'));
}
