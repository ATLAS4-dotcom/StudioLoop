-- StudioLoop schema. Tables, constraints, indexes and the listing_cards view.
-- RLS and grants are in the next migration; storage in the one after.
-- Patterns below mirror src/lib/mock.ts (LOGIN_RE, BANNED); test/sql.test.ts keeps them in sync.
-- Postgres regex note: \y is a word boundary (\b would be a backspace).

create type public.listing_kind as enum ('diy', 'used', 'book');
create type public.listing_status as enum ('live', 'paused', 'sold');

-- People. Demo sellers (is_demo) have no auth user; real users are one row per auth user.
-- Private columns (email, name, onboarding answers) are not readable through the API: see column grants.
create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete cascade,
  is_demo boolean not null default false,
  display_name text not null check (char_length(display_name) between 1 and 60),
  ini text not null check (char_length(ini) between 1 and 3),
  avatar_bg text not null default '#0B4FA0' check (avatar_bg ~ '^#[0-9A-Fa-f]{6}$'),
  avatar_path text,
  college text not null default 'BMCC',
  rating numeric(2, 1) not null default 5.0 check (rating between 1 and 5),
  sold_count integer not null default 0 check (sold_count >= 0),
  sold_noun text not null default 'items' check (sold_noun in ('items', 'books', 'pieces')),
  cuny_email text constraint profiles_cuny_email check (cuny_email is null or cuny_email ~* '^[a-z][a-z''-]*\.[a-z][a-z''-]*\d{0,4}@login\.cuny\.edu$'),
  first_name text,
  last_name text,
  major text,
  why text[] not null default '{}',
  interests text[] not null default '{}',
  notif jsonb not null default '{"deals": true, "books": true, "makers": false}',
  created_at timestamptz not null default now(),
  constraint profiles_demo_or_user check (is_demo or user_id is not null)
);

create table public.listings (
  id text primary key default ('l' || replace(gen_random_uuid()::text, '-', '')),
  seller_id uuid not null references public.profiles (id) on delete cascade,
  kind public.listing_kind not null,
  title text not null check (char_length(title) between 1 and 120),
  cat text not null check (char_length(cat) between 1 and 40),
  course text check (course is null or course ~ '^[A-Z]{2,4} [0-9]{3}$'),
  price integer not null check (price between 1 and 500),
  lo integer not null,
  hi integer not null,
  tile text not null check (tile ~ '^#[0-9A-Fa-f]{6}$'),
  ic text not null check (ic in ('book', 'gem', 'bag', 'calc', 'hat', 'plant', 'fridge', 'lib', 'store', 'lamp')),
  tags text[] not null default '{}',
  descr text not null default '' check (char_length(descr) <= 1000),
  suggested_offer integer not null check (suggested_offer between 1 and 500),
  status public.listing_status not null default 'live',
  mto boolean not null default false,
  created_at timestamptz not null default now(),
  constraint listings_range check (lo between 1 and hi and hi <= 500),
  -- Final Safety gate: the same words as BANNED in src/lib/mock.ts.
  constraint listings_no_banned_words check ((title || ' ' || descr) !~* '\y(vape|vapes|vaping|alcohol|beer|vodka|weed|cannabis|gun|knife|knives|fake id|essay writing|exam answers)\y')
);
create index listings_seller_idx on public.listings (seller_id);
create index listings_course_idx on public.listings (course) where course is not null;

create table public.listing_photos (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  listing_id text references public.listings (id) on delete cascade,
  path text not null unique,
  position smallint not null default 0 check (position between 0 and 2),
  safety jsonb,
  created_at timestamptz not null default now()
);
create index listing_photos_owner_idx on public.listing_photos (owner);

-- Deals: stage values enforced by CHECK only (no transition trigger, by decision).
create table public.deals (
  id uuid primary key default gen_random_uuid(),
  listing_id text not null references public.listings (id) on delete cascade,
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  seller_id uuid not null references public.profiles (id) on delete cascade,
  stage text not null default 'sent' check (stage in ('sent', 'counter', 'accepted', 'booked', 'done')),
  offer integer not null check (offer between 1 and 500),
  counter integer check (counter between 1 and 500),
  price integer check (price between 1 and 500),
  msg text check (char_length(msg) <= 1000),
  slots jsonb not null default '[]',
  slot smallint not null default 0 check (slot between 0 and 9),
  counter_seen boolean not null default false,
  rating smallint check (rating between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint deals_one_per_buyer unique (listing_id, buyer_id),
  constraint deals_not_self check (buyer_id <> seller_id)
);
create index deals_buyer_idx on public.deals (buyer_id);
create index deals_seller_idx on public.deals (seller_id);

-- Messages are written only by the server after the Safety check (no insert grant to API roles).
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  verdict text not null check (verdict in ('allow', 'review', 'block')),
  category text,
  source text not null check (source in ('regex', 'claude', 'fallback')),
  held boolean not null default false,
  created_at timestamptz not null default now()
);
create index messages_deal_idx on public.messages (deal_id, created_at);

-- Free hours: day 0–4 (Mon–Fri), hour 10–15, like the free-times grid.
create table public.free_times (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  day smallint not null check (day between 0 and 4),
  hour smallint not null check (hour between 10 and 15),
  primary key (profile_id, day, hour)
);

create table public.campus_spots (
  id smallint generated always as identity primary key,
  college text not null,
  name text not null,
  sort smallint not null default 0,
  unique (college, name)
);

create table public.books (
  course text primary key check (course ~ '^[A-Z]{2,4} [0-9]{3}$'),
  college text not null default 'BMCC',
  on_reserve boolean not null,
  store_price integer not null check (store_price between 1 and 1000)
);

create table public.ratings (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals (id) on delete cascade,
  rater_id uuid not null references public.profiles (id) on delete cascade,
  ratee_id uuid not null references public.profiles (id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  constraint ratings_once unique (deal_id, rater_id),
  constraint ratings_not_self check (rater_id <> ratee_id)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target text not null check (char_length(target) between 1 and 60),
  deal_id uuid references public.deals (id) on delete set null,
  reason smallint not null check (reason between 0 and 3),
  block boolean not null default true,
  created_at timestamptz not null default now()
);

-- One row per AI call, for the per-user rate limit. Users can add and read their own rows, never delete them.
create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  route text not null check (route in ('draft', 'safety', 'loopy', 'deals')),
  at timestamptz not null default now()
);
create index ai_usage_window_idx on public.ai_usage (user_id, route, at desc);

-- Discover cards: listing + seller's public fields. security_invoker so the caller's RLS applies.
-- src/lib/algo/rows.ts turns a row into the prototype's Item.
create view public.listing_cards with (security_invoker = true) as
select
  l.id, l.kind, l.title, l.cat, l.course, l.price, l.lo, l.hi, l.tile, l.ic, l.tags, l.descr, l.suggested_offer,
  p.display_name as seller_name, p.ini as seller_ini, p.avatar_bg as seller_bg, p.college as seller_college,
  p.rating as seller_rating, p.sold_count as seller_sold, p.sold_noun as seller_sold_noun,
  l.status, l.seller_id, l.created_at
from public.listings l
join public.profiles p on p.id = l.seller_id;
