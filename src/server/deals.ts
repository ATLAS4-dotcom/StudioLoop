import 'server-only';

// /api/deals: an offer and its first message. The browser has no insert permission on deals or
// messages, so every message passes Safety here first. A blocked message is stored as held
// (only its sender can read it) and the seller gets the offer without it.

import type { DealRequest, SafetyCategory, Source } from '@/lib/ai/schemas';
import type { Slot } from '@/lib/state';
import { adminSupabase } from './supabase';
import { classify } from './ai/safety';
import { json, type Session } from './ai/guard';
import { meetupSlots } from './meetup';
import { weekDates } from '@/lib/algo/slots';

/** What /api/deals returns. held: Safety blocked the message, so the seller got the offer without it. */
export type DealResponse = {
  deal_id: string; held: boolean; verdict: 'allow' | 'review' | 'block'; category: SafetyCategory; source: Source; slots: Slot[];
};

/**
 * Creates (or updates) the buyer's deal on a listing and stores their first message after Safety.
 * @param session The verified user (from guard()).
 * @param req The listing, offer, message and chosen slot index.
 * @returns DealResponse (200), or 409 / 404 / 400 / 503 with an error code.
 * Security: the browser cannot insert deals or messages (no grants), so this is the only way in.
 * The offer is checked against the listing's real price and range, the message is classified
 * before it is stored, and the meetup slots are computed here from both private calendars.
 */
export async function createDeal({ sb, uid, aiOff }: Session, req: DealRequest): Promise<Response> {
  const me = await sb.from('profiles').select('id').eq('user_id', uid).maybeSingle();
  if (me.error) return json({ error: 'unavailable' }, 503);
  if (!me.data) return json({ error: 'no_profile' }, 409);
  const buyerId = me.data.id as string;

  const admin = adminSupabase();
  const l = await admin.from('listings').select('id, seller_id, price, lo, status, in_review').eq('id', req.listing_id).maybeSingle();
  if (l.error) return json({ error: 'unavailable' }, 503);
  // A paused listing, or one waiting for a moderator, is hidden from buyers: treat it as missing.
  if (!l.data || l.data.status === 'paused' || l.data.in_review) return json({ error: 'not_found' }, 404);
  // RLS decides what a buyer may see (e.g. demo sellers switched off): no offer on a listing you can't read.
  const visible = await sb.from('listings').select('id').eq('id', req.listing_id).maybeSingle();
  if (visible.error) return json({ error: 'unavailable' }, 503);
  if (!visible.data) return json({ error: 'not_found' }, 404);
  // Sold, or reserved by another student's booking (migration 20261208000000): no new offers.
  if (l.data.status === 'sold' || l.data.status === 'reserved') return json({ error: 'sold' }, 409);
  if (l.data.seller_id === buyerId) return json({ error: 'own_listing' }, 409);
  // The buy sheet's own bounds: $2 under the fair low, up to the asking price.
  if (req.offer < Math.max(1, l.data.lo - 2) || req.offer > l.data.price) return json({ error: 'offer_out_of_range' }, 400);

  const week = weekDates(new Date());
  const [v, slots] = await Promise.all([
    classify(req.message, 'message', 'deals', { skipClaude: aiOff }),
    meetupSlots(admin, buyerId, l.data.seller_id, week).catch(() => [] as Slot[]),
  ]);
  const held = v.verdict === 'block';
  // The slot by key (F4): it must be one both calendars still share; a stale or made-up key is refused.
  let slot = Math.min(req.slot, Math.max(0, slots.length - 1));
  if (req.slot_key) {
    slot = slots.findIndex((s) => s.key === req.slot_key);
    if (slot < 0) return json({ error: 'slot_unavailable' }, 409);
  }
  const slotKey = slots[slot]?.key ?? null;

  // An offer that waited past 72 h no longer counts as open, so it must not block this one.
  await admin.rpc('expire_deals');
  // A new row per offer: the database allows one open deal per buyer per listing (23505 otherwise),
  // and its guard (private.deal_guard) sets the seller, the stage and the 72-hour expiry itself.
  const deal = await admin.from('deals').insert({
    listing_id: req.listing_id, buyer_id: buyerId, seller_id: l.data.seller_id, stage: 'sent', offer: req.offer,
    msg: held ? null : req.message, slots, slot,
    slot_key: slotKey, meet_on: slotKey ? week.iso[Number(slotKey.split('-')[0])] : null,
  }).select('id').single();
  if (deal.error?.code === '23505') return json({ error: 'deal_open' }, 409);
  if (deal.error?.message?.startsWith('deal_')) return json({ error: 'sold' }, 409);
  if (deal.error) return json({ error: 'unavailable' }, 503);

  const msg = await admin.from('messages').insert({
    deal_id: deal.data.id, sender_id: buyerId, body: req.message, verdict: v.verdict,
    category: v.category, source: v.source, held,
  });
  if (msg.error) return json({ error: 'unavailable' }, 503);

  const body: DealResponse = { deal_id: deal.data.id as string, held, verdict: v.verdict, category: v.category, source: v.source, slots };
  return json(body);
}
