-- ============================================================
-- Mosaic V2 — Clean squashed schema
-- All V1 device-token logic removed. All users are auth'd.
-- ============================================================

-- ── Extensions ───────────────────────────────────────────────
create extension if not exists "pgcrypto";

-- ── Tables ───────────────────────────────────────────────────

create table public.profiles (
  id                uuid primary key references auth.users(id) on delete cascade,
  display_name      text,
  avatar_public_id  text,
  created_at        timestamptz not null default now()
);

create table public.events (
  id                  uuid primary key default gen_random_uuid(),
  host_id             uuid not null references public.profiles(id) on delete cascade,
  name                text not null,
  event_date          date,
  upload_close_at     timestamptz not null,
  cover_public_id     text,
  join_code           text not null unique,
  max_guests          int check (max_guests is null or max_guests > 0),
  guest_count         int not null default 0,
  photo_count         int not null default 0,
  reveal_notified_at  timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create table public.guests (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  display_name  text not null,
  photo_count   int  not null default 0,
  created_at    timestamptz not null default now(),
  unique (event_id, user_id)
);

create table public.photos (
  id             uuid primary key default gen_random_uuid(),
  event_id       uuid not null references public.events(id) on delete cascade,
  guest_id       uuid not null references public.guests(id) on delete cascade,
  public_id      text not null,
  version        bigint,
  format         text,
  width          int,
  height         int,
  bytes          int,
  delivery_type  text not null default 'upload',
  note           text check (char_length(note) <= 280),
  created_at     timestamptz not null default now()
);

create table public.push_tokens (
  id          uuid primary key default gen_random_uuid(),
  guest_id    uuid references public.guests(id)    on delete cascade,
  host_id     uuid references public.profiles(id)  on delete cascade,
  expo_token  text not null,
  created_at  timestamptz not null default now(),
  unique (guest_id, expo_token),
  unique (host_id, expo_token)
);

-- ── Indexes ──────────────────────────────────────────────────

create index idx_photos_event_created  on public.photos(event_id, created_at);
create index idx_photos_event_guest    on public.photos(event_id, guest_id);
create index idx_guests_event          on public.guests(event_id);
create index idx_guests_user           on public.guests(user_id);
create index idx_events_host           on public.events(host_id);
create index idx_events_reveal         on public.events(upload_close_at)
                                        where reveal_notified_at is null;

-- ── Triggers ─────────────────────────────────────────────────

-- Auto-create profile row on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, null);
  return new;
end; $$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Quota enforcement — 20 photos per guest per event
create or replace function public.enforce_photo_quota()
returns trigger language plpgsql as $$
declare
  v_close  timestamptz;
  v_count  int;
begin
  select upload_close_at into v_close from public.events where id = new.event_id;
  if v_close is null then raise exception 'EVENT_NOT_FOUND'; end if;
  if now() >= v_close then raise exception 'UPLOADS_CLOSED'; end if;

  select photo_count into v_count from public.guests where id = new.guest_id for update;
  if v_count >= 20 then raise exception 'QUOTA_EXCEEDED'; end if;
  return new;
end; $$;

create trigger trg_enforce_photo_quota
before insert on public.photos
for each row execute function public.enforce_photo_quota();

-- Denormalized counter maintenance
create or replace function public.bump_photo_counts()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    update public.guests set photo_count = photo_count + 1 where id = new.guest_id;
    update public.events set photo_count = photo_count + 1 where id = new.event_id;
  elsif tg_op = 'DELETE' then
    update public.guests set photo_count = greatest(photo_count - 1, 0) where id = old.guest_id;
    update public.events set photo_count = greatest(photo_count - 1, 0) where id = old.event_id;
  end if;
  return null;
end; $$;

create trigger trg_photo_counts
after insert or delete on public.photos
for each row execute function public.bump_photo_counts();

-- ── RPCs ─────────────────────────────────────────────────────

