-- Enable pg_cron extension (requires Supabase Pro or enabling in dashboard)
-- In Supabase: Database → Extensions → search "pg_cron" → enable
-- Then run this migration.

create extension if not exists pg_cron schema extensions;

-- Run reveal-notify edge function every 5 minutes
-- The function finds events whose upload_close_at just passed and notifies participants
select cron.schedule(
  'reveal-notify',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := (select value from vault.secrets where name = 'supabase_url') || '/functions/v1/reveal-notify',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select value from vault.secrets where name = 'supabase_service_role_key'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  );
  $$
);
