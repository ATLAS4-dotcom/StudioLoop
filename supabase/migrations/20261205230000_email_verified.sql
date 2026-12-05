-- A public "CUNY verified" flag on each profile, for the item page's seller pill.
-- cuny_email itself stays private (column grants); this exposes only whether there is one. It is a
-- generated column, so nobody can write it: the email trigger (20261205210000) fills cuny_email from
-- the signed token's verified email, and this follows. No backfill and no trigger change are needed.

alter table public.profiles
  add column email_verified boolean generated always as (cuny_email is not null) stored;

grant select (email_verified) on public.profiles to anon, authenticated;

-- Discover's cards carry the flag as seller_verified. Same view as before with one column added at the
-- end (create or replace keeps its grants); still security_invoker, so RLS applies to the reader.
create or replace view public.listing_cards with (security_invoker = true) as
select
  l.id, l.kind, l.title, l.cat, l.course, l.price, l.lo, l.hi, l.tile, l.ic, l.tags, l.descr, l.suggested_offer,
  p.display_name as seller_name, p.ini as seller_ini, p.avatar_bg as seller_bg, p.college as seller_college,
  p.rating as seller_rating, p.sold_count as seller_sold, p.sold_noun as seller_sold_noun,
  l.status, l.seller_id, l.created_at,
  p.email_verified as seller_verified
from public.listings l
join public.profiles p on p.id = l.seller_id;
