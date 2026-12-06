-- v0.5: a moderation log row (20261212000000) outlives its listing on purpose, but not its seller's
-- account: deleting an account (auth user -> profile, which cascades) must remove the titles they wrote.
-- Rows whose seller is already gone (dev test accounts) are removed first, so the constraint can be added.

delete from public.listing_reviews r
where not exists (select 1 from public.profiles p where p.id = r.seller_id);

alter table public.listing_reviews
  add constraint listing_reviews_seller_id_fkey foreign key (seller_id) references public.profiles (id) on delete cascade;
