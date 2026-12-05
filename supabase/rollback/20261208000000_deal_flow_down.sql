-- ROLLBACK ONLY, NOT A MIGRATION. Never move this file into supabase/migrations/ and never `db push` it.
-- Use it only if production goes back to the v0.3.0 build after migration 20261208000000_deal_flow.sql.
--
-- Why: v0.3.0 stores an offer with an upsert on (listing_id, buyer_id). B2 dropped the unique constraint
-- that upsert needs, so under v0.3.0 every offer fails with 42P10 ("no unique or exclusion constraint
-- matching the ON CONFLICT specification"). This restores just that constraint. Everything else of B2
-- stays: the deal guard trigger, deal_step(), the 'reserved' status and the new columns (an enum value
-- can't be removed without rebuilding the type, and leaving the rest costs v0.3.0 nothing it needs).
--
-- What v0.3.0 can do afterwards: browse, post, Studio, Loopy drafts, and a buyer's first offer on a
-- listing. What it still can't: a second offer by the same buyer on the same listing (the upsert's update
-- runs without an actor, and the guard refuses it), and the browser's own deal updates (no update grant
-- since B2; v0.3.0 logs a warning and keeps its local state).
--
-- It refuses to run, changing nothing, if any buyer already has more than one deal on one listing (B2
-- allows a new offer after a declined, cancelled or expired one): those rows would need a decision first.
--
-- How to run (production needs Thet's OK): paste into the Supabase SQL editor of the project, or
-- psql "$DATABASE_URL" -f supabase/rollback/20261208000000_deal_flow_down.sql. It does not enter the
-- migration history, so a later roll-forward needs only: alter table public.deals drop constraint deals_one_per_buyer;

begin;

-- Hold off new deals while checking, so no duplicate slips in between the check and the constraint.
lock table public.deals in share row exclusive mode;

do $$
begin
  if exists (select 1 from public.deals group by listing_id, buyer_id having count(*) > 1) then
    raise exception 'rollback refused: a buyer has more than one deal on the same listing; resolve those rows first';
  end if;
end
$$;

alter table public.deals add constraint deals_one_per_buyer unique (listing_id, buyer_id);

commit;
