-- ============================================================
-- Phase 1: Full schema, functions, triggers, RLS, grants
-- ============================================================

-- ── Extensions ───────────────────────────────────────────────
create extension if not exists "pgcrypto";

-- ── Tables ───────────────────────────────────────────────────

create table public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at   timestamptz not null default now()
);

create table public.events (
  id                 uuid primary key default gen_random_uuid(),
  host_id            uuid not null references public.profiles(id) on delete cascade,
  name               text not null,
  event_date         date,
  upload_close_at    timestamptz not null,
  cover_public_id    text,
  join_code          text not null unique,
  max_guests         int check (max_guests is null or max_guests > 0),
  guest_count        int not null default 0,
  photo_count        int not null default 0,
  reveal_notified_at timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table public.guests (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references public.events(id) on delete cascade,
  display_name text not null,
  device_token text not null,
  photo_count  int  not null default 0,
  created_at   timestamptz not null default now(),
  unique (event_id, device_token)
);

create table public.photos (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events(id) on delete cascade,
  guest_id      uuid not null references public.guests(id) on delete cascade,
  public_id     text not null,
  version       bigint,
  format        text,
  width         int,
  height        int,
  bytes         int,
  delivery_type text not null default 'authenticated',
  created_at    timestamptz not null default now()
);

create table public.push_tokens (
  id         uuid primary key default gen_random_uuid(),
  guest_id   uuid references public.guests(id)   on delete cascade,
  host_id    uuid references public.profiles(id) on delete cascade,
  expo_token text not null,
  created_at timestamptz not null default now(),
  unique (guest_id, expo_token)
);

-- ── Indexes ──────────────────────────────────────────────────

create index idx_photos_event_created on public.photos(event_id, created_at);
create index idx_photos_event_guest   on public.photos(event_id, guest_id);
create index idx_guests_event         on public.guests(event_id);
create index idx_events_reveal        on public.events(upload_close_at)
                                       where reveal_notified_at is null;

-- ── Functions ────────────────────────────────────────────────

-- Atomic join — enforces guest cap with row lock
create or replace function public.join_event(
  p_join_code    text,
  p_display_name text,
  p_device_token text
) returns public.guests
language plpgsql security definer set search_path = public as $$
declare
  v_event public.events;
  v_guest public.guests;
begin
  select * into v_event from public.events where join_code = p_join_code for update;
  if not found then raise exception 'EVENT_NOT_FOUND'; end if;
  if now() >= v_event.upload_close_at then raise exception 'EVENT_ENDED'; end if;

  select * into v_guest from public.guests
   where event_id = v_event.id and device_token = p_device_token;
  if found then return v_guest; end if;

  if v_event.max_guests is not null and v_event.guest_count >= v_event.max_guests then
    raise exception 'EVENT_FULL';
  end if;

  insert into public.guests (event_id, display_name, device_token)
  values (v_event.id, p_display_name, p_device_token)
  returning * into v_guest;

  update public.events set guest_count = guest_count + 1 where id = v_event.id;
  return v_guest;
end; $$;

-- Public event info — used by join screen
create or replace function public.get_event_by_code(p_join_code text)
returns table (
  id              uuid,
  name            text,
  cover_public_id text,
  upload_close_at timestamptz,
  is_full         boolean,
  has_ended       boolean
)
language plpgsql security definer set search_path = public as $$
begin
  return query
  select e.id, e.name, e.cover_public_id, e.upload_close_at,
         (e.max_guests is not null and e.guest_count >= e.max_guests),
         (now() >= e.upload_close_at)
  from public.events e where e.join_code = p_join_code;
end; $$;

-- Album listing — enforces the grand-reveal gate
create or replace function public.list_album_photos(
  p_event_id    uuid,
  p_device_token text,
  p_after       timestamptz default null,
  p_limit       int         default 50
) returns setof public.photos
language plpgsql security definer set search_path = public as $$
declare
  v_close    timestamptz;
  v_guest_id uuid;
begin
  select upload_close_at into v_close from public.events where id = p_event_id;
  select id into v_guest_id from public.guests
   where event_id = p_event_id and device_token = p_device_token;
  if v_guest_id is null then raise exception 'NOT_A_PARTICIPANT'; end if;

  return query
  select * from public.photos
   where event_id = p_event_id
     and (now() >= v_close or guest_id = v_guest_id)
     and (p_after is null or created_at > p_after)
   order by created_at
   limit least(p_limit, 100);
end; $$;

-- Delete own photo (pre-reveal)
create or replace function public.delete_my_photo(p_photo_id uuid, p_device_token text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_photo public.photos;
  v_close timestamptz;
begin
  select p.* into v_photo from public.photos p
    join public.guests g on g.id = p.guest_id
   where p.id = p_photo_id and g.device_token = p_device_token;
  if not found then raise exception 'NOT_FOUND_OR_NOT_OWNER'; end if;

  select upload_close_at into v_close from public.events where id = v_photo.event_id;
  if now() >= v_close then raise exception 'UPLOADS_CLOSED'; end if;

  delete from public.photos where id = v_photo.id;
end; $$;

-- Register push token
create or replace function public.register_push_token(
  p_event_id    uuid,
  p_device_token text,
  p_expo_token  text
) returns void language plpgsql security definer set search_path = public as $$
declare v_guest_id uuid;
begin
  select id into v_guest_id from public.guests
   where event_id = p_event_id and device_token = p_device_token;
  if v_guest_id is null then raise exception 'NOT_A_PARTICIPANT'; end if;
  insert into public.push_tokens (guest_id, expo_token)
  values (v_guest_id, p_expo_token)
  on conflict (guest_id, expo_token) do nothing;
end; $$;

-- ── Triggers ─────────────────────────────────────────────────

-- Quota enforcement — 20 photos per guest per event
create or replace function public.enforce_photo_quota()
returns trigger language plpgsql as $$
declare
  v_close timestamptz;
  v_count int;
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

-- Auto-create profile on sign-up
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, new.raw_user_meta_data->>'full_name');
  return new;
end; $$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ── Row Level Security ────────────────────────────────────────

alter table public.profiles    enable row level security;
alter table public.events      enable row level security;
alter table public.guests      enable row level security;
alter table public.photos      enable row level security;
alter table public.push_tokens enable row level security;

-- Profiles: host manages own
create policy profiles_self on public.profiles
  for all to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Events: host manages own
create policy events_host_all on public.events
  for all to authenticated using (host_id = auth.uid()) with check (host_id = auth.uid());

-- Guests: host can read their event's guests
create policy guests_host_read on public.guests
  for select to authenticated
  using (exists (
    select 1 from public.events e where e.id = guests.event_id and e.host_id = auth.uid()
  ));

-- Photos: host can read and delete
create policy photos_host_read on public.photos
  for select to authenticated
  using (exists (
    select 1 from public.events e where e.id = photos.event_id and e.host_id = auth.uid()
  ));

create policy photos_host_delete on public.photos
  for delete to authenticated
  using (exists (
    select 1 from public.events e where e.id = photos.event_id and e.host_id = auth.uid()
  ));

-- Grants: anon gets access via SECURITY DEFINER RPCs only
grant execute on function public.join_event(text, text, text)                   to anon, authenticated;
grant execute on function public.get_event_by_code(text)                         to anon, authenticated;
grant execute on function public.list_album_photos(uuid, text, timestamptz, int) to anon, authenticated;
grant execute on function public.delete_my_photo(uuid, text)                     to anon, authenticated;
grant execute on function public.register_push_token(uuid, text, text)           to anon, authenticated;
