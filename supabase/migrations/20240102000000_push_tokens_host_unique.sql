-- Add unique constraint on host push tokens (guest one already exists from init)
alter table public.push_tokens
  add constraint push_tokens_host_expo_unique unique (host_id, expo_token);

-- Allow hosts to insert their own push tokens directly via RLS
create policy push_tokens_host_insert on public.push_tokens
  for insert to authenticated
  with check (host_id = auth.uid() and guest_id is null);

create policy push_tokens_host_read on public.push_tokens
  for select to authenticated
  using (host_id = auth.uid());
