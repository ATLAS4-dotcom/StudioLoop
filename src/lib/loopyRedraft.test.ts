// Tests for the buy sheet's re-draft rules (v0.4.1): the debounce, one request in flight, the last offer
// winning, and the buyer's own text never being replaced.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buyerWroteIt, createRedrafter, mayShowDraft, onOfferChange, REDRAFT_DELAY_MS, type DraftRequest } from './loopyRedraft';

const req = (offer: number): DraftRequest => ({ item: 'book', listingId: 'book', offer });

// A Loopy whose answers the test releases one by one, like a slow Opus call.
function slowLoopy() {
  const calls: { offer: number; answer: (draft: string | null) => void }[] = [];
  const run = vi.fn((r: DraftRequest) => new Promise<string | null>((resolve) => { calls.push({ offer: r.offer, answer: resolve }); }));
  return { run, calls };
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('createRedrafter', () => {
  it('waits until the offer stays still, then asks once for the last offer', async () => {
    const loopy = slowLoopy();
    const apply = vi.fn();
    const r = createRedrafter({ run: loopy.run, apply });
    r.request(req(29));
    await vi.advanceTimersByTimeAsync(300);
    r.request(req(28));
    await vi.advanceTimersByTimeAsync(300);
    r.request(req(27));
    await vi.advanceTimersByTimeAsync(REDRAFT_DELAY_MS - 1);
    expect(loopy.run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(loopy.run).toHaveBeenCalledTimes(1);
    expect(loopy.calls[0].offer).toBe(27);
    loopy.calls[0].answer('draft at $27');
    await vi.advanceTimersByTimeAsync(0);
    expect(apply).toHaveBeenCalledWith(req(27), 'draft at $27');
  });

  it('a delay of 0 (the sheet opening) asks at once', async () => {
    const loopy = slowLoopy();
    createRedrafter({ run: loopy.run, apply: vi.fn() }).request(req(30), 0);
    expect(loopy.run).toHaveBeenCalledTimes(1);
  });

  it('keeps one request in flight; the last offer wins and the stale draft is never shown', async () => {
    const loopy = slowLoopy();
    const apply = vi.fn();
    const r = createRedrafter({ run: loopy.run, apply });
    r.request(req(30), 0);
    r.request(req(29));
    await vi.advanceTimersByTimeAsync(REDRAFT_DELAY_MS);
    r.request(req(28));
    await vi.advanceTimersByTimeAsync(REDRAFT_DELAY_MS);
    expect(loopy.run).toHaveBeenCalledTimes(1); // $30 still running: nothing else is sent
    loopy.calls[0].answer('draft at $30');
    await vi.advanceTimersByTimeAsync(0);
    expect(apply).not.toHaveBeenCalled(); // stale
    expect(loopy.run).toHaveBeenCalledTimes(2); // the latest wanted offer, skipping $29
    expect(loopy.calls[1].offer).toBe(28);
    loopy.calls[1].answer('draft at $28');
    await vi.advanceTimersByTimeAsync(0);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledWith(req(28), 'draft at $28');
  });

  it('a request still in its debounce when the running one ends waits for that debounce', async () => {
    const loopy = slowLoopy();
    const r = createRedrafter({ run: loopy.run, apply: vi.fn() });
    r.request(req(30), 0);
    r.request(req(29));
    loopy.calls[0].answer(null);
    await vi.advanceTimersByTimeAsync(0);
    expect(loopy.run).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(REDRAFT_DELAY_MS);
    expect(loopy.run).toHaveBeenCalledTimes(2);
    expect(loopy.calls[1].offer).toBe(29);
  });

  it('a fallback (null) or a failed call shows nothing', async () => {
    const apply = vi.fn();
    const r = createRedrafter({ run: vi.fn().mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('network')), apply });
    r.request(req(30), 0);
    await vi.advanceTimersByTimeAsync(0);
    r.request(req(29), 0);
    await vi.advanceTimersByTimeAsync(0);
    expect(apply).not.toHaveBeenCalled();
  });

  it('cancel (the sheet closed) drops the pending request and hides the running one', async () => {
    const loopy = slowLoopy();
    const apply = vi.fn();
    const r = createRedrafter({ run: loopy.run, apply });
    r.request(req(30), 0);
    r.request(req(29));
    r.cancel();
    loopy.calls[0].answer('draft at $30');
    await vi.advanceTimersByTimeAsync(REDRAFT_DELAY_MS * 2);
    expect(apply).not.toHaveBeenCalled();
    expect(loopy.run).toHaveBeenCalledTimes(1);
  });
});

describe('the buyer’s own text', () => {
  const claude = { message: 'Hi Ana! Would you take $30?', offer: 30 };

  it('is text the buyer typed, over the template or over Loopy’s draft', () => {
    expect(buyerWroteIt({ buyEdited: false, buyMsg: '' }, null)).toBe(false);
    expect(buyerWroteIt({ buyEdited: true, buyMsg: claude.message }, claude.message)).toBe(false);
    expect(buyerWroteIt({ buyEdited: true, buyMsg: claude.message + ' Thanks!' }, claude.message)).toBe(true);
    expect(buyerWroteIt({ buyEdited: true, buyMsg: 'Is it still available?' }, null)).toBe(true);
  });

  it('a new offer re-drafts the template and Loopy’s untouched draft (which goes back to the template first)', () => {
    expect(onOfferChange({ buyEdited: false, buyMsg: '' }, null, 29)).toStrictEqual({ revert: false, redraft: true });
    expect(onOfferChange({ buyEdited: true, buyMsg: claude.message }, claude, 29)).toStrictEqual({ revert: true, redraft: true });
  });

  it('a new offer never touches what the buyer typed', () => {
    expect(onOfferChange({ buyEdited: true, buyMsg: claude.message + ' Thanks!' }, claude, 29)).toStrictEqual({ revert: false, redraft: false });
    expect(onOfferChange({ buyEdited: true, buyMsg: 'Is it still available?' }, null, 29)).toStrictEqual({ revert: false, redraft: false });
  });

  it('a draft arriving is shown only on the open sheet, at its offer, over text that isn’t the buyer’s', () => {
    const open = { sheet: 'buy', offer: 29, buyEdited: false, buyMsg: '' };
    expect(mayShowDraft(open, null, 29)).toBe(true);
    expect(mayShowDraft(open, null, 30)).toBe(false);
    expect(mayShowDraft({ ...open, sheet: '' }, null, 29)).toBe(false);
    expect(mayShowDraft({ ...open, buyEdited: true, buyMsg: 'Is it still available?' }, null, 29)).toBe(false);
    expect(mayShowDraft({ ...open, buyEdited: true, buyMsg: claude.message }, claude.message, 29)).toBe(true);
  });
});
