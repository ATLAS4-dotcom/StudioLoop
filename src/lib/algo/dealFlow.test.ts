// Tests for the deal screens' pure rules: the suggested counter, the seller's drafts, expiry on read,
// and the lines and pills of a closed deal.

import { describe, expect, it } from 'vitest';
import { canCancel, closedLine, closedStatus, defaultPick, sellerDraft, sellerStatus, shortWhen, stageOnRead, suggestCounter, validCounter } from './dealFlow';

describe('suggestCounter', () => {
  it('halfway, rounded up: the prototype’s $34 and $22', () => {
    expect(suggestCounter(33, 35)).toBe(34);
    expect(suggestCounter(20, 24)).toBe(22);
    expect(suggestCounter(20, 21)).toBe(21);
  });
  it('none when the offer meets the asking price', () => {
    expect(suggestCounter(24, 24)).toBeNull();
  });
});

describe('defaultPick and validCounter', () => {
  it('counter below the asking price; accept at it, or once the buyer kept their offer', () => {
    expect(defaultPick(20, 24, false)).toBe('counter');
    expect(defaultPick(24, 24, false)).toBe('accept');
    expect(defaultPick(20, 24, true)).toBe('accept');
  });
  it('a counter sits above the offer and at most the asking price', () => {
    expect(validCounter(21, 20, 24)).toBe(true);
    expect(validCounter(24, 20, 24)).toBe(true);
    expect(validCounter(20, 20, 24)).toBe(false);
    expect(validCounter(25, 20, 24)).toBe(false);
    expect(validCounter(0, 20, 24)).toBe(false);
  });
});

describe('sellerDraft', () => {
  const slot = { key: '2-12', when: 'Wed, Dec 9 · 12:30 PM', where: 'Library entrance, 2nd floor' };
  it('counter, accept (naming the meetup) and decline', () => {
    expect(sellerDraft('counter', 'Ana', 22)).toBe('Hi Ana! Could you do $22?');
    expect(sellerDraft('accept', 'Ana', 20, slot)).toBe('Deal at $20. Wed 12:30 PM at the library entrance, 2nd floor works.');
    expect(sellerDraft('accept', 'Ana', 20, null)).toBe('Deal at $20.');
    expect(sellerDraft('decline', 'Ana', 20)).toBe('Thanks, Ana, but I can’t take this offer.');
  });
  it('shortWhen keeps the day and time', () => {
    expect(shortWhen('Thu, Dec 10 · 10:30 AM')).toBe('Thu 10:30 AM');
  });
});

describe('stageOnRead (expiry is checked on read)', () => {
  const now = Date.parse('2026-12-09T15:00:00Z');
  it('an offer or counter past 72 h shows as expired', () => {
    expect(stageOnRead('sent', null, '2026-12-09T14:59:59Z', now)).toStrictEqual({ stage: 'cancelled', ended: 'expired' });
    expect(stageOnRead('counter', null, '2026-12-09T14:00:00Z', now)).toStrictEqual({ stage: 'cancelled', ended: 'expired' });
  });
  it('anything else is shown as stored', () => {
    expect(stageOnRead('sent', null, '2026-12-10T15:00:00Z', now)).toStrictEqual({ stage: 'sent' });
    expect(stageOnRead('accepted', null, null, now)).toStrictEqual({ stage: 'accepted' });
    expect(stageOnRead('cancelled', 'sold', null, now)).toStrictEqual({ stage: 'cancelled', ended: 'sold' });
  });
});

describe('closed deals', () => {
  it('system lines for each side', () => {
    expect(closedLine('cancelled', 'sold', 'buyer', 'Sam')).toBe('Sold to another student');
    expect(closedLine('cancelled', 'expired', 'seller', 'Ana')).toBe('No answer in 72 h, so this offer expired.');
    expect(closedLine('cancelled', 'buyer', 'buyer', 'Sam')).toBe('You cancelled this deal.');
    expect(closedLine('cancelled', 'buyer', 'seller', 'Ana')).toBe('Ana cancelled this deal.');
    expect(closedLine('declined', undefined, 'buyer', 'Sam')).toBe('Sam declined your offer.');
    expect(closedLine('declined', undefined, 'seller', 'Ana')).toBe('You declined this offer.');
    expect(closedLine('booked', undefined, 'buyer', 'Sam')).toBe('');
  });
  it('pills', () => {
    expect(sellerStatus('sent', undefined)).toStrictEqual(['Offer', 'p-wait']);
    expect(sellerStatus('counter', undefined)).toStrictEqual(['Replied', 'p-ok']);
    expect(sellerStatus('booked', undefined)).toStrictEqual(['Meetup', 'p-ok']);
    expect(sellerStatus('done', undefined, 4)).toStrictEqual(['Done ★4', 'p-ok']);
    expect(closedStatus('cancelled', 'expired')).toBe('Expired');
    expect(closedStatus('cancelled', 'sold')).toBe('Sold');
    expect(closedStatus('declined', undefined)).toBe('Declined');
  });
  it('cancel only before booking', () => {
    expect(['sent', 'counter', 'accepted', 'booked', 'done', 'declined', 'cancelled'].filter((s) => canCancel(s as never))).toStrictEqual(['sent', 'counter', 'accepted']);
  });
});
