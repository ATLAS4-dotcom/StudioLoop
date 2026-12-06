-- v0.5: Studio's Share gives a real link to a public, read-only portfolio page (/m/<slug>).
-- The slug is the opt-in: a profile has none until its owner taps Share, and "Stop sharing my Studio"
-- in Settings clears it, so the old link shows "This Studio isn't shared." No slug, no public page.
--
-- Who can touch it: only the server. profiles has column-level grants only (20261205070100_rls.sql),
-- and this column gets none, so the API roles can neither read nor write it:
--   - nobody can list other students' links through the API (RLS lets everyone read every public
--     profile row, so a select grant would expose all slugs, not just your own);
--   - you can't pick or change your own (a chosen slug could impersonate someone else's).
-- POST/DELETE /api/portfolio set and clear it with the admin client, after checking the session.
-- The page reads it with the admin client too (src/server/portfolio.ts), and shows public fields only.

alter table public.profiles
  add column portfolio_slug text
    constraint profiles_portfolio_slug unique
    constraint profiles_portfolio_slug_format check (portfolio_slug ~ '^[a-z]{1,20}-[a-z0-9]{4}$');

-- A new column has no column grants anyway; the revoke states the intent in the schema itself.
revoke select (portfolio_slug), insert (portfolio_slug), update (portfolio_slug) on public.profiles from anon, authenticated;
