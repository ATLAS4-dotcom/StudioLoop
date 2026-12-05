// Pure helpers for listing photos: which photo a card shows, how its tile is styled, when a signed
// URL needs signing again (T1), and how the post's photos renumber after one is removed (T2). The
// fetching and signing live in api.ts; these stay pure so they can be unit tested and so view()
// stays a pure function of state.

import type { CSSProperties } from 'react';

/** How long Storage signs a photo URL for, in seconds. Short, so a hidden listing's photo stops loading soon. */
export const SIGNED_URL_SECONDS = 600;

/** A signed URL older than this is signed again before it expires (it lasts SIGNED_URL_SECONDS). */
export const RESIGN_AFTER_MS = 8 * 60 * 1000;

/**
 * The style of a listing's tile: its first photo, cover-fit, when there is one; otherwise the
 * prototype's tile colour with the kind's icon (sample listings, and listings from before photos).
 * @param photo A photo URL (signed, or a local preview), or "" for none.
 * @param tile The tile colour, like "#E0EAD8".
 * @param icon The icon as a CSS background-image value (ICON[ic]).
 * @param iconSize The icon size in px for this tile (44 on cards, 72 on the item page, 56 on Manage).
 * @returns The background part of the tile's style.
 */
export function tileStyle(photo: string, tile: string, icon: string, iconSize: number): CSSProperties {
  if (!photo) {
    return { backgroundColor: tile, backgroundImage: icon, backgroundRepeat: 'no-repeat', backgroundPosition: 'center', backgroundSize: iconSize };
  }
  // The tile colour stays underneath, so the card keeps its colour while the photo loads.
  return { backgroundColor: tile, backgroundImage: 'url("' + photo + '")', backgroundRepeat: 'no-repeat', backgroundPosition: 'center', backgroundSize: 'cover' };
}

/**
 * The first photo of each listing: the one with the lowest position (0 after renumbering).
 * @param rows listing_photos rows (listing_id, path, position), in any order.
 * @returns A map from listing id to the path of its first photo.
 */
export function firstPhotoPaths(rows: { listing_id: string | null; path: string; position: number }[]): Map<string, string> {
  const best = new Map<string, { path: string; position: number }>();
  for (const row of rows) {
    if (!row.listing_id) continue;
    const seen = best.get(row.listing_id);
    if (!seen || row.position < seen.position) best.set(row.listing_id, { path: row.path, position: row.position });
  }
  return new Map([...best].map(([id, photo]) => [id, photo.path]));
}

/**
 * Whether a signed URL should be signed again: it is close enough to expiring that a card drawn now
 * might fail to load it.
 * @param signedAt When it was signed (ms since epoch).
 * @param now The current time (ms since epoch).
 */
export function needsResign(signedAt: number, now: number): boolean {
  return now - signedAt >= RESIGN_AFTER_MS;
}

/**
 * The positions the post's photos get after one is removed (T2): the remaining uploads in slot
 * order, numbered from 0 with no gaps, so "the first photo" is always position 0.
 * @param paths Each slot's uploaded path, in slot order; null or undefined for a failed or missing upload.
 * @returns One entry per uploaded photo, with its new position.
 */
export function renumber(paths: (string | null | undefined)[]): { path: string; position: number }[] {
  return paths.filter((p): p is string => !!p).map((path, position) => ({ path, position }));
}
