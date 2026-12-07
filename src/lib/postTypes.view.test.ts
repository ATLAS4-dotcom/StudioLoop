// The post flow's "What are you posting?" choice (2026-12-06): DIY Product and Used item only. A textbook
// is a used item to the seller; Loopy files it as a Textbook from the photos (see DRAFT_SYSTEM), which turns
// on the course code, the "Textbook · BIO 210" label and the cheapest-copy check.
import { describe, expect, it } from 'vitest';
import { makeActions } from './actions';
import { initialState, type State } from './state';
import type { Patch } from './store';
import { view } from './view';

describe('what are you posting?', () => {
  it('offers DIY Product and Used item, with no Textbook choice', () => {
    let st: State = { ...initialState(), screen: 'post1' };
    const get = () => st;
    const set = (p: Patch) => { st = { ...st, ...(typeof p === 'function' ? p(st) : p) }; };
    const a = makeActions({ get, set, later: () => {}, clearTimers: () => {} });
    const v = view(st, a);
    expect(v.ptypes.map((t) => t.label)).toStrictEqual(['DIY Product', 'Used item']);
    v.ptypes[1].pick();
    expect(st.ptype).toBe('used');
  });
});
