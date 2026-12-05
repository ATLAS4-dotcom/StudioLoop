-- Real sign-in (B1): the four CUNY email domains, and an email the browser can no longer claim.
-- Since April 2026 @login.cuny.edu, @cuny.edu, @stu-mail.bmcc.cuny.edu and @stu.bmcc.cuny.edu reach the
-- same mailbox. profiles.cuny_email is now written only from the verified address in the user's signed JWT,
-- and college_verified records whether that address proves the college (only the BMCC student domains do).
-- Patterns mirror LOGIN_RE and BMCC_STUDENT_DOMAINS in src/lib; test/sql.test.ts keeps them in sync.

-- ---------- the email rule ----------
alter table public.profiles drop constraint profiles_cuny_email;

alter table public.profiles add column college_verified boolean not null default false;

-- Addresses saved before B1 came from the onboarding form and were never verified.
-- Keep them only for users whose auth email is confirmed (none yet, since sign-in was simulated).
-- Demo sellers are never touched: they have no auth user, and the seed owns their rows.
update public.profiles p
set cuny_email = null
from auth.users u
where u.id = p.user_id
  and not p.is_demo
  and p.cuny_email is not null
  and (u.is_anonymous or u.email_confirmed_at is null);

alter table public.profiles add constraint profiles_cuny_email check (cuny_email is null or cuny_email ~* '^(?:[a-z][a-z''-]*\.[a-z][a-z''-]*\d{0,4}@login\.cuny\.edu|[a-z0-9][a-z0-9._''-]{0,63}@(?:cuny\.edu|stu-mail\.bmcc\.cuny\.edu|stu\.bmcc\.cuny\.edu))$');

-- ---------- who may write it ----------
-- The browser loses the right to set the email; the trigger below fills it in from the JWT.
-- college_verified is a public badge: readable by everyone, writable by no API role.
revoke insert (cuny_email), update (cuny_email) on public.profiles from authenticated;
grant select (college_verified) on public.profiles to anon, authenticated;

-- ---------- the trigger ----------
-- A schema the Data API does not expose, so the function is never reachable as an RPC.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Security invoker on purpose: it needs no extra rights, because the verified email is already in the
-- caller's JWT. Supabase signs that token, so unlike user_metadata the user cannot edit the claim.
-- Only the user's own writes are rewritten; the server (secret key) and the seed run with no auth.uid()
-- and keep the values they set.
create function private.profiles_verified_email() returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  jwt_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  anonymous boolean := coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false);
begin
  if new.user_id is null or new.user_id is distinct from (select auth.uid()) then
    return new;
  end if;
  if anonymous or jwt_email !~* '^(?:[a-z][a-z''-]*\.[a-z][a-z''-]*\d{0,4}@login\.cuny\.edu|[a-z0-9][a-z0-9._''-]{0,63}@(?:cuny\.edu|stu-mail\.bmcc\.cuny\.edu|stu\.bmcc\.cuny\.edu))$' then
    new.cuny_email := null;
  else
    new.cuny_email := jwt_email;
  end if;
  -- Only a BMCC student address proves a college; any other CUNY address leaves it self-selected.
  new.college_verified := new.cuny_email is not null
    and new.college = 'BMCC'
    and split_part(new.cuny_email, '@', 2) in ('stu-mail.bmcc.cuny.edu', 'stu.bmcc.cuny.edu');
  return new;
end;
$$;

revoke all on function private.profiles_verified_email() from public, anon, authenticated;

create trigger profiles_verified_email
before insert or update on public.profiles
for each row execute function private.profiles_verified_email();
