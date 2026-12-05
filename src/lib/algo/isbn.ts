// Finds a book's ISBN in the free text of a listing (title or description). StudioLoop has no ISBN
// field (the post flow is frozen), so Loopy's cheapest_path matches copies of a textbook by an ISBN a
// seller typed, when there is one. The checksum makes it unlikely that a phone number passes as one.

// 10 or 13 digits, optionally split by hyphens or spaces, the last one possibly X (ISBN-10 only).
const CANDIDATE = /(?:97[89][- ]?)?(?:\d[- ]?){9}[\dXx]/g;

/**
 * Whether ten characters are a valid ISBN-10: the weighted sum (10 down to 1) is a multiple of 11.
 * @param s Ten characters, digits with an optional final X (worth 10).
 */
function validIsbn10(s: string): boolean {
  if (!/^\d{9}[\dX]$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) sum += (10 - i) * (s[i] === 'X' ? 10 : Number(s[i]));
  return sum % 11 === 0;
}

/**
 * Whether thirteen digits are a valid ISBN-13 (EAN): weights 1 and 3 alternate, the sum is a multiple of 10.
 * @param s Thirteen digits.
 */
function validIsbn13(s: string): boolean {
  if (!/^97[89]\d{10}$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 13; i++) sum += Number(s[i]) * (i % 2 === 0 ? 1 : 3);
  return sum % 10 === 0;
}

/**
 * The ISBN-13 of a valid ISBN-10 (prefix 978, new check digit), so both spellings of a book compare equal.
 * @param isbn10 A valid ISBN-10, digits only (X allowed last).
 * @returns The 13-digit form.
 */
export function toIsbn13(isbn10: string): string {
  const body = '978' + isbn10.slice(0, 9);
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(body[i]) * (i % 2 === 0 ? 1 : 3);
  return body + ((10 - (sum % 10)) % 10);
}

/**
 * The first valid ISBN in a piece of text.
 * @param text A listing's title or description (seller-written; only digits are kept from it).
 * @returns The ISBN as 13 digits, or null when the text has none whose checksum holds.
 */
export function isbnIn(text: string): string | null {
  for (const match of (text || '').matchAll(CANDIDATE)) {
    const s = match[0].replace(/[- ]/g, '').toUpperCase();
    if (s.length === 13 && validIsbn13(s)) return s;
    if (s.length === 10 && validIsbn10(s)) return toIsbn13(s);
  }
  return null;
}
