-- Read-only preview for migration 20261205230000_email_verified, run by scripts/supabase-prod.sh before a
-- production push. The new column is computed from cuny_email, so no row is rewritten by hand; these are
-- the sellers whose item page will show "CUNY verified" and those that will show no pill.
select
  (select count(*) from public.profiles where not is_demo and cuny_email is not null) as real_profiles_verified,
  (select count(*) from public.profiles where not is_demo and cuny_email is null) as real_profiles_unverified,
  (select count(*) from public.listings l join public.profiles p on p.id = l.seller_id
    where not p.is_demo and p.cuny_email is null and l.status = 'live') as live_listings_without_pill;
