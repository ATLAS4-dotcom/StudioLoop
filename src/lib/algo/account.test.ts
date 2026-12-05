// Tests for turning onboarding answers into profiles and free_times rows, including the
// prototype's name rules and the inputs the database would reject.

import { describe, expect, it } from 'vitest';
import { initialState } from '../state';
import { freeRowsFromState, profileFromState, stateFromAccount } from './account';

describe('profileFromState', () => {
  it('maps the default onboarding answers', () => {
    expect(profileFromState(initialState())).toStrictEqual({
      display_name: 'Jasmine R.', ini: 'JR', college: 'BMCC',
      first_name: 'Jasmine', last_name: 'Rivera', major: 'Biology (BIO)', why: ['buy', 'sell', 'makers'], interests: ['Crochet', 'Textbooks'],
      notif: { deals: true, books: true, makers: false },
    });
  });

  it('never sends the email: the database takes it from the verified sign-in', () => {
    expect(profileFromState({ ...initialState(), email: 'jasmine.rivera31@login.cuny.edu' })).not.toHaveProperty('cuny_email');
    expect(profileFromState({ ...initialState(), email: 'jasmine@gmail.com' })).not.toHaveProperty('cuny_email');
  });

  it('follows the prototype’s name rules', () => {
    expect(profileFromState({ ...initialState(), first: '  ', last: '' })).toMatchObject({ display_name: 'You', ini: 'J' });
    expect(profileFromState({ ...initialState(), first: 'ana', last: 'lópez' })).toMatchObject({ display_name: 'ana L.', ini: 'AL' });
    expect(profileFromState({ ...initialState(), first: 'x'.repeat(80) }).display_name.length).toBeLessThanOrEqual(60);
  });

  it('copies arrays and objects instead of sharing them with state', () => {
    const st = initialState(), p = profileFromState(st);
    p.why.push('x'); p.notif.makers = true;
    expect(st.why).toStrictEqual(['buy', 'sell', 'makers']);
    expect(st.notif.makers).toBe(false);
  });
});

describe('freeRowsFromState', () => {
  it('turns the default free grid into sorted rows', () => {
    expect(freeRowsFromState(initialState().free)).toStrictEqual([
      { day: 1, hour: 12 }, { day: 1, hour: 13 }, { day: 2, hour: 12 }, { day: 2, hour: 13 }, { day: 2, hour: 14 }, { day: 3, hour: 14 }, { day: 3, hour: 15 },
    ]);
  });

  it('skips hours toggled off and anything outside the grid', () => {
    expect(freeRowsFromState({ '1-12': false, '0-10': 0, '4-15': true, '5-12': 1, '2-9': 1, '2-16': 1, junk: 1 })).toStrictEqual([{ day: 4, hour: 15 }]);
  });
});

describe('stateFromAccount', () => {
  const saved = {
    profile: { first_name: 'Ana', last_name: 'López', major: 'Nursing (NUR)', college: 'Hunter', why: ['sell'], interests: ['Art'], notif: { deals: true, books: false, makers: true } },
    free: [{ day: 1, hour: 12 }, { day: 4, hour: 15 }, { day: 6, hour: 12 }],
  };

  it('puts a saved account back into state, with the verified email', () => {
    expect(stateFromAccount(saved, 'ana.lopez1@login.cuny.edu')).toStrictEqual({
      first: 'Ana', last: 'López', major: 'Nursing (NUR)', college: 'Hunter', email: 'ana.lopez1@login.cuny.edu',
      why: ['sell'], interests: ['Art'], notif: { deals: true, books: false, makers: true }, free: { '1-12': 1, '4-15': 1 },
    });
  });

  it('nothing to restore without a profile or a first name (onboarding never finished)', () => {
    expect(stateFromAccount({ profile: null, free: [] }, 'a@cuny.edu')).toBeNull();
    expect(stateFromAccount({ ...saved, profile: { ...saved.profile, first_name: ' ' } }, 'a@cuny.edu')).toBeNull();
  });
});
