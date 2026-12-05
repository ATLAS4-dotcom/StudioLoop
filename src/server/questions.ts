import 'server-only';

// /api/questions: a question to a seller from the item page's Ask sheet, and every later message in
// its thread (v0.5). The browser cannot write questions or their messages (no grants), so each one
// passes Safety here first. A blocked message is stored as held: only its sender can read it, and a
// thread whose first question was held stays invisible to the seller (public.questions.held).

import type { QuestionRequest, SafetyCategory } from '@/lib/ai/schemas';
import { adminSupabase } from './supabase';
import { classify } from './ai/safety';
import { json, type Session } from './ai/guard';

/** What /api/questions returns. held: Safety blocked the message, so only its sender can read it. */
export type QuestionResponse = { question_id: string; held: boolean; category: SafetyCategory };

/**
 * Stores a question (a new thread, or one more message in your thread on that listing) or a message
 * in a thread you take part in, after Safety.
 * @param session The verified user (from guard()).
 * @param req listing_id for a question from the Ask sheet, or question_id for a message in a thread,
 *   and the message.
 * @returns QuestionResponse (200), or 404 (no such listing or thread for you), 409 (no profile yet,
 *   your own listing, or a sample student's listing, whom nobody answers for), 503.
 * Security: the listing and the thread are read with the student's own client first, so RLS proves
 * they may see the listing and take part in the thread; the message is classified before it is
 * stored, and the user's text reaches Claude only inside classify()'s tagged block.
 */
export async function postQuestion({ sb, uid, aiOff }: Session, req: QuestionRequest): Promise<Response> {
  const me = await sb.from('profiles').select('id').eq('user_id', uid).maybeSingle();
  if (me.error) return json({ error: 'unavailable' }, 503);
  if (!me.data) return json({ error: 'no_profile' }, 409);
  const myId = me.data.id as string;
  const admin = adminSupabase();

  // Which thread, and who is on each side of it.
  let thread: { id: string | null; listingId: string; askerId: string; sellerId: string; held: boolean };
  if (req.question_id) {
    const q = await sb.from('questions').select('id, listing_id, asker_id, seller_id, held').eq('id', req.question_id).maybeSingle();
    if (q.error) return json({ error: 'unavailable' }, 503);
    if (!q.data) return json({ error: 'not_found' }, 404);
    thread = { id: q.data.id, listingId: q.data.listing_id, askerId: q.data.asker_id, sellerId: q.data.seller_id, held: q.data.held };
  } else {
    const listingId = req.listing_id as string;
    // RLS decides what you may see (e.g. a paused listing, or the demo sellers switched off).
    const visible = await sb.from('listings').select('id').eq('id', listingId).maybeSingle();
    if (visible.error) return json({ error: 'unavailable' }, 503);
    if (!visible.data) return json({ error: 'not_found' }, 404);
    const l = await admin.from('listings').select('seller_id, status, in_review').eq('id', listingId).maybeSingle();
    if (l.error) return json({ error: 'unavailable' }, 503);
    // Paused, or waiting for a moderator: hidden from buyers, so treated as missing (as for offers).
    if (!l.data || l.data.status === 'paused' || l.data.in_review) return json({ error: 'not_found' }, 404);
    const sellerId = l.data.seller_id as string;
    if (sellerId === myId) return json({ error: 'own_listing' }, 409);
    // A sample student is not a person: nobody would read the question, so it is not stored.
    const seller = await admin.from('profiles').select('is_demo').eq('id', sellerId).maybeSingle();
    if (seller.error) return json({ error: 'unavailable' }, 503);
    if (!seller.data || seller.data.is_demo) return json({ error: 'sample' }, 409);
    // One thread per listing and asker: a second question joins the first.
    const old = await admin.from('questions').select('id, held').eq('listing_id', listingId).eq('asker_id', myId).maybeSingle();
    if (old.error) return json({ error: 'unavailable' }, 503);
    thread = { id: old.data?.id ?? null, listingId, askerId: myId, sellerId, held: old.data?.held ?? false };
  }

  const v = await classify(req.message, 'message', 'questions', { skipClaude: aiOff });
  const held = v.verdict === 'block';

  let questionId = thread.id;
  if (!questionId) {
    const created = await admin.from('questions').insert({
      listing_id: thread.listingId, asker_id: thread.askerId, seller_id: thread.sellerId, held,
    }).select('id').single();
    if (created.error) return json({ error: 'unavailable' }, 503);
    questionId = created.data.id as string;
  }

  const msg = await admin.from('question_messages').insert({
    question_id: questionId, sender_id: myId, body: req.message, verdict: v.verdict, category: v.category, source: v.source, held,
  });
  if (msg.error) return json({ error: 'unavailable' }, 503);

  // The thread's state after this message: the seller sees a held question once the asker sends one
  // Safety lets through, and the seller's first such reply marks the question answered.
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (!held && thread.held && myId === thread.askerId) patch.held = false;
  if (!held && myId === thread.sellerId) patch.answered_at = new Date().toISOString();
  const up = await admin.from('questions').update(patch).eq('id', questionId);
  if (up.error) return json({ error: 'unavailable' }, 503);

  const body: QuestionResponse = { question_id: questionId, held, category: v.category };
  return json(body);
}
