-- Listings that Safety wants a person to look at (verdict "review", or "block" for a reason other
-- than "can't be sold") are published but wait out of Discover until a moderator approves them.
-- Publishing moves to the server (POST /api/listings), which runs Safety first and sets in_review,
-- so the browser can no longer insert a listing, or edit the text Safety checked, by itself.

alter table public.listings add column in_review boolean not null default false;

-- Insert: only the server (service role), after the Safety check. Revoking the table privilege also
-- revokes the column-level insert grant from the RLS migration.
revoke insert on public.listings from authenticated;
drop policy "listings: post as yourself" on public.listings;

-- Update: a seller may still change price, status (live, paused, sold) and made-to-order, which is all
-- the Manage screen edits. Title, description and in_review stay as the server wrote them, so text
-- that passed Safety can't be swapped afterwards, and a seller can't approve their own listing.
revoke update on public.listings from authenticated;
grant update (price, status, mto) on public.listings to authenticated;

-- Select: a listing in review is hidden from everyone except its seller.
drop policy "listings: live ones are public" on public.listings;
create policy "listings: live ones are public" on public.listings
  for select to anon using (status <> 'paused' and not in_review);
drop policy "listings: live ones and your own" on public.listings;
create policy "listings: live ones and your own" on public.listings
  for select to authenticated using (
    (status <> 'paused' and not in_review)
    or seller_id = (select p.id from public.profiles p where p.user_id = (select auth.uid())));
