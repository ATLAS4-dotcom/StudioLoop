// POST /api/questions {listing_id | question_id, message} → {question_id, held, category}
// Session and a verified CUNY email, then the rate limit (the questions budget), then Safety on the
// message, then the question and message rows (server only, v0.5).

import { QuestionRequest } from '@/lib/ai/schemas';
import { guard, json } from '@/server/ai/guard';
import { postQuestion } from '@/server/questions';

export const maxDuration = 30;

/**
 * Handles POST /api/questions.
 * @param request JSON body, see QuestionRequest.
 * @returns 401 without a session or a verified CUNY email, 429 over the rate limit, 400 for a bad
 *   body, else see postQuestion().
 */
export async function POST(request: Request): Promise<Response> {
  const g = await guard('questions', { savesData: true });
  if (!g.ok) return g.response;
  const body = QuestionRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return json({ error: 'bad_request' }, 400);
  return postQuestion(g.session, body.data);
}
