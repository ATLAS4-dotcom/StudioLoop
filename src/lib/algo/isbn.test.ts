// Tests for finding an ISBN in a listing's text: both lengths, separators, and the checksum that keeps
// a phone number or a course price from passing as one.

import { describe, expect, it } from 'vitest';
import { isbnIn, toIsbn13 } from './isbn';

describe('isbnIn', () => {
  it('finds an ISBN-13 with or without hyphens and a label', () => {
    expect(isbnIn('Campbell Biology ISBN 978-0-13-409341-3, like new')).toBe('9780134093413');
    expect(isbnIn('isbn:9780134093413')).toBe('9780134093413');
    expect(isbnIn('9780134093413')).toBe('9780134093413');
  });
  it('turns an ISBN-10 into its ISBN-13, so both spellings of one book match', () => {
    expect(isbnIn('ISBN-10: 0-13-409341-X')).toBeNull(); // wrong check digit
    expect(isbnIn('0134093410')).toBe('9780134093413');
    expect(toIsbn13('0134093410')).toBe('9780134093413');
  });
  it('accepts X as an ISBN-10 check digit', () => {
    expect(isbnIn('080442957X')).toBe('9780804429573');
  });
  it('ignores numbers whose checksum fails: phone numbers, prices, course codes', () => {
    expect(isbnIn('Text me 212 555 0134')).toBeNull();
    expect(isbnIn('9780134093414')).toBeNull();
    expect(isbnIn('BIO 210, $35')).toBeNull();
    expect(isbnIn('')).toBeNull();
  });
});
