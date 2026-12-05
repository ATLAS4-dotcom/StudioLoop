// The price a seller sets on the review screen (T3). Loopy's price and fair range are guidance only:
// the seller may type any whole-dollar price from PRICE_MIN to PRICE_MAX, and the −/+ stepper is not
// held to the fair range. Outside the range a note says so, but nothing blocks the seller.
// PRICE_MAX matches the database's CHECK (listings.price between 1 and 500) and the zod schemas.

/** The lowest price a listing can have, in whole dollars. */
export const PRICE_MIN = 1;
/** The highest price a listing (and an offer) can have, in whole dollars. Same as the database CHECK. */
export const PRICE_MAX = 500;
/** What the seller sees, and what /api/listings answers, for a price outside the rules. */
export const PRICE_RULE = 'Enter a whole-dollar price from $1 to $500.';

/**
 * Whether a price is one the server accepts: a whole number of dollars from PRICE_MIN to PRICE_MAX.
 * @param price The price in dollars.
 */
export function validPrice(price: number): boolean {
  return Number.isInteger(price) && price >= PRICE_MIN && price <= PRICE_MAX;
}

/**
 * Reads what the seller typed into the price field.
 * @param text The field's text.
 * @returns The price in dollars (0 for an empty field, which is not a valid price), or null when the
 *   text is not whole dollars at all (a decimal point, letters): the field then keeps its old value.
 */
export function parsePrice(text: string): number | null {
  const t = text.trim().replace(/^\$/, '');
  if (!/^\d{0,4}$/.test(t)) return null;
  return t === '' ? 0 : Number(t);
}

/**
 * One step of the −/+ stepper. It moves past the fair range freely and stops only at PRICE_MIN and
 * PRICE_MAX. From an invalid typed value (0, or above the maximum) it steps back into the allowed range.
 * @param price The current price.
 * @param delta -1 or +1.
 */
export function stepPrice(price: number, delta: number): number {
  return Math.min(PRICE_MAX, Math.max(PRICE_MIN, price + delta));
}

/**
 * The note under the price: where it sits against Loopy's fair range, or the rule when it is invalid.
 * @param price The seller's price.
 * @param lo The fair range's low end.
 * @param hi The fair range's high end.
 * @returns { text, error }: text is "" inside the range; error is true when Publish must wait.
 */
export function priceNote(price: number, lo: number, hi: number): { text: string; error: boolean } {
  if (!validPrice(price)) return { text: PRICE_RULE, error: true };
  const range = '($' + lo + '–$' + hi + ')';
  if (price > hi) return { text: 'Above Loopy’s fair range ' + range, error: false };
  if (price < lo) return { text: 'Below Loopy’s fair range ' + range, error: false };
  return { text: '', error: false };
}
