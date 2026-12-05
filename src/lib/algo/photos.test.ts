// Unit tests for the listing photo helpers: photo or tile on a card, the first photo of each listing,
// and when a signed URL is old enough to sign again.

import { describe, expect, it } from 'vitest';
import { firstPhotoPaths, needsResign, renumber, RESIGN_AFTER_MS, SIGNED_URL_SECONDS, tileStyle } from './photos';

describe('tileStyle (photo, or the tile and icon as a fallback)', () => {
  const ICON = 'url("data:image/svg+xml,hat")';

  it('without a photo is exactly the prototype’s tile: colour, centred icon at the given size', () => {
    expect(tileStyle('', '#E0EAD8', ICON, 44)).toStrictEqual({
      backgroundColor: '#E0EAD8', backgroundImage: ICON, backgroundRepeat: 'no-repeat', backgroundPosition: 'center', backgroundSize: 44,
    });
  });

  it('with a photo shows it cover-fit, with the tile colour underneath while it loads', () => {
    expect(tileStyle('https://signed.test/u1/a.jpg?token=t', '#E0EAD8', ICON, 72)).toStrictEqual({
      backgroundColor: '#E0EAD8', backgroundImage: 'url("https://signed.test/u1/a.jpg?token=t")', backgroundRepeat: 'no-repeat', backgroundPosition: 'center', backgroundSize: 'cover',
    });
  });
});

describe('firstPhotoPaths', () => {
  it('picks the lowest position per listing and skips photos not linked to a listing', () => {
    const rows = [
      { listing_id: 'l1', path: 'u1/b.jpg', position: 1 },
      { listing_id: 'l1', path: 'u1/a.jpg', position: 0 },
      { listing_id: 'l2', path: 'u2/c.jpg', position: 2 },
      { listing_id: null, path: 'u1/loose.jpg', position: 0 },
    ];
    expect([...firstPhotoPaths(rows)]).toStrictEqual([['l1', 'u1/a.jpg'], ['l2', 'u2/c.jpg']]);
  });
});

describe('needsResign', () => {
  it('signs again two minutes before the URL expires, not before', () => {
    expect(RESIGN_AFTER_MS).toBe(8 * 60 * 1000);
    expect(SIGNED_URL_SECONDS).toBe(600);
    expect(needsResign(0, RESIGN_AFTER_MS - 1)).toBe(false);
    expect(needsResign(0, RESIGN_AFTER_MS)).toBe(true);
  });
});

describe('renumber (after a photo is removed)', () => {
  it('numbers the remaining uploads 0, 1, 2 in slot order with no gaps', () => {
    expect(renumber(['u1/b.jpg', 'u1/c.jpg'])).toStrictEqual([{ path: 'u1/b.jpg', position: 0 }, { path: 'u1/c.jpg', position: 1 }]);
  });

  it('skips uploads that failed or are missing, without leaving a gap', () => {
    expect(renumber([null, 'u1/b.jpg', undefined, 'u1/d.jpg'])).toStrictEqual([{ path: 'u1/b.jpg', position: 0 }, { path: 'u1/d.jpg', position: 1 }]);
    expect(renumber([])).toStrictEqual([]);
  });
});
