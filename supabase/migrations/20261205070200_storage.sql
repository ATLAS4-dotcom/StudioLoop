-- Private bucket for listing photos. Each user writes and reads only inside a folder named after their user id:
-- listing-photos/<auth uid>/<file>. The server reads them through short-lived signed URLs for /api/draft.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-photos', 'listing-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "listing-photos: upload into your folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'));

create policy "listing-photos: read your folder" on storage.objects
  for select to authenticated
  using (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'));

create policy "listing-photos: replace in your folder" on storage.objects
  for update to authenticated
  using (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'))
  with check (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'));

create policy "listing-photos: delete from your folder" on storage.objects
  for delete to authenticated
  using (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub'));
