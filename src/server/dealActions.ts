import 'server-only';

// /api/deals/action: one step of a deal (counter, accept, decline, cancel, confirm, handoff, rate, …) on behalf
// of the signed-in student. The browser cannot change deals itself (no update grant since migration
// 20261208000000); this file checks who is asking, runs Safety on any message, and hands the step to
// public.deal_step(), whose trigger (private.deal_guard) is the final judge of what is allowed.

import type { DealActionRequest, SafetyCategory } from '@/lib/ai/schemas';
import { adminSupabase } from './supabase';
import { classify } from './ai/safety';
import { json, type Session } from './ai/guard';

/** The deal as /api/deals/action returns it, after the step. */
export type DealStepRow = {
  id: string; listing_id: string; buyer_id: string; seller_id: string; stage: string; offer: number;
  counter: number | null; price: number | null; rating: number | null; ended: string | null; expires_at: string | null;
  handoff_at: string | null; handoff_tries: number;
};

/**
 * What /api/deals/action returns. held: Safety blocked the message, so only its sender can read it.
 * wrong_code: a handoff whose code didn't match (one of the 5 tries is used up; the deal says how many).
 */
export type DealActionResponse = { deal: DealStepRow; held: boolean; category: SafetyCategory | null; wrong_code?: boolean };

// The steps only a seller takes. On a demo seller's Sample listing the buyer's browser plays the seller
// (the judges' simulated replies, and entering the handoff code), which the database allows for demo
// sellers only.
const SELLER_STEPS = new Set(['counter', 'accept', 'decline', 'handoff']);

/**
 * Maps a refusal from the database guard to the route's answer.
 * @param message The Postgres error message (the guard raises names like deal_expired).
 * @param code The Postgres error code (23505: a second booking on the same item).
 * @returns The HTTP status and error code the browser gets.
 */
export function stepRefusal(message: string, code?: string): { status: number; error: string } {
  if (code === '23505' || message.startsWith('deal_listing_reserved')) return { status: 409, error: 'sold' };
  if (message.startsWith('deal_not_yours')) return { status: 403, error: 'not_yours' };
  if (message.startsWith('deal_expired')) return { status: 409, error: 'expired' };
  if (message.startsWith('deal_counter_out_of_range')) return { status: 400, error: 'counter_out_of_range' };
  if (message.startsWith('deal_code_locked')) return { status: 409, error: 'locked' };
  if (message.startsWith('deal_no_handoff')) return { status: 409, error: 'no_handoff' };
  if (message.startsWith('deal_')) return { status: 409, error: 'bad_transition' };
  return { status: 503, error: 'unavailable' };
}

/**
 * Takes one step of a deal for the signed-in student.
 * @param session The verified user (from guard()).
 * @param req The deal, the step, and the counter price, message or rating it needs.
 * @returns 200 DealActionResponse (wrong_code for a handoff code that didn't match), or 404 (not your
 *   deal), 403 (not your step), 409 (the deal has moved on, expired, the item is booked by someone else,
 *   the handoff is locked after 5 wrong codes, or a rating before the handoff), 400 (bad counter) or 503.
 * Security: the deal is read with the student's own client, so RLS proves they take part in it; the
 * step runs as them (deal_step's actor), so the database checks it is theirs to take; the message is
 * stored only after the step succeeded and after Safety, held (sender-only) when Safety blocks it.
 */
