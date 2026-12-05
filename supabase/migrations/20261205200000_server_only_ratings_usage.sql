-- Closes the two High findings of the backend review, and hardens three smaller grants.
-- 1. Ratings: the browser could push its own deal to "done" and then insert a rating of any seller.
--    The app never inserts ratings from the browser, so ratings become server-written only (B2 adds the
--    server write when a deal reaches done, and stage-transition checks on deals).
-- 2. ai_usage: the browser could insert thousands of usage rows and trip the global daily AI cap for
--    everyone. Usage rows are now written only by the server (src/server/ai/guard.ts, admin client).
-- Note: 20261205070200_storage.sql's header says the server reads photos through signed URLs; it
-- downloads them with the user's own client instead (src/server/ai/draft.ts). Applied files stay as they are.

-- ---------- ratings: server only ----------
revoke insert on public.ratings from authenticated;
drop policy "ratings: rate the other side of your booked or finished deal" on public.ratings;

-- ---------- ai_usage: server only, and its own budget for publishing ----------
revoke insert on public.ai_usage from authenticated;
drop policy "ai_usage: log your own" on public.ai_usage;
alter table public.ai_usage drop constraint ai_usage_route_check;
alter table public.ai_usage add constraint ai_usage_route_check
  check (route in ('draft', 'safety', 'loopy', 'deals', 'listings'));

-- ---------- profiles: the auth user id is not public ----------
-- Signed-in users still need it to find their own profile (eq user_id); visitors never do.
revoke select (user_id) on public.profiles from anon;

-- ---------- listing_photos: a photo can only be linked to your own listing ----------
drop policy "listing_photos: add your own" on public.listing_photos;
create policy "listing_photos: add your own" on public.listing_photos
  for insert to authenticated with check (
    owner = (select auth.uid())
    and (listing_id is null or listing_id in (
      select l.id from public.listings l
      where l.seller_id = (select p.id from public.profiles p where p.user_id = (select auth.uid())))));
drop policy "listing_photos: edit your own" on public.listing_photos;
create policy "listing_photos: edit your own" on public.listing_photos
  for update to authenticated
  using (owner = (select auth.uid()))
  with check (
    owner = (select auth.uid())
    and (listing_id is null or listing_id in (
      select l.id from public.listings l
      where l.seller_id = (select p.id from public.profiles p where p.user_id = (select auth.uid())))));

-- ---------- storage: the same (select auth.uid()) form as every other policy ----------
drop policy "listing-photos: upload into your folder" on storage.objects;
create policy "listing-photos: upload into your folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy "listing-photos: read your folder" on storage.objects;
create policy "listing-photos: read your folder" on storage.objects
  for select to authenticated
  using (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy "listing-photos: replace in your folder" on storage.objects;
create policy "listing-photos: replace in your folder" on storage.objects
  for update to authenticated
  using (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy "listing-photos: delete from your folder" on storage.objects;
create policy "listing-photos: delete from your folder" on storage.objects
  for delete to authenticated
  using (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
