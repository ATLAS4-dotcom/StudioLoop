// GET /m/<slug>/photo/<n>: the first photo of the n-th work on a shared Studio's public page (v0.5).
// The page links its photos here instead of to signed Storage URLs, because a Storage path begins with
// the owner's auth user id; this route reads the file on the server and sends only the image.

import { loadPortfolioPhoto } from '@/server/portfolio';

/**
 * Handles GET /m/<slug>/photo/<n>.
 * @param _request The request (unused).
 * @param ctx The route's params.
 * @returns The image, cached privately for 5 minutes (so "Stop sharing" takes effect soon), or 404.
 */
export async function GET(_request: Request, ctx: RouteContext<'/m/[slug]/photo/[n]'>): Promise<Response> {
  const { slug, n } = await ctx.params;
  const photo = /^\d{1,3}$/.test(n) ? await loadPortfolioPhoto(slug, Number(n)) : null;
  if (!photo) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  return new Response(photo.bytes, { headers: { 'content-type': photo.type, 'cache-control': 'private, max-age=300' } });
}
