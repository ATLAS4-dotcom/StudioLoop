-- Row Level Security and grants. Every table: RLS on, explicit grants, one policy per allowed operation.
-- "mine" below = the caller's profile id: (select p.id from public.profiles p where p.user_id = (select auth.uid())).
-- Column-level grants keep private profile fields (email, names, onboarding answers) unreadable through the API,
-- and keep reputation fields (rating, sold_count) and Safety fields (messages, photo verdicts) server-written only.

alter table public.profiles enable row level security;
alter table public.listings enable row level security;
alter table public.listing_photos enable row level security;
alter table public.deals enable row level security;
alter table public.messages enable row level security;
alter table public.free_times enable row level security;
alter table public.campus_spots enable row level security;
alter table public.books enable row level security;
alter table public.ratings enable row level security;
alter table public.reports enable row level security;
alter table public.ai_usage enable row level security;

-- Start from nothing for the API roles; the server (service_role) keeps full access.
revoke all on public.profiles, public.listings, public.listing_photos, public.deals, public.messages, public.free_times,
  public.campus_spots, public.books, public.ratings, public.reports, public.ai_usage, public.listing_cards from anon, authenticated;
grant all on public.profiles, public.listings, public.listing_photos, public.deals, public.messages, public.free_times,
  public.campus_spots, public.books, public.ratings, public.reports, public.ai_usage, public.listing_cards to service_role;

-- ---------- profiles ----------
grant select (id, user_id, is_demo, display_name, ini, avatar_bg, avatar_path, college, rating, sold_count, sold_noun, created_at)
  on public.profiles to anon, authenticated;
grant insert (user_id, display_name, ini, avatar_bg, avatar_path, college, cuny_email, first_name, last_name, major, why, interests, notif)
  on public.profiles to authenticated;
grant update (display_name, ini, avatar_bg, avatar_path, college, cuny_email, first_name, last_name, major, why, interests, notif)
  on public.profiles to authenticated;

create policy "profiles: public cards are readable" on public.profiles
  for select to anon, authenticated using (true);
create policy "profiles: create your own" on public.profiles
  for insert to authenticated with check (user_id = (select auth.uid()) and is_demo = false);
create policy "profiles: edit your own" on public.profiles
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------- listings ----------
grant select on public.listings to anon, authenticated;
grant select on public.listing_cards to anon, authenticated;
grant insert (seller_id, kind, title, cat, course, price, lo, hi, tile, ic, tags, descr, suggested_offer, status, mto)
  on public.listings to authenticated;
grant update (title, cat, course, price, lo, hi, tags, descr, suggested_offer, status, mto) on public.listings to authenticated;
grant delete on public.listings to authenticated;

create policy "listings: live ones are public" on public.listings
  for select to anon using (status <> 'paused');
create policy "listings: live ones and your own" on public.listings
  for select to authenticated using (
    status <> 'paused' or seller_id = (select p.id from public.profiles p where p.user_id = (select auth.uid())));
create policy "listings: post as yourself" on public.listings
  for insert to authenticated with check (seller_id = (select p.id from public.profiles p where p.user_id = (select auth.uid())));
create policy "listings: edit your own" on public.listings
  for update to authenticated
  using (seller_id = (select p.id from public.profiles p where p.user_id = (select auth.uid())))
  with check (seller_id = (select p.id from public.profiles p where p.user_id = (select auth.uid())));
create policy "listings: delete your own" on public.listings
  for delete to authenticated using (seller_id = (select p.id from public.profiles p where p.user_id = (select auth.uid())));

-- ---------- listing_photos ----------
grant select, delete on public.listing_photos to authenticated;
grant insert (listing_id, path, position) on public.listing_photos to authenticated;
grant update (listing_id, position) on public.listing_photos to authenticated;

create policy "listing_photos: read your own" on public.listing_photos
  for select to authenticated using (owner = (select auth.uid()));
create policy "listing_photos: add your own" on public.listing_photos
  for insert to authenticated with check (owner = (select auth.uid()));
