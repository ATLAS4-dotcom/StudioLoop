-- Read-only preview for migration 20261205210000_email_signin, run by scripts/supabase-prod.sh before a
-- production push: how many rows its cleanup would change, and that nothing would break the new CHECK.
select
  (select count(*) from public.profiles p join auth.users u on u.id = p.user_id
    where not p.is_demo and p.cuny_email is not null and (u.is_anonymous or u.email_confirmed_at is null))
    as cleanup_rows_cuny_email_set_to_null,
  (select count(*) from public.profiles p where p.is_demo) as demo_profiles_untouched,
  (select count(*) from public.profiles p left join auth.users u on u.id = p.user_id
    where p.cuny_email is not null
      and not (u.id is not null and not p.is_demo and (u.is_anonymous or u.email_confirmed_at is null))
      and p.cuny_email !~* '^(?:[a-z][a-z''-]*\.[a-z][a-z''-]*\d{0,4}@login\.cuny\.edu|[a-z0-9][a-z0-9._''-]{0,63}@(?:cuny\.edu|stu-mail\.bmcc\.cuny\.edu|stu\.bmcc\.cuny\.edu))$')
    as rows_failing_new_check;
