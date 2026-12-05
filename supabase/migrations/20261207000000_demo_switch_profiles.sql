-- Real-only mode (Phase 1): the demo switch (app_settings.show_demo_sellers) now hides the demo sellers'
-- profiles too, not only their listings. Switched off, nothing in the API reveals that the six sample
-- students exist, so production can run on real students only. Switched on, the judges' demo is unchanged.
--
-- Why a helper function: the listings policies used to ask "is this seller a demo profile?" with a
-- subquery on profiles, and a policy's subquery runs under the caller's RLS. Once demo profiles are hidden,
-- that subquery would find nothing and the demo listings would come back. private.hidden_demo_ids() reads
-- profiles with its owner's rights instead, so both policies share one answer that RLS cannot change.

-- ---------- the helper ----------
-- Security definer so it sees every profile regardless of the caller's RLS. It returns only ids of
-- demo profiles (no user data), and only while the switch is off. It lives in the private schema, which
-- the Data API does not expose, so it is never callable as an RPC; API roles get just enough rights
-- (schema usage and execute on this one function) for policies to evaluate it.
create function private.hidden_demo_ids() returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id
  from public.profiles p
  where p.is_demo
    and not coalesce((select s.show_demo_sellers from public.app_settings s where s.id = 1), true);
$$;

revoke all on function private.hidden_demo_ids() from public;
grant usage on schema private to anon, authenticated;
grant execute on function private.hidden_demo_ids() to anon, authenticated;

-- ---------- profiles ----------
-- Real profiles stay readable as public cards (column grants still limit what anyone sees).
drop policy "profiles: public cards are readable" on public.profiles;
create policy "profiles: public cards are readable" on public.profiles
  for select to anon, authenticated
  using (id not in (select private.hidden_demo_ids()));

-- ---------- listings ----------
-- Same rules as before (live, not in review, or your own), with the demo check moved to the helper.
-- listing_cards is security_invoker and listing_photos/storage reuse these policies, so they follow.
drop policy "listings: live ones are public" on public.listings;
create policy "listings: live ones are public" on public.listings
  for select to anon using (
    status <> 'paused' and not in_review
    and seller_id not in (select private.hidden_demo_ids()));

drop policy "listings: live ones and your own" on public.listings;
create policy "listings: live ones and your own" on public.listings
  for select to authenticated using (
    (
      status <> 'paused' and not in_review
      and seller_id not in (select private.hidden_demo_ids())
    )
    or seller_id = (select p.id from public.profiles p where p.user_id = (select auth.uid())));