create policy "listing_photos: edit your own" on public.listing_photos
  for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "listing_photos: delete your own" on public.listing_photos
  for delete to authenticated using (owner = (select auth.uid()));

-- ---------- deals (created only by /api/deals, after the Safety check) ----------
grant select on public.deals to authenticated;
grant update (stage, counter, price, counter_seen, slot, rating, updated_at) on public.deals to authenticated;

create policy "deals: buyer and seller can read" on public.deals
  for select to authenticated using (
    buyer_id = (select p.id from public.profiles p where p.user_id = (select auth.uid()))
    or seller_id = (select p.id from public.profiles p where p.user_id = (select auth.uid())));
create policy "deals: buyer and seller can update" on public.deals
  for update to authenticated
  using (
    buyer_id = (select p.id from public.profiles p where p.user_id = (select auth.uid()))
    or seller_id = (select p.id from public.profiles p where p.user_id = (select auth.uid())))
  with check (
    buyer_id = (select p.id from public.profiles p where p.user_id = (select auth.uid()))
    or seller_id = (select p.id from public.profiles p where p.user_id = (select auth.uid())));

-- ---------- messages (written only by the server) ----------
grant select on public.messages to authenticated;

create policy "messages: deal participants read; held ones only by their sender" on public.messages
  for select to authenticated using (
    deal_id in (select d.id from public.deals d)
    and (held = false or sender_id = (select p.id from public.profiles p where p.user_id = (select auth.uid()))));

-- ---------- free_times (private: overlap is computed on the server) ----------
grant select, insert, delete on public.free_times to authenticated;

create policy "free_times: read your own" on public.free_times
  for select to authenticated using (profile_id = (select p.id from public.profiles p where p.user_id = (select auth.uid())));
create policy "free_times: add your own" on public.free_times
  for insert to authenticated with check (profile_id = (select p.id from public.profiles p where p.user_id = (select auth.uid())));
create policy "free_times: remove your own" on public.free_times
  for delete to authenticated using (profile_id = (select p.id from public.profiles p where p.user_id = (select auth.uid())));

-- ---------- campus_spots, books (public reference data, seeded) ----------
grant select on public.campus_spots, public.books to anon, authenticated;

create policy "campus_spots: public" on public.campus_spots for select to anon, authenticated using (true);
create policy "books: public" on public.books for select to anon, authenticated using (true);

-- ---------- ratings ----------
grant select on public.ratings to anon, authenticated;
grant insert (deal_id, rater_id, ratee_id, stars, tags) on public.ratings to authenticated;

create policy "ratings: public" on public.ratings for select to anon, authenticated using (true);
create policy "ratings: rate the other side of your booked or finished deal" on public.ratings
  for insert to authenticated with check (
    rater_id = (select p.id from public.profiles p where p.user_id = (select auth.uid()))
    and exists (
      select 1 from public.deals d
      where d.id = deal_id and d.stage in ('booked', 'done')
        and rater_id in (d.buyer_id, d.seller_id) and ratee_id in (d.buyer_id, d.seller_id)));

-- ---------- reports ----------
grant select on public.reports to authenticated;
grant insert (reporter_id, target, deal_id, reason, block) on public.reports to authenticated;

create policy "reports: read your own" on public.reports
  for select to authenticated using (reporter_id = (select p.id from public.profiles p where p.user_id = (select auth.uid())));
create policy "reports: file as yourself" on public.reports
  for insert to authenticated with check (reporter_id = (select p.id from public.profiles p where p.user_id = (select auth.uid())));

-- ---------- ai_usage (rate limiting; no update or delete, so a limit cannot be reset) ----------
grant select on public.ai_usage to authenticated;
grant insert (route) on public.ai_usage to authenticated;

create policy "ai_usage: read your own" on public.ai_usage
  for select to authenticated using (user_id = (select auth.uid()));
create policy "ai_usage: log your own" on public.ai_usage
  for insert to authenticated with check (user_id = (select auth.uid()));
