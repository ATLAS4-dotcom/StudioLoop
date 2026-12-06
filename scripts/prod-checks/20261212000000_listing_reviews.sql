-- Read-only preview for 20261212000000_listing_reviews.sql: how many held listings the migration copies
-- into the new public.listing_reviews log (with category 'unknown'). Nothing else changes existing rows.
select count(*) as held_listings_to_log
from public.listings
where in_review;
