// Test helpers for the post photo upload in api.ts. Node has no canvas or createImageBitmap, so the
// browser-side shrink is stubbed, and Storage is a small fake that records uploads, removals and
// signing. Used by the api.ts and view tests that need a post with a photo.

import { vi } from 'vitest';

/** Stubs the browser APIs shrink() uses, so uploadPhoto() can run in Node. Undo with vi.unstubAllGlobals(). */
export function stubPhotoEncoding(): void {
  vi.stubGlobal('createImageBitmap', async () => ({ width: 2000, height: 1500, close() {} }));
  vi.stubGlobal('document', {
    createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage() {} }), toBlob: (done: (b: Blob) => void) => done(new Blob(['x'])) }),
  });
}

/**
 * A fake of supabase.storage for the listing-photos bucket.
 * @param opts.sign What createSignedUrls returns for each path (default: a URL with a counter).
 * @returns The storage object to put on a fake client, and the paths uploaded, removed and signed.
 */
export function fakeStorage(opts: { sign?: (path: string, n: number) => { signedUrl: string | null; error: string | null } } = {}) {
  const uploaded: string[] = [], removed: string[] = [], signed: string[][] = [];
  let n = 0;
  const bucket = {
    upload: vi.fn(async (path: string) => { uploaded.push(path); return { data: { path }, error: null }; }),
    remove: vi.fn(async (paths: string[]) => { removed.push(...paths); return { data: paths.map((name) => ({ name })), error: null }; }),
    createSignedUrls: vi.fn(async (paths: string[]) => {
      signed.push(paths);
      return { data: paths.map((path) => ({ path, ...(opts.sign ? opts.sign(path, ++n) : { signedUrl: 'https://signed.test/' + path + '?v=' + ++n, error: null }) })), error: null };
    }),
  };
  return { storage: { from: () => bucket }, bucket, uploaded, removed, signed };
}
