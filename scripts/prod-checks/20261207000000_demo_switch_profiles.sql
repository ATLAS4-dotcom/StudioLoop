-- Read-only preview for migration 20261207000000_demo_switch_profiles, run by scripts/supabase-prod.sh
-- before a production push. The migration changes no rows, only who may read them. It hides the demo
-- profiles (as well as their listings) while show_demo_sellers is off; with the switch on, nothing changes.
select
  (select show_demo_sellers from public.app_settings where id = 1) as switch_now,
  (select count(*) from public.profiles where is_demo) as demo_profiles_hidden_when_switched_off,
  (select count(*) from public.profiles where not is_demo) as real_profiles_still_readable,
  (select count(*) from public.listings l join public.profiles p on p.id = l.seller_id
    where p.is_demo and l.status <> 'paused' and not l.in_review) as demo_listings_hidden_when_switched_off,
  (select count(*) from public.listings l join public.profiles p on p.id = l.seller_id
    where not p.is_demo and l.status <> 'paused' and not l.in_review) as real_listings_visible;
