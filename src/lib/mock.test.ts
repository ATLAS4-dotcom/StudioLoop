// Tests for the prototype's two rules in mock.ts: the BANNED word list and the CUNY Login email pattern.

import { describe, expect, it } from 'vitest';
import { BANNED, LOGIN_RE } from './mock';

describe('BANNED', () => {
  const words = ['vape', 'vapes', 'vaping', 'alcohol', 'beer', 'vodka', 'weed', 'cannabis', 'gun', 'knife', 'knives', 'fake id', 'essay writing', 'exam answers'];

  it.each(words)('blocks “%s” in any case and position', (w) => {
    expect(BANNED.test(w)).toBe(true);
    expect(BANNED.test('Selling a ' + w.toUpperCase() + ', barely used')).toBe(true);
    expect(BANNED.test('Crochet bucket hat + ' + w + ' case')).toBe(true);
  });

  it('reports the matched word, as the review banner shows it', () => {
    expect('Crochet bucket hat + vape pen case'.match(BANNED)?.[0]).toBe('vape');
    expect('Cheap Fake ID here'.match(BANNED)?.[0]).toBe('Fake ID');
  });

  it.each([
    'Gunmetal grey earrings', 'Knifed-edge ruler', 'Vaporwave poster', 'Beerus figurine', 'Seaweed snack bowl', 'Rootbeer-scented candle',
    'Crochet bucket hat, sage green', 'Biology: Concepts and Connections, 6th ed.', 'Essay on writing (ENG 101)', 'fakeid',
  ])('allows “%s”', (t) => {
    expect(BANNED.test(t)).toBe(false);
  });
});

describe('LOGIN_RE', () => {
  it.each([
    'jasmine.rivera31@login.cuny.edu', 'jasmine.rivera@login.cuny.edu', 'JASMINE.RIVERA31@LOGIN.CUNY.EDU', 'o\'neil.smith-jones@login.cuny.edu', 'a.b1234@login.cuny.edu',
    'jasmine.rivera31@cuny.edu', 'jrivera@cuny.edu', 'jasmine.rivera31@stu-mail.bmcc.cuny.edu', 'JRIVERA031@STU.BMCC.CUNY.EDU', 'j_rivera-2@stu.bmcc.cuny.edu',
  ])('accepts %s', (e) => {
    expect(LOGIN_RE.test(e)).toBe(true);
  });

  it.each([
    'jasmine.rivera31@bmcc.cuny.edu', 'jasmine.rivera31@login.cuny.edu.evil.com', 'jasminerivera31@login.cuny.edu',
    'jasmine.rivera12345@login.cuny.edu', '1jasmine.rivera@login.cuny.edu', 'jasmine.1rivera@login.cuny.edu', 'jasmine.rivera31@login.cuny.edu ', '',
    'jrivera@cuny.edu.evil.com', 'jrivera@evilcuny.edu', 'jrivera@mail.cuny.edu', 'jrivera@stu.bmcc.cuny.edu.evil.com', 'jrivera@stu-mail.cuny.edu',
    '.jrivera@cuny.edu', 'j rivera@cuny.edu', 'jrivera@@cuny.edu', 'j@rivera@cuny.edu', ' jrivera@cuny.edu', 'x'.repeat(65) + '@cuny.edu',
  ])('rejects %j', (e) => {
    expect(LOGIN_RE.test(e)).toBe(false);
  });
});
