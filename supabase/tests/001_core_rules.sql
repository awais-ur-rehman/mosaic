begin;

select plan(12);

-- ── Fixtures ─────────────────────────────────────────────────

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'host@test.com');

insert into public.profiles (id, display_name) values
  ('00000000-0000-0000-0000-000000000001', 'Test Host');

insert into public.events (id, host_id, name, upload_close_at, join_code, max_guests) values
  (
    '10000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000001',
    'Test Event',
    now() + interval '1 hour',
    'test01',
    2
  );

-- ── join_event: basic join ────────────────────────────────────

select ok(
  (select id from public.join_event('test01', 'Alice', 'token-alice')) is not null,
  'join_event creates guest'
);

select is(
  (select guest_count from public.events where id = '10000000-0000-0000-0000-000000000001'),
  1,
  'guest_count increments after join'
);

-- ── join_event: idempotency ───────────────────────────────────

select ok(
  (select id from public.join_event('test01', 'Alice', 'token-alice')) =
  (select id from public.guests where device_token = 'token-alice' limit 1),
  'second join with same token returns same guest'
);

select is(
  (select guest_count from public.events where id = '10000000-0000-0000-0000-000000000001'),
  1,
  'guest_count does not double-increment on idempotent join'
);

-- ── join_event: capacity cap ──────────────────────────────────

select ok(
  (select id from public.join_event('test01', 'Bob', 'token-bob')) is not null,
  'second distinct guest joins successfully'
);

select throws_like(
  $$ select public.join_event('test01', 'Carol', 'token-carol') $$,
  '%EVENT_FULL%',
  'third join exceeds cap and raises EVENT_FULL'
);

-- ── photo quota (20-photo cap) ────────────────────────────────

-- Get guest id
do $$
declare v_guest_id uuid;
begin
  select id into v_guest_id from public.guests where device_token = 'token-alice';

  -- Insert 20 photos
  for i in 1..20 loop
    insert into public.photos (event_id, guest_id, public_id)
    values ('10000000-0000-0000-0000-000000000001', v_guest_id, 'photo_' || i);
  end loop;
end $$;

select throws_like(
  $$
    insert into public.photos (event_id, guest_id, public_id)
    select '10000000-0000-0000-0000-000000000001', id, 'photo_21'
    from public.guests where device_token = 'token-alice'
  $$,
  '%QUOTA_EXCEEDED%',
  '21st photo is rejected by quota trigger'
);

select is(
  (select photo_count from public.guests where device_token = 'token-alice'),
  20,
  'guest photo_count is 20 after 20 inserts'
);

select is(
  (select photo_count from public.events where id = '10000000-0000-0000-0000-000000000001'),
  20,
  'event photo_count is 20 after 20 inserts'
);

-- ── Reveal gate ───────────────────────────────────────────────

-- Event with past close time (already revealed)
insert into public.events (id, host_id, name, upload_close_at, join_code) values
  (
    '10000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000001',
    'Past Event',
    now() - interval '1 hour',
    'past01'
  );

select throws_like(
  $$ select public.join_event('past01', 'Dave', 'token-dave') $$,
  '%EVENT_ENDED%',
  'joining a revealed event raises EVENT_ENDED'
);

-- ── delete_my_photo: decrements counter ───────────────────────

select lives_ok(
  $$
    select public.delete_my_photo(
      (select id from public.photos where public_id = 'photo_1' limit 1),
      'token-alice'
    )
  $$,
  'delete_my_photo succeeds for own photo'
);

select is(
  (select photo_count from public.guests where device_token = 'token-alice'),
  19,
  'photo_count decrements after delete_my_photo'
);

select * from finish();

rollback;
