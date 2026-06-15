-- Restore table-level grants lost when public schema was dropped and recreated.
-- authenticated: full access (RLS policies then enforce row-level restrictions)
-- anon: read-only on events (join screen preview via get_event_by_code RPC only)

grant select, insert, update, delete on public.profiles    to authenticated;
grant select, insert, update, delete on public.events      to authenticated;
grant select, insert, update, delete on public.guests      to authenticated;
grant select, insert, update, delete on public.photos      to authenticated;
grant select, insert, update, delete on public.push_tokens to authenticated;

-- Ensure future tables in this schema auto-grant to authenticated
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
