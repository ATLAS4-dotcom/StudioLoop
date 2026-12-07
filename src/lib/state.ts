// App state. initialState() is a field-for-field port of fresh() in design/Final-P0.dc.html.
// Do not add, remove or rename fields without updating design/PORT-SPEC.md.

import type { IconKey, Kind } from './mock';
import { backendConfigured } from './supabase/configured';

export type Screen =
  | 'welcome' | 'create' | 'verify' | 'about' | 'why' | 'interests' | 'free' | 'notify' | 'login'
  | 'feed' | 'item' | 'maker' | 'loopy' | 'deal' | 'ticket'
  | 'studio' | 'post1' | 'post2' | 'post3' | 'posted' | 'manage' | 'settings';

export type SheetKey = '' | 'buy' | 'ask' | 'custom' | 'report' | 'photo' | 'rate';

export type DataState = 'populated' | 'empty' | 'loading' | 'error';

export type Slot = { key?: string; when: string; where: string };

// B2 adds 'declined' (by the seller) and 'cancelled' (either side, or the system: expired or sold).
export type DealStage = 'sent' | 'counter' | 'accepted' | 'booked' | 'done' | 'declined' | 'cancelled';

export type Deal = {
  stage: DealStage;
  offer: number;
  msg?: string;
  slots?: Slot[];
  slot?: number;
  counter?: number;
  price?: number;
  counterSeen?: boolean;
  rating?: number;
  // B2, with a backend: the deal's row id (for /api/deals/action) and how a cancelled deal ended.
  id?: string;
  ended?: 'buyer' | 'seller' | 'expired' | 'sold';
  // v0.5, with a backend: the buyer's handoff code (only the buyer can read it), whether the seller has
  // entered it (handoff_at), and how many wrong codes the seller has tried (5 lock the handoff).
  code?: string;
  handedOff?: boolean;
  handoffTries?: number;
};

export type Posted = { id: string; k: Kind; t: string; cat: string; p: number; tile: string; ic: IconKey };

export type Mg = { price: number; mto: boolean; paused: boolean; sold: boolean };

export type State = {
  screen: Screen; prev: Screen; ds: DataState; sheet: SheetKey; toast: string; signed: boolean;
  college: string; email: string; pw: string; pw2: string; emailErr: boolean; code: string; codeErr: boolean; codeOk: boolean; resent: boolean;
  first: string; last: string; major: string; nameErr: boolean; why: string[]; interests: string[];
  free: Record<string, number | boolean>; freeMode: 'onb' | 'edit'; notif: { deals: boolean; books: boolean; makers: boolean };
  loginPw: string; loginErr: string; forgot: boolean;
  q: string; chip: string; watching: string[]; item: string; following: string[];
  deals: Record<string, Deal>; buyMsg: string; buyEdited: boolean; offer: number; slot: number; askMsg: string; askQ: number; cWhat: string; cBudget: number; cBy: string;
  photo: string; photoErr: string; leo: 'offer' | 'replied' | 'booked'; kim: 'none' | 'request' | 'booked'; scamShown: boolean; reason: number; block: boolean; blocked: number; reported: boolean; offCampusSent: boolean;
  rating: number; rateTags: string[]; rateFor: string; resched: boolean;
  // B2: the seller's reply to a real offer (Accept / Counter / Decline, Loopy's editable draft, the counter).
  sPick: 'accept' | 'counter' | 'decline'; sMsg: string; sEdited: boolean; sCounter: number;
  // v0.5: what you are typing in a question thread (the Deal screen with st.item = 'q:' + id).
  qMsg: string;
  // The chat after booking (v0.5.1): the message being written on a booked deal.
  chatMsg: string;
  // v0.5: the handoff code the seller is typing from the buyer's ticket.
  hCode: string;
  stTab: 'listings' | 'sold' | 'lent'; photos: number; ptype: Kind; dstep: number; dTitle: string; dDesc: string; dPrice: number; posted: Posted[]; lastTitle: string; shared: boolean;
  mgId: string; mg: Record<string, Mg>;
  done: Record<string, boolean>;
  // Not in fresh(): the prototype sets it in openMaker and in the "follows" row handlers.
  // Typed here only; initialState() leaves it unset, exactly like the prototype.
  makerFrom?: 'feed' | 'item';
};

export function initialState(): State {
  // Backend B1: with a backend, a real person is signing up, so the onboarding answers start empty
  // (no sample name, major, goals, interests or free hours that could be saved as theirs), and so does the
  // email, so nobody taps Next and sends a code to the prototype's sample address (a real CUNY mailbox
  // could have it). The pure demo keeps the prototype's answers.
  const real = backendConfigured();
  return { screen: 'welcome', prev: 'feed', ds: 'populated', sheet: '', toast: '', signed: false,
    college: 'BMCC', email: real ? '' : 'jasmine.rivera31@login.cuny.edu', pw: '', pw2: '', emailErr: false, code: '', codeErr: false, codeOk: false, resent: false,
    first: real ? '' : 'Jasmine', last: real ? '' : 'Rivera', major: real ? '' : 'Biology (BIO)', nameErr: false, why: real ? [] : ['buy', 'sell', 'makers'], interests: real ? [] : ['Crochet', 'Textbooks'],
    free: real ? {} : { '1-12': 1, '2-12': 1, '1-13': 1, '2-13': 1, '2-14': 1, '3-14': 1, '3-15': 1 }, freeMode: 'onb', notif: { deals: true, books: true, makers: false },
    loginPw: '', loginErr: '', forgot: false,
    q: '', chip: 'all', watching: [], item: 'bio', following: real ? [] : ['maya'],
    deals: {}, buyMsg: '', buyEdited: false, offer: 33, slot: 0, askMsg: '', askQ: 0, cWhat: 'Same pearl earrings in silver, for my sister’s birthday', cBudget: 18, cBy: 'Fri, Dec 11',
    photo: '', photoErr: '', leo: 'offer', kim: 'none', scamShown: false, reason: 0, block: true, blocked: 0, reported: false, offCampusSent: false,
    rating: 0, rateTags: ['On time'], rateFor: '', resched: false,
    sPick: 'counter', sMsg: '', sEdited: false, sCounter: 0,
    qMsg: '', chatMsg: '',
    hCode: '',
    stTab: 'listings', photos: 0, ptype: 'diy', dstep: 0, dTitle: '', dDesc: '', dPrice: 0, posted: [], lastTitle: '', shared: false,
    mgId: 'hat', mg: { hat: { price: 24, mto: true, paused: false, sold: false }, tote: { price: 28, mto: false, paused: false, sold: false }, plant: { price: 18, mto: false, paused: false, sold: true } },
    done: {} };
}
