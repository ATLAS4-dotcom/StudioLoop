-- Read-only preview for migration 20261208000000_deal_flow, run by scripts/supabase-prod.sh before a
-- production push. The migration backfills deals.expires_at and deals.single and adds two unique indexes
-- and a CHECK; these counts show the rows it touches and any row that would make it fail (expected 0).
select
  (select count(*) from public.deals) as deals_total,
  (select count(*) from public.deals where stage in ('sent', 'counter')) as open_offers_getting_expiry,
  (select count(*) from public.deals where stage in ('sent', 'counter') and updated_at + interval '72 hours' <= now())
    as open_offers_already_past_72h,
  (select count(*) from (
     select d.listing_id from public.deals d join public.listings l on l.id = d.listing_id
     where l.kind in ('used', 'book') and d.stage in ('booked', 'done')
     group by d.listing_id having count(*) > 1) x) as single_items_booked_twice_would_fail,
  (select count(*) from public.listings where status = 'live') as live_listings;
