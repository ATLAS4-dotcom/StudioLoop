-- Read-only preview for migration 20261209000000_handoff_code, run by scripts/supabase-prod.sh before a
-- production push. The migration adds two deals columns (defaults only) and gives every booked meetup a
-- handoff code, so its buyer can still finish it. These counts show the rows it touches.
select
  (select count(*) from public.deals) as deals_total,
  (select count(*) from public.deals where stage = 'booked') as booked_meetups_getting_a_code,
  (select count(*) from public.deals where stage = 'done') as done_deals_unchanged;
