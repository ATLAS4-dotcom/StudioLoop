-- v0.5: a log of the listings Safety holds for a person to look at, and what the moderator decided.
-- Until now a held listing (listings.in_review) kept nothing about why it was held, and nobody could
-- release it. Publish (src/server/listings.ts) now writes a row here when it holds a listing, and
-- scripts/moderate.mts lists the held ones and approves or rejects them (an admin-only tool, run with
-- the Supabase CLI; there is no moderator screen).
--
-- No API role may read or write this table: RLS is on and there are no grants or policies for anon or
-- authenticated. The server writes it with the secret key; the script reads it through the CLI.
-- It sits in public, not private, because the server's client reaches tables only through the Data
-- API, which doesn't expose the private schema.

create table public.listing_reviews (
  -- No foreign key: rejecting a listing deletes it, and its log row stays as the record of why.
  listing_id text primary key,
  seller_id uuid not null,
  -- A copy, so the log still names a listing that was rejected (deleted).
  title text not null,
  -- What Safety said. A listing can be held with an 'allow' verdict when the AI check couldn't run
  -- (source 'fallback'): public content fails closed.
  verdict text not null constraint listing_reviews_verdict check (verdict in ('allow', 'review', 'block')),
  category text not null,
  source text not null,
  held_at timestamptz not null default now(),
  decision text constraint listing_reviews_decision check (decision in ('approved', 'rejected')),
  decided_at timestamptz,
  constraint listing_reviews_decided check ((decision is null) = (decided_at is null))
);
alter table public.listing_reviews enable row level security;
revoke all on public.listing_reviews from anon, authenticated;

-- Listings already held before this log existed: the reason was never stored, so it is 'unknown'.
insert into public.listing_reviews (listing_id, seller_id, title, verdict, category, source, held_at)
select id, seller_id, title, 'review', 'unknown', 'unknown', created_at
from public.listings
where in_review
on conflict (listing_id) do nothing;