export async function dealAction({ sb, uid, aiOff }: Session, req: DealActionRequest): Promise<Response> {
  const me = await sb.from('profiles').select('id').eq('user_id', uid).maybeSingle();
  if (me.error) return json({ error: 'unavailable' }, 503);
  if (!me.data) return json({ error: 'no_profile' }, 409);
  const myId = me.data.id as string;

  const admin = adminSupabase();
  // Offers that waited past 72 h close first, so a late answer gets "expired", not a half-done step.
  await admin.rpc('expire_deals');
  const d = await sb.from('deals').select('id, listing_id, buyer_id, seller_id, stage').eq('id', req.deal_id).maybeSingle();
  if (d.error) return json({ error: 'unavailable' }, 503);
  if (!d.data) return json({ error: 'not_found' }, 404);
  const role = d.data.seller_id === myId ? 'seller' : 'buyer';
  if (role === 'buyer' && SELLER_STEPS.has(req.action)) {
    const seller = await admin.from('profiles').select('is_demo').eq('id', d.data.seller_id).maybeSingle();
    if (seller.error) return json({ error: 'unavailable' }, 503);
    if (!seller.data?.is_demo) return json({ error: 'not_yours' }, 403);
  }

  if (req.action === 'message') return chatMessage(admin, myId, d.data.stage as string, req, aiOff);

  // Safety first, so nothing is stored when it can't run; the step itself never waits on Claude's verdict.
  const verdict = req.message ? await classify(req.message, 'message', 'deals', { skipClaude: aiOff }) : null;
  const held = verdict?.verdict === 'block';

  const step = await admin.rpc('deal_step', {
    p_deal: req.deal_id, p_actor: myId, p_action: req.action,
    p_price: req.price ?? null, p_stars: req.stars ?? null, p_tags: req.tags ?? [], p_code: req.code ?? null,
  });
  if (step.error) {
    let refusal = stepRefusal(step.error.message ?? '', step.error.code);
    if (refusal.status === 503) console.warn('StudioLoop: deal step failed (' + step.error.code + ').');
    // A step that lost a race finds its deal already closed by the system (another student booked the
    // item, or the 72 h ran out while it waited for the listing lock): say why, not just "bad step".
    if (refusal.error === 'bad_transition') refusal = (await closedReason(admin, req.deal_id)) ?? refusal;
    return json({ error: refusal.error }, refusal.status);
  }

  if (req.message && verdict) {
    const msg = await admin.from('messages').insert({
      deal_id: req.deal_id, sender_id: myId, body: req.message, verdict: verdict.verdict,
      category: verdict.category, source: verdict.source, held,
    });
    if (msg.error) return json({ error: 'unavailable' }, 503);
  }

  const row = step.data as DealStepRow;
  const body: DealActionResponse = { deal: row, held, category: verdict?.category ?? null };
  if (req.action === 'handoff' && !row.handoff_at) body.wrong_code = true;
  return json(body);
}

// The columns of a deal that /api/deals/action returns.
const STEP_COLS = 'id, listing_id, buyer_id, seller_id, stage, offer, counter, price, rating, ended, expires_at, handoff_at, handoff_tries';

/**
 * The chat after booking (action 'message', v0.5.1): one message from a participant of a booked deal,
 * with no stage change, so deal_step is not involved.
 * @param admin The service client (messages are written only by the server).
 * @param myId Your profile id (RLS already proved you take part in the deal).
 * @param stage The deal's stage as you can read it.
 * @param req The request; its message is the text you wrote.
 * @param aiOff True when the AI budget is spent: Safety then runs its rules without Claude.
 * @returns 200 {deal, held, category}, 400 without text, 409 not_booked, or 503.
 * Security: the chat is open only while the meetup is booked (before that, messages go with Loopy-drafted
 * steps you approve; after it, the deal is over), and Safety checks every message first; a blocked one
 * is stored held, so only its sender can read it.
 */
async function chatMessage(admin: ReturnType<typeof adminSupabase>, myId: string, stage: string, req: DealActionRequest, aiOff: boolean | undefined): Promise<Response> {
  if (!req.message) return json({ error: 'bad_request' }, 400);
  if (stage !== 'booked') return json({ error: 'not_booked' }, 409);
  const verdict = await classify(req.message, 'message', 'deals', { skipClaude: aiOff });
  const held = verdict.verdict === 'block';
  const msg = await admin.from('messages').insert({
    deal_id: req.deal_id, sender_id: myId, body: req.message, verdict: verdict.verdict,
    category: verdict.category, source: verdict.source, held, chat: true,
  });
  if (msg.error) return json({ error: 'unavailable' }, 503);
  const row = await admin.from('deals').select(STEP_COLS).eq('id', req.deal_id).maybeSingle();
  if (row.error || !row.data) return json({ error: 'unavailable' }, 503);
  const body: DealActionResponse = { deal: row.data as DealStepRow, held, category: verdict.category };
  return json(body);
}

// Why a deal the system closed is closed: 'sold' (another student booked the item) or 'expired'.
async function closedReason(admin: ReturnType<typeof adminSupabase>, dealId: string): Promise<{ status: number; error: string } | null> {
  const now = await admin.from('deals').select('stage, ended').eq('id', dealId).maybeSingle();
  if (now.data?.stage !== 'cancelled') return null;
  if (now.data.ended === 'sold') return { status: 409, error: 'sold' };
  if (now.data.ended === 'expired') return { status: 409, error: 'expired' };
  return null;
}
