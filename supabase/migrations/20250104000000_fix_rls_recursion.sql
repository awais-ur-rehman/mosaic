-- Fix infinite recursion between events_guest_read and guests_host_read.
-- Both policies referenced each other's table, causing a cycle.
-- Solution: security definer helper functions bypass RLS internally.

-- Helper: event IDs this user hosts (bypasses RLS on events)
create or replace function public.my_hosted_event_ids()
returns setof uuid
language sql security definer stable set search_path = public as $$
  select id from public.events where host_id = auth.uid();
$$;

-- Helper: event IDs this user joined as guest (bypasses RLS on guests)
create or replace function public.my_guest_event_ids()
returns setof uuid
language sql security definer stable set search_path = public as $$
  select event_id from public.guests where user_id = auth.uid();
$$;

-- Drop old recursive policies
drop policy if exists events_guest_read on public.events;
drop policy if exists guests_host_read  on public.guests;

-- Recreate using helpers — no cross-table RLS references
create policy events_guest_read on public.events
  for select to authenticated
  using (id in (select public.my_guest_event_ids()));

create policy guests_host_read on public.guests
  for select to authenticated
  using (event_id in (select public.my_hosted_event_ids()));

grant execute on function public.my_hosted_event_ids() to authenticated;
grant execute on function public.my_guest_event_ids()  to authenticated;
