-- Read-only preview for migration 20261205220000_follows_demo_switch, run by scripts/supabase-prod.sh
-- before a production push. The switch starts ON, so nothing is hidden by the push itself; these are the
-- listings a later "switch off" would hide, and the real listings that would remain.
select
  (select count(*) from public.listings l join public.profiles p on p.id = l.seller_id
    where p.is_demo and l.status <> 'paused' and not l.in_review) as demo_listings_hidden_when_switched_off,
  (select count(*) from public.listings l join public.profiles p on p.id = l.seller_id
    where not p.is_demo and l.status <> 'paused' and not l.in_review) as real_listings_visible,
  (select count(*) from public.profiles where is_demo) as demo_profiles;
