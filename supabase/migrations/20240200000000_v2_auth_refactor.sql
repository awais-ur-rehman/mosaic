-- ============================================================
-- Phase A: Replace device_token with user_id in guests table
-- All guests are now authenticated Supabase Auth users
-- ============================================================

-- V1 device-token guest rows are incompatible with V2 auth identity.
-- Delete them and their photos before altering the schema.
delete from public.photos
  where guest_id in (select id from public.guests);
delete from public.guests;

-- 1. Drop old device token constraint + column
alter table public.guests
  drop constraint if exists guests_event_id_device_token_key;

alter table public.guests
  drop column if exists device_token;

-- 2. Add user_id — FK to auth.users (safe now that table is empty)
alter table public.guests
  add column user_id uuid not null references auth.users(id) on delete cascade;

alter table public.guests

alter table public.guests
  add constraint guests_event_id_user_id_key unique (event_id, user_id);

-- 3. Add avatar to profiles
alter table public.profiles
  add column if not exists avatar_public_id text;

-- ============================================================
-- Updated join_event — uses auth.uid() instead of device token
-- ============================================================
create or replace function public.join_event(
  p_join_code text
) returns public.guests
language plpgsql security definer set search_path = public as $$
declare
  v_event        public.events;
  v_guest        public.guests;
  v_user_id      uuid;
  v_display_name text;
begin
  v_user_id := auth.uid();
  if v_user_id is null then raise exception 'NOT_AUTHENTICATED'; end if;

  select * into v_event from public.events where join_code = p_join_code for update;
  if not found then raise exception 'EVENT_NOT_FOUND'; end if;
  if now() >= v_event.upload_close_at then raise exception 'EVENT_ENDED'; end if;

  -- Idempotent: same user returns existing guest record
  select * into v_guest from public.guests
   where event_id = v_event.id and user_id = v_user_id;
  if found then return v_guest; end if;

  -- Capacity check
  if v_event.max_guests is not null and v_event.guest_count >= v_event.max_guests then
    raise exception 'EVENT_FULL';
  end if;

  -- Pull display name from profile
  select display_name into v_display_name from public.profiles where id = v_user_id;

  insert into public.guests (event_id, user_id, display_name)
  values (v_event.id, v_user_id, coalesce(v_display_name, 'Guest'))
  returning * into v_guest;

  update public.events set guest_count = guest_count + 1 where id = v_event.id;
  return v_guest;
end; $$;

-- ============================================================
-- Updated list_album_photos — auth.uid() replaces device token
-- ============================================================
create or replace function public.list_album_photos(
  p_event_id uuid,
  p_after    timestamptz default null,
  p_limit    int         default 50
) returns setof public.photos
language plpgsql security definer set search_path = public as $$
declare
  v_close    timestamptz;
  v_guest_id uuid;
begin
  select upload_close_at into v_close from public.events where id = p_event_id;
  select id into v_guest_id from public.guests
   where event_id = p_event_id and user_id = auth.uid();
  if v_guest_id is null then raise exception 'NOT_A_PARTICIPANT'; end if;

  return query
  select * from public.photos
   where event_id = p_event_id
     and (now() >= v_close or guest_id = v_guest_id)
     and (p_after is null or created_at > p_after)
   order by created_at
   limit least(p_limit, 100);
end; $$;

-- ============================================================
-- Updated insert_photo — auth.uid() replaces device token
-- ============================================================
create or replace function public.insert_photo(
  p_event_id  uuid,
  p_public_id text,
  p_version   bigint,
  p_format    text,
  p_width     int,
  p_height    int,
  p_bytes     int
) returns public.photos
language plpgsql security definer set search_path = public as $$
declare
  v_guest public.guests;
  v_photo public.photos;
begin
  select * into v_guest from public.guests
   where event_id = p_event_id and user_id = auth.uid();
  if not found then raise exception 'NOT_A_PARTICIPANT'; end if;

  insert into public.photos (event_id, guest_id, public_id, version, format, width, height, bytes)
  values (p_event_id, v_guest.id, p_public_id, p_version, p_format, p_width, p_height, p_bytes)
  returning * into v_photo;

  return v_photo;
end; $$;

-- ============================================================
-- Updated delete_my_photo — auth.uid() replaces device token
-- ============================================================
create or replace function public.delete_my_photo(p_photo_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_photo public.photos;
  v_close timestamptz;
begin
  select p.* into v_photo from public.photos p
    join public.guests g on g.id = p.guest_id
   where p.id = p_photo_id and g.user_id = auth.uid();
  if not found then raise exception 'NOT_FOUND_OR_NOT_OWNER'; end if;

  select upload_close_at into v_close from public.events where id = v_photo.event_id;
  if now() >= v_close then raise exception 'UPLOADS_CLOSED'; end if;

  delete from public.photos where id = v_photo.id;
end; $$;

-- ============================================================
-- RLS: authenticated guests can read their own guest record
-- ============================================================
create policy guests_self_read on public.guests
  for select to authenticated
  using (user_id = auth.uid());

-- ============================================================
-- Grant updates (device token RPCs removed)
-- ============================================================
grant execute on function public.join_event(text)                         to authenticated;
grant execute on function public.list_album_photos(uuid, timestamptz, int) to authenticated;
grant execute on function public.insert_photo(uuid, text, bigint, text, int, int, int) to authenticated;
grant execute on function public.delete_my_photo(uuid)                    to authenticated;

-- Revoke old anon grants (device token era)
revoke execute on function public.join_event(text, text, text) from anon, authenticated;
revoke execute on function public.list_album_photos(uuid, text, timestamptz, int) from anon, authenticated;
revoke execute on function public.insert_photo(uuid, text, text, bigint, text, int, int, int) from anon, authenticated;
revoke execute on function public.delete_my_photo(uuid, text) from anon, authenticated;
