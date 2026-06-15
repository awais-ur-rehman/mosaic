-- Fix: "column reference id is ambiguous" — output column 'id' in RETURNS TABLE
-- conflicts with bare 'id' reference in SELECT INTO inside the function body.
-- Solution: use explicit table alias in the guest lookup query.

create or replace function public.list_album_photos(
  p_event_id  uuid,
  p_after     timestamptz default null,
  p_limit     int         default 50
) returns table(
  id            uuid,
  event_id      uuid,
  guest_id      uuid,
  public_id     text,
  version       bigint,
  format        text,
  width         int,
  height        int,
  bytes         int,
  delivery_type text,
  note          text,
  created_at    timestamptz,
  display_name  text
)
language plpgsql security definer set search_path = public as $$
declare
  v_close     timestamptz;
  v_guest_id  uuid;
begin
  select e.upload_close_at into v_close from public.events e where e.id = p_event_id;

  -- Explicit alias avoids ambiguity with the output column named 'id'
  select g.id into v_guest_id from public.guests g
   where g.event_id = p_event_id and g.user_id = auth.uid();
  if v_guest_id is null then raise exception 'NOT_A_PARTICIPANT'; end if;

  return query
  select
    p.id,
    p.event_id,
    p.guest_id,
    p.public_id,
    p.version,
    p.format,
    p.width,
    p.height,
    p.bytes,
    p.delivery_type,
    p.note,
    p.created_at,
    g.display_name
  from public.photos p
  join public.guests g on g.id = p.guest_id
  where p.event_id = p_event_id
    and (now() >= v_close or p.guest_id = v_guest_id)
    and (p_after is null or p.created_at > p_after)
  order by p.created_at
  limit least(p_limit, 100);
end; $$;
