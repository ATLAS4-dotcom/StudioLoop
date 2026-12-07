// Contracts for the AI routes: what the browser sends, what Claude must return, what the browser gets back.
// Shared by the routes (src/app/api/*) and api.ts. No secrets here: it is bundled for the browser too.

import * as z from 'zod';
import { INTERESTS } from '../mock';
import { PRICE_MAX, PRICE_MIN } from '../algo/price';

export const KINDS = ['diy', 'used', 'book'] as const;

// ---------- Safety ----------

export const SAFETY_VERDICTS = ['allow', 'review', 'block'] as const;
export const SAFETY_CATEGORIES = [
  'none', 'prohibited_item', 'academic_dishonesty', 'scam', 'harassment', 'off_campus', 'personal_info', 'other',
] as const;

// What Claude must return for one piece of text. `phrase` is the shortest offending words, quoted
// exactly from the input ('' if none). The route drops it unless it really occurs in the input.
export type SafetyCategory = (typeof SAFETY_CATEGORIES)[number];

export const SafetyVerdict = z.object({
  verdict: z.enum(SAFETY_VERDICTS),
  category: z.enum(SAFETY_CATEGORIES),
  phrase: z.string().max(80),
});
export type SafetyVerdict = z.infer<typeof SafetyVerdict>;

export const SafetyRequest = z.object({
  kind: z.enum(['listing', 'message']),
  text: z.string().min(1).max(2000),
});
export type SafetyRequest = z.infer<typeof SafetyRequest>;

// ---------- Draft (listing from photos) ----------

const tag = z.enum(INTERESTS as [string, ...string[]]);
// Whole dollars within the same limits as the database CHECK (src/lib/algo/price.ts).
const dollars = z.number().int().min(PRICE_MIN).max(PRICE_MAX);

export const DraftOutput = z.object({
  kind: z.enum(KINDS),
  title: z.string().min(3).max(80),
  description: z.string().min(1).max(400),
  tags: z.array(tag).max(3),
  // A course code like "BIO 210" for books; otherwise a short category like "Crochet" or "Dorm stuff".
  category: z.string().min(1).max(40),
  // Claude's estimate of what a CUNY student would pay. The shown range is computed from it (priceRange).
  estimate: z.object({ low: dollars, high: dollars }).refine((e) => e.low <= e.high, 'low must be ≤ high'),
  // Anything that suggests the photos are not the seller's own (stock photo, watermark, screenshot).
  photo_concerns: z.array(z.string().max(160)).max(3),
});
export type DraftOutput = z.infer<typeof DraftOutput>;

export const DraftRequest = z.object({
  kind: z.enum(KINDS),
  // Storage paths in the listing-photos bucket, "<user id>/<file>". The route checks the folder is yours.
  paths: z.array(z.string().min(3).max(200)).min(1).max(3),
});
export type DraftRequest = z.infer<typeof DraftRequest>;

// ---------- Loopy (buy-sheet helper) ----------

export const LoopyRequest = z.object({
  listing_id: z.string().min(1).max(64),
  offer: dollars,
});
export type LoopyRequest = z.infer<typeof LoopyRequest>;

// ---------- Deals (offer + first message, after Safety) ----------

export const DealRequest = z.object({
  listing_id: z.string().min(1).max(64),
  offer: dollars,
  message: z.string().trim().min(1).max(1000),
  // Index into the meetup slots the buy sheet showed (st.slot); the pure demo's only way to say which.
  slot: z.number().int().min(0).max(9).default(0),
  // The chosen slot's free-grid key ("day-hour"), from /api/slots (B2, F4): the server stores the slot by
  // key and date, so a different list on the server can never swap the meetup for another one.
  slot_key: z.string().regex(/^[0-4]-1[0-5]$/).nullable().optional(),
});
export type DealRequest = z.infer<typeof DealRequest>;

// ---------- One step of a deal (B2: /api/deals/action) ----------

// 'message' (v0.5.1) is the chat after booking: a message only, no stage change.
export const DEAL_ACTIONS = ['counter', 'accept', 'accept_counter', 'keep_offer', 'decline', 'cancel', 'confirm', 'handoff', 'rate', 'message'] as const;
export type DealAction = (typeof DEAL_ACTIONS)[number];
export const RATE_TAGS = ['On time', 'As described', 'Friendly'] as const;

export const DealActionRequest = z.object({
  deal_id: z.uuid(),
  action: z.enum(DEAL_ACTIONS),
  // The seller's counter; the database checks it lies between the offer and the asking price.
  price: dollars.optional(),
  // The seller's reply (Loopy's draft, edited or not). Safety checks it before anyone sees it.
  message: z.string().trim().min(1).max(1000).optional(),
  stars: z.number().int().min(1).max(5).optional(),
  tags: z.array(z.enum(RATE_TAGS)).max(RATE_TAGS.length).optional(),
  // The buyer's handoff code, as the seller typed it from the ticket (v0.5). The database compares it.
  code: z.string().regex(/^[0-9]{4}$/).optional(),
}).refine((r) => r.action !== 'counter' || r.price !== undefined, { message: 'counter needs a price', path: ['price'] })
  .refine((r) => r.action !== 'rate' || r.stars !== undefined, { message: 'rate needs stars', path: ['stars'] })
  .refine((r) => r.action !== 'handoff' || r.code !== undefined, { message: 'handoff needs a code', path: ['code'] });
export type DealActionRequest = z.infer<typeof DealActionRequest>;

// ---------- A question to a seller, or a message in its thread (v0.5: /api/questions) ----------

export const QuestionRequest = z.object({
  // A new question on this listing (it joins your earlier thread on the same listing, if any)…
  listing_id: z.string().min(1).max(64).optional(),
  // …or one more message in a thread you take part in.
  question_id: z.uuid().optional(),
  // Safety checks it before the other side can read it.
  message: z.string().trim().min(1).max(1000),
}).refine((r) => (r.listing_id === undefined) !== (r.question_id === undefined), { message: 'a listing or a thread, not both', path: ['listing_id'] });
export type QuestionRequest = z.infer<typeof QuestionRequest>;

// ---------- Publishing a listing (Safety runs on the server first) ----------

export const ICONS = ['book', 'gem', 'bag', 'calc', 'hat', 'plant', 'fridge', 'lib', 'store', 'lamp'] as const;

export const ListingRequest = z.object({
  kind: z.enum(KINDS),
  title: z.string().trim().min(1).max(120),
  descr: z.string().max(1000),
  price: dollars,
  // The fair range from the draft the review screen showed.
  lo: dollars,
  hi: dollars,
  cat: z.string().trim().min(1).max(40),
  tile: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  ic: z.enum(ICONS),
  mto: z.boolean(),
  // The photos uploaded for this post, "<user id>/<file>"; the server links only your own.
  paths: z.array(z.string().min(3).max(200)).max(3),
}).refine((l) => l.lo <= l.hi, 'lo must be ≤ hi');
export type ListingRequest = z.infer<typeof ListingRequest>;

// Every AI response says where its content came from. 'regex' = the BANNED list decided without Claude.
export type Source = 'claude' | 'fallback' | 'regex';
