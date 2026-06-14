-- Lightweight guest lookup by device token — used when SecureStore misses on app restart
create or replace function public.get_guest_by_token(
  p_event_id     uuid,
  p_device_token text
) returns table (id uuid, photo_count int)
language plpgsql security definer set search_path = public as $$
begin
  return query
  select g.id, g.photo_count
  from public.guests g
  where g.event_id = p_event_id
    and g.device_token = p_device_token
  limit 1;
end; $$;

grant execute on function public.get_guest_by_token(uuid, text) to anon, authenticated;