-- Atomic join — idempotent on (event_id, user_id)
create or replace function public.join_event(
  p_join_code text
) returns public.guests
language plpgsql security definer set search_path = public as $$
declare
  v_event         public.events;
  v_guest         public.guests;
  v_user_id       uuid;
  v_display_name  text;
begin
  v_user_id := auth.uid();
  if v_user_id is null then raise exception 'NOT_AUTHENTICATED'; end if;

  select * into v_event from public.events where join_code = p_join_code for update;
  if not found then raise exception 'EVENT_NOT_FOUND'; end if;
  if now() >= v_event.upload_close_at then raise exception 'EVENT_ENDED'; end if;

  -- Idempotent: return existing record if already joined
  select * into v_guest from public.guests
   where event_id = v_event.id and user_id = v_user_id;
  if found then return v_guest; end if;

  if v_event.max_guests is not null and v_event.guest_count >= v_event.max_guests then
    raise exception 'EVENT_FULL';
  end if;

  select display_name into v_display_name from public.profiles where id = v_user_id;

  insert into public.guests (event_id, user_id, display_name)
  values (v_event.id, v_user_id, coalesce(v_display_name, 'Guest'))
  returning * into v_guest;

  update public.events set guest_count = guest_count + 1 where id = v_event.id;
  return v_guest;
end; $$;

-- Public event preview (join screen)
create or replace function public.get_event_by_code(p_join_code text)
returns table (
  id               uuid,
  name             text,
  cover_public_id  text,
  upload_close_at  timestamptz,
  is_full          boolean,
  has_ended        boolean
)
language plpgsql security definer set search_path = public as $$
begin
  return query
  select
    e.id, e.name, e.cover_public_id, e.upload_close_at,
    (e.max_guests is not null and e.guest_count >= e.max_guests),
    (now() >= e.upload_close_at)
  from public.events e where e.join_code = p_join_code;
end; $$;

-- Insert photo — enforces participation, quota checked by trigger
create or replace function public.insert_photo(
  p_event_id   uuid,
  p_public_id  text,
  p_version    bigint,
  p_format     text,
  p_width      int,
  p_height     int,
  p_bytes      int,
  p_note       text default null
) returns public.photos
language plpgsql security definer set search_path = public as $$
declare
  v_guest  public.guests;
  v_photo  public.photos;
begin
  select * into v_guest from public.guests
   where event_id = p_event_id and user_id = auth.uid();
  if not found then raise exception 'NOT_A_PARTICIPANT'; end if;

  insert into public.photos (event_id, guest_id, public_id, version, format, width, height, bytes, note)
  values (p_event_id, v_guest.id, p_public_id, p_version, p_format, p_width, p_height, p_bytes, p_note)
  returning * into v_photo;

  return v_photo;
end; $$;

