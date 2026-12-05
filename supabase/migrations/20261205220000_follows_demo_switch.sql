-- Follows (who follows which maker) and a switch that hides the seeded demo sellers before launch.
-- The switch is a one-row table rather than an env var: RLS can read it, so the API, Discover and
-- Loopy's tools all agree, and flipping it needs one SQL statement, no redeploy. It starts ON.

-- ---------- follows ----------
create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  maker_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, maker_id),
  constraint follows_not_yourself check (follower_id <> maker_id)
);
-- The primary key covers lookups by follower; this one covers the cascade when a maker is deleted.
create index follows_maker_idx on public.follows (maker_id);

alter table public.follows enable row level security;
revoke all on public.follows from anon, authenticated;
grant all on public.follows to service_role;
grant select, delete on public.follows to authenticated;
grant insert (follower_id, maker_id) on public.follows to authenticated;

-- Who you follow is private: you read, add and remove only your own rows.
create policy "follows: read your own" on public.follows
  for select to authenticated
  using (follower_id = (select p.id from public.profiles p where p.user_id = (select auth.uid())));
create policy "follows: follow as yourself" on public.follows
  for insert to authenticated
  with check (follower_id = (select p.id from public.profiles p where p.user_id = (select auth.uid())));
create policy "follows: unfollow your own" on public.follows
  for delete to authenticated
  using (follower_id = (select p.id from public.profiles p where p.user_id = (select auth.uid())));

-- ---------- the demo switch ----------
create table public.app_settings (
  id smallint primary key default 1 constraint app_settings_one_row check (id = 1),
  show_demo_sellers boolean not null default true
);
insert into public.app_settings (id, show_demo_sellers) values (1, true);

alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
grant all on public.app_settings to service_role;
-- Everyone may read the switch (the browser needs it too); no API role may change it.
grant select on public.app_settings to anon, authenticated;
create policy "app_settings: readable by everyone" on public.app_settings
  for select to anon, authenticated using (true);

-- ---------- listings honour the switch ----------
-- Same rules as before (live, not in review, or your own), plus: a demo seller's listing is visible
-- only while the switch is on. listing_cards is security_invoker, so it follows these policies.
drop policy "listings: live ones are public" on public.listings;
create policy "listings: live ones are public" on public.listings
  for select to anon using (
    status <> 'paused' and not in_review
    and (
      (select s.show_demo_sellers from public.app_settings s where s.id = 1)
      or not exists (select 1 from public.profiles d where d.id = seller_id and d.is_demo)
    ));

drop policy "listings: live ones and your own" on public.listings;
create policy "listings: live ones and your own" on public.listings
  for select to authenticated using (
    (
      status <> 'paused' and not in_review
      and (
        (select s.show_demo_sellers from public.app_settings s where s.id = 1)
        or not exists (select 1 from public.profiles d where d.id = seller_id and d.is_demo)
      )
    )
    or seller_id = (select p.id from public.profiles p where p.user_id = (select auth.uid())));
