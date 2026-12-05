-- Listing photos on Discover, Studio, the item page and Manage. The bucket stays private: the browser
-- asks Storage for short-lived signed URLs, and Storage signs only objects the caller may read. So who
-- sees a photo is decided here, by RLS, not by the UI.
-- Rule: a photo is visible exactly when its listing is. The listings policies already say who sees a
-- listing (live and not in review and not a hidden demo seller, or your own), and a policy's subquery
-- runs under the caller's RLS, so these policies reuse that one rule instead of repeating it.

-- ---------- listing_photos rows ----------
-- Column grants: everyone who can see a photo row may read where the file is and its order, never the
-- Safety notes. The owner column is the seller's auth user id, which the path already starts with.
revoke select on public.listing_photos from authenticated;
grant select (id, owner, listing_id, path, position, created_at) on public.listing_photos to anon, authenticated;

create policy "listing_photos: photos of listings you can see" on public.listing_photos
  for select to anon, authenticated
  using (listing_id is not null and exists (select 1 from public.listings l where l.id = listing_id));

-- Cards load the first photo of many listings at once.
create index listing_photos_listing_idx on public.listing_photos (listing_id, position);

-- ---------- the files ----------
-- Readable (and so signable) when the caller can see a photo row for it, which in turn needs the
-- listing to be visible. The existing "read your folder" policy keeps the owner's own access,
-- including to photos of a listing still in review or not yet published.
create policy "listing-photos: photos of listings you can see" on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'listing-photos'
    and exists (select 1 from public.listing_photos p where p.path = storage.objects.name and p.listing_id is not null)
  );
