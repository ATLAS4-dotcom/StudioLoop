-- public.rls_auto_enable() is the SECURITY DEFINER function behind the `ensure_rls` event trigger
-- (it turns RLS on for new tables). It lives in the API schema, so PostgREST exposed it as
-- /rest/v1/rpc/rls_auto_enable to anon and signed-in users (Supabase advisor lints 0028 and 0029).
-- Event triggers fire without an EXECUTE check, so revoking it keeps the trigger working.
-- PUBLIC is revoked too: anon and authenticated would otherwise still inherit EXECUTE through it.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
