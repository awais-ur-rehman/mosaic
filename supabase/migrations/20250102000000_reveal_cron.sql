-- Run reveal-notify edge function every 5 minutes
-- Requires pg_cron: Database → Extensions → enable "pg_cron" in Supabase dashboard first
create extension if not exists pg_cron schema extensions;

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