-- Delete own photo (pre-reveal only)
create or replace function public.delete_my_photo(p_photo_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_photo  public.photos;
  v_close  timestamptz;
begin
  select p.* into v_photo from public.photos p
    join public.guests g on g.id = p.guest_id
   where p.id = p_photo_id and g.user_id = auth.uid();
  if not found then raise exception 'NOT_FOUND_OR_NOT_OWNER'; end if;

  select upload_close_at into v_close from public.events where id = v_photo.event_id;
  if now() >= v_close then raise exception 'UPLOADS_CLOSED'; end if;

  delete from public.photos where id = v_photo.id;
end; $$;

-- Update own note (pre-reveal only)
create or replace function public.update_photo_note(
  p_photo_id  uuid,
  p_note      text
) returns void language plpgsql security definer set search_path = public as $$
declare v_close timestamptz;
begin
  if p_note is not null and char_length(p_note) > 280 then
    raise exception 'NOTE_TOO_LONG';
  end if;

  select e.upload_close_at into v_close
    from public.photos p
    join public.guests g on g.id = p.guest_id
    join public.events e on e.id = p.event_id
   where p.id = p_photo_id and g.user_id = auth.uid();

  if not found then raise exception 'NOT_FOUND_OR_NOT_OWNER'; end if;
  if now() >= v_close then raise exception 'UPLOADS_CLOSED'; end if;

  update public.photos set note = p_note where id = p_photo_id;
end; $$;

-- Album listing — grand reveal gate + pagination + display_name + note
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
  select upload_close_at into v_close from public.events where id = p_event_id;

  select id into v_guest_id from public.guests
   where event_id = p_event_id and user_id = auth.uid();
  if v_guest_id is null then raise exception 'NOT_A_PARTICIPANT'; end if;

  return query
  select
    p.id, p.event_id, p.guest_id, p.public_id, p.version, p.format,
    p.width, p.height, p.bytes, p.delivery_type, p.note, p.created_at,
    g.display_name
  from public.photos p
  join public.guests g on g.id = p.guest_id
  where p.event_id = p_event_id
    and (now() >= v_close or p.guest_id = v_guest_id)
    and (p_after is null or p.created_at > p_after)
  order by p.created_at
  limit least(p_limit, 100);
end; $$;

-- Push token registration
create or replace function public.register_push_token(
  p_event_id   uuid,
  p_expo_token text
) returns void language plpgsql security definer set search_path = public as $$
declare v_guest_id uuid;
begin
  select id into v_guest_id from public.guests
   where event_id = p_event_id and user_id = auth.uid();
  if v_guest_id is null then raise exception 'NOT_A_PARTICIPANT'; end if;

  insert into public.push_tokens (guest_id, expo_token)
  values (v_guest_id, p_expo_token)
  on conflict (guest_id, expo_token) do nothing;
end; $$;

-- ── Row Level Security ────────────────────────────────────────

alter table public.profiles    enable row level security;
alter table public.events      enable row level security;
alter table public.guests      enable row level security;
alter table public.photos      enable row level security;
alter table public.push_tokens enable row level security;

-- Profiles: own row only
create policy profiles_self on public.profiles
  for all to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- Events: host manages own events
create policy events_host_all on public.events
  for all to authenticated
  using (host_id = auth.uid())
  with check (host_id = auth.uid());

-- Events: guest can read events they joined (needed for home screen joined list)
create policy events_guest_read on public.events
  for select to authenticated
  using (
    id in (select event_id from public.guests where user_id = auth.uid())
  );

-- Guests: own record only (user sees their own guest rows)
create policy guests_self_read on public.guests
  for select to authenticated
  using (user_id = auth.uid());

-- Guests: host sees all guests for their events (moderation attribution)
create policy guests_host_read on public.guests
  for select to authenticated
  using (
    event_id in (select id from public.events where host_id = auth.uid())
  );

-- Photos: host reads + deletes all photos for their events
create policy photos_host_read on public.photos
  for select to authenticated
  using (
    event_id in (select id from public.events where host_id = auth.uid())
  );

create policy photos_host_delete on public.photos
  for delete to authenticated
  using (
    event_id in (select id from public.events where host_id = auth.uid())
  );

-- Photos: guest reads own photos (upload screen grid)
create policy photos_guest_own on public.photos
  for select to authenticated
  using (
    guest_id in (select id from public.guests where user_id = auth.uid())
  );

-- Push tokens: host manages own
create policy push_tokens_host_insert on public.push_tokens
  for insert to authenticated
  with check (host_id = auth.uid() and guest_id is null);

create policy push_tokens_host_read on public.push_tokens
  for select to authenticated
  using (host_id = auth.uid());

-- ── Grants ───────────────────────────────────────────────────

grant execute on function public.join_event(text)                             to authenticated;
grant execute on function public.get_event_by_code(text)                      to anon, authenticated;
grant execute on function public.insert_photo(uuid,text,bigint,text,int,int,int,text) to authenticated;
grant execute on function public.delete_my_photo(uuid)                        to authenticated;
grant execute on function public.update_photo_note(uuid,text)                 to authenticated;
grant execute on function public.list_album_photos(uuid,timestamptz,int)      to authenticated;
grant execute on function public.register_push_token(uuid,text)               to authenticated;
