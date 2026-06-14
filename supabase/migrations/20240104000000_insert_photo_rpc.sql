create or replace function public.insert_photo(
  p_event_id     uuid,
  p_device_token text,
  p_public_id    text,
  p_version      bigint,
  p_format       text,
  p_width        int,
  p_height       int,
  p_bytes        int
) returns public.photos
language plpgsql security definer set search_path = public as $$
declare
  v_guest public.guests;
  v_photo public.photos;
begin
  select * into v_guest from public.guests
   where event_id = p_event_id and device_token = p_device_token;
  if not found then raise exception 'NOT_A_PARTICIPANT'; end if;

  insert into public.photos (event_id, guest_id, public_id, version, format, width, height, bytes)
  values (p_event_id, v_guest.id, p_public_id, p_version, p_format, p_width, p_height, p_bytes)
  returning * into v_photo;

  return v_photo;
end; $$;

grant execute on function public.insert_photo(uuid, text, text, bigint, text, int, int, int)
  to anon, authenticated;
